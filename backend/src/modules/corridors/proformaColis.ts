import type { Colis, CorridorCode, ModeTransport } from '@prisma/client';
import { documentUrl } from '@/lib/documentLinks';
import { AppError } from '@/lib/errors';
import { generateCorridorDocumentPdf, montantDocument, type ProformaColis } from '@/lib/pdf/corridorPdf';
import { avecLangue } from '@/lib/langue';
import { prisma } from '@/lib/prisma';
import type { DocumentFile } from '@/modules/documents/documents.service';
import { calculerTotaux, resteAPayer } from './corridors.calcul';
import { getProfil } from './corridors.service';
import { factureParCorridor, lignesDesColis } from './facturationLot';

// Facture proforma d'un client : ce qu'il aura à payer pour ses colis reçus et pas encore facturés,
// pour un corridor et une voie (les deux voies restent séparées, chacune avec sa devise). Rien n'est
// enregistré : elle est recalculée à chaque ouverture, donc toujours à jour (nouveau colis, CBM ou
// tarif corrigé, acompte). Le lien envoyé au client reste le même. Les colis en sortent dès que leur
// facture définitive existe.

type Cle = { clientId: string; corridor: CorridorCode; transport: ModeTransport };

// Identifiant porté par le lien signé (« . » y est réservé, voir lib/documentLinks.ts)
export const cleProforma = (c: Cle) => `${c.clientId}~${c.corridor}~${c.transport}`;

export function lireCleProforma(id: string): Cle {
  const [clientId, corridor, transport] = id.split('~');
  return { clientId, corridor: corridor as CorridorCode, transport: transport as ModeTransport };
}

async function lireProforma({ clientId, corridor, transport }: Cle) {
  const [client, profilCorridor, colis] = await Promise.all([
    prisma.client.findFirst({ where: { id: clientId, deletedAt: null } }),
    getProfil(corridor),
    prisma.colis.findMany({
      where: {
        clientId,
        corridor,
        transport,
        deletedAt: null,
        factureId: null,
        corridorFactureId: null,
        status: { not: 'LIVRE' },
      },
      include: { acomptesCorridor: { where: { factureId: null }, select: { montant: true } } },
      orderBy: { createdAt: 'asc' },
    }),
  ]);
  if (!client) throw new AppError('Client introuvable.', 404);
  if (colis.length === 0) throw new AppError('Tous les colis de ce client ont déjà leur facture.', 404);

  const circuitCorridor = factureParCorridor({ corridor, transport });
  const devise = circuitCorridor ? profilCorridor.devise : colis[0].currency;
  if (colis.some((c) => c.currency !== devise)) {
    throw new AppError('Les colis de ce client sont dans des devises différentes : proforma impossible.', 409);
  }
  // Aérien Guinée : la facture ne compte que le fret, ni livraison ni taxe
  const profil = circuitCorridor ? profilCorridor : { ...profilCorridor, devise, fraisLivraison: null };
  const taux = circuitCorridor ? Number(profil.tauxTva) : 0;

  const lignes = lignesDesColis(colis, profil).map((l, i) => ({
    ...l,
    ordre: i + 1,
    montant: Math.round(l.quantite * l.prixUnitaire * 100) / 100,
  }));
  const totaux = calculerTotaux(lignes, 0, taux);
  const paye = colis.reduce((t, c) => t + c.acomptesCorridor.reduce((s, a) => s + Number(a.montant), 0), 0);
  const document: ProformaColis = {
    numeroProforma: `PF-${client.clientCode}-${transport === 'MARITIME' ? 'MAR' : 'AIR'}`,
    createdAt: new Date(),
    devise,
    client: {
      nom: client.fullName,
      code: client.clientCode,
      telephone: client.phoneWhatsapp || client.phoneGn || client.phoneCn || null,
      adresse: client.address,
      langue: client.langue,
    },
    lignes,
    ...totaux,
    tauxTva: taux,
    paye,
    reste: resteAPayer(totaux.totalTtc, paye),
    acomptePossible: circuitCorridor,
  };
  return { document, profil, nombreColis: colis.length };
}

export async function getProformaColis(id: string, withPdf: boolean): Promise<DocumentFile> {
  const { document: d, profil, nombreColis } = await lireProforma(lireCleProforma(id));
  return {
    buffer: withPdf
      ? await avecLangue(d.client.langue, () =>
          generateCorridorDocumentPdf('proforma', d, profil, { documentUrl: documentUrl('pcolis', id) }),
        )
      : Buffer.alloc(0),
    filename: `proforma-${d.numeroProforma}.pdf`,
    summary: {
      type: 'proforma',
      numero: d.numeroProforma,
      clientNom: d.client.nom,
      clientTelephone: d.client.telephone,
      langue: d.client.langue,
      date: d.createdAt.toISOString(),
      montant: d.totalTtc,
      devise: d.devise,
      reste: d.reste,
      factureNumero: d.numeroProforma,
      nombreColis,
      whatsapp: profil.whatsapp,
    },
  };
}

// Message de réception : lien de la proforma et total à régler
export async function proformaPourMessage(colis: Pick<Colis, 'clientId' | 'corridor' | 'transport'>) {
  const cle = { clientId: colis.clientId, corridor: colis.corridor, transport: colis.transport };
  const { document: d, nombreColis } = await lireProforma(cle);
  return {
    url: documentUrl('pcolis', cleProforma(cle)),
    reste: montantDocument(d.reste, d.devise),
    nombreColis,
    // Livraison à domicile ou taxe ajoutée au fret
    fraisCompris: d.montantTva > 0 || d.lignes.length > nombreColis,
  };
}
