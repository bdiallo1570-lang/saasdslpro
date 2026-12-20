import type { CorridorCode, ModeTransport } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { formatDevise } from '@/lib/pdf/brand';
import { sendArriveeCorridor, sendRelanceCorridor } from '@/lib/whatsapp/notifications';
import { getClientLink } from '@/modules/documents/documents.service';
import type { FactureCorridorInput } from './corridors.schema';
import { resteAPayer } from './corridors.calcul';
import { CorridorError, createFacture, getProfil, getTarifs } from './corridors.service';

// Facturation à l'arrivée d'un lot (corridors Europe, États-Unis, Canada) : quand le lot passe à
// « Prêt à livrer », chaque client reçoit UNE facture pour tous ses colis du lot — une ligne par colis
// (prix fixé à la réception) et une ligne « Livraison à domicile » au forfait du corridor — avec la
// taxe et les mentions du corridor. Le client est prévenu par WhatsApp avec le lien de sa facture ;
// ses colis partent en livraison une fois la facture soldée.
// Idempotent : seuls les colis sans facture sont facturés (un lot repassé à l'arrivée ne double rien).
// Voie maritime (conteneur, Guinée comprise) : facture maritime, une ligne de fret par colis au m³,
// plus le dédouanement au m³ quand le corridor en a un tarif (Guinée).

export async function facturerArriveeLot(
  lotId: string,
  corridor: CorridorCode,
  userId: string,
  transport: ModeTransport = 'AERIEN',
) {
  const maritime = transport === 'MARITIME';
  const [profil, lot, tarifs] = await Promise.all([
    getProfil(corridor),
    prisma.lot.findUniqueOrThrow({ where: { id: lotId }, select: { lotNumber: true } }),
    maritime ? getTarifs(corridor) : null,
  ]);
  const colis = await prisma.colis.findMany({
    where: { lotId, deletedAt: null, corridorFactureId: null },
    include: { client: true },
    orderBy: { createdAt: 'asc' },
  });
  const parClient = new Map<string, typeof colis>();
  for (const c of colis) parClient.set(c.clientId, [...(parClient.get(c.clientId) ?? []), c]);

  const destination = profil.nom.replace(/^Chine\s*-\s*/, '');
  const forfait = profil.fraisLivraison === null ? 0 : Number(profil.fraisLivraison);
  const emises: { numero: string; clientId: string }[] = [];

  for (const [clientId, liste] of parClient) {
    const lignes: FactureCorridorInput['lignes'] = liste.map((c) => ({
      type: 'LIBRE',
      quantite: 1,
      unite: 'colis',
      libelle: (maritime
        ? `Fret maritime Chine → ${destination} · ${c.trackingId} · ${volume(c.volumeFactureM3)} m³ · ${c.description}`
        : `Fret Chine → ${destination} · ${c.trackingId} · ${Number(c.poidsReelKg)} kg · ${c.description}`
      ).slice(0, 200),
      prixUnitaire: Number(c.montantEstime),
    }));
    // Dédouanement à l'arrivée : volume facturé total des colis du client × tarif au m³
    const volumeTotal = liste.reduce((t, c) => t + Number(c.volumeFactureM3 ?? 0), 0);
    if (maritime && tarifs?.dedouanementM3 && volumeTotal > 0) {
      lignes.push({
        type: 'LIBRE',
        quantite: Math.round(volumeTotal * 1000) / 1000,
        unite: 'm³',
        libelle: 'Dédouanement à l’arrivée',
        prixUnitaire: tarifs.dedouanementM3,
      });
    }
    if (forfait > 0) {
      lignes.push({
        type: 'LIBRE',
        quantite: liste.length,
        unite: 'colis',
        libelle: 'Livraison à domicile',
        prixUnitaire: forfait,
      });
    }
    const facture = await createFacture(
      corridor,
      // La facture appartient à la section de la voie du lot (Aérien ou Maritime)
      { clientId, lignes, remise: 0, note: `${maritime ? 'Conteneur' : 'Lot'} ${lot.lotNumber}`, transport },
      userId,
      { lotId, colisIds: liste.map((c) => c.id) },
    );
    emises.push({ numero: facture.numero, clientId });

    const client = liste[0].client;
    const phone = client.phoneWhatsapp || client.phoneGn;
    if (phone) {
      getClientLink('cfacture', facture.id)
        .then(({ url }) =>
          sendArriveeCorridor(
            client.id,
            phone,
            destination,
            liste.map((c) => c.trackingId),
            facture.numero,
            formatDevise(Number(facture.totalTtc), facture.devise),
            url,
          ),
        )
        .catch((err) => console.error('Échec message WhatsApp d’arrivée (corridor) :', err));
    }
  }
  return emises;
}

const volume = (v: unknown) => Number(v ?? 0).toLocaleString('fr-FR', { maximumFractionDigits: 3 });

// Relance WhatsApp d'une facture impayée (bouton de l'Admin ou de l'agent du corridor) : reste à
// payer et lien de la facture ; tracée dans le journal
export async function relancerFacture(corridor: CorridorCode, factureId: string, userId: string) {
  const facture = await prisma.corridorFacture.findFirst({
    where: { id: factureId, corridor },
    include: { client: true, paiements: { select: { montant: true } } },
  });
  if (!facture) throw new CorridorError('Facture introuvable.', 404);
  if (facture.status !== 'IMPAYEE' && facture.status !== 'PARTIELLE') {
    throw new CorridorError('Seule une facture impayée ou partiellement payée peut être relancée.');
  }
  const phone = facture.client.phoneWhatsapp || facture.client.phoneGn;
  if (!phone) throw new CorridorError('Ce client n’a pas de numéro WhatsApp : relance impossible.');
  const paye = facture.paiements.reduce((s, p) => s + Number(p.montant), 0);
  const reste = resteAPayer(Number(facture.totalTtc), paye);
  const { url } = await getClientLink('cfacture', facture.id);
  await sendRelanceCorridor(facture.client.id, phone, facture.numero, formatDevise(reste, facture.devise), url);
  await prisma.auditLog.create({
    data: {
      userId,
      corridor,
      action: 'corridor:relance',
      entityType: 'CorridorFacture',
      entityId: facture.id,
      metadata: { numero: facture.numero, reste },
    },
  });
  return { ok: true, reste };
}
