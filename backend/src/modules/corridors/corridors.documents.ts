import { avecLangue } from '@/lib/langue';
import { prisma } from '@/lib/prisma';
import { documentUrl } from '@/lib/documentLinks';
import { generateCorridorDocumentPdf, generateCorridorRecuPdf } from '@/lib/pdf/corridorPdf';
import type { DocumentFile } from '@/modules/documents/documents.service';
import {
  CorridorError,
  getDevis,
  getFacture,
  getPaiement,
  getProfil,
  resteApres,
  serializeDevis,
  serializeFacture,
} from './corridors.service';

// Documents des corridors servis par le circuit commun (lien signé envoyé au client, QR code du
// PDF, page publique /document/:token). Le lien ne porte que l'identifiant : le corridor est relu
// en base, si bien qu'un lien ne peut jamais ouvrir le document d'un autre corridor.

export type CorridorDocumentType = 'cdevis' | 'cproforma' | 'cfacture' | 'crecu';

async function corridorDe(type: CorridorDocumentType, id: string) {
  const ligne =
    type === 'cfacture'
      ? await prisma.corridorFacture.findUnique({ where: { id }, select: { corridor: true } })
      : type === 'crecu'
        ? await prisma.corridorPaiement.findUnique({ where: { id }, select: { corridor: true } })
        : await prisma.corridorDevis.findFirst({ where: { id, deletedAt: null }, select: { corridor: true } });
  if (!ligne) throw new CorridorError('Document introuvable.', 404);
  return ligne.corridor;
}

export async function getCorridorDocument(
  type: CorridorDocumentType,
  id: string,
  withPdf: boolean,
): Promise<DocumentFile> {
  const code = await corridorDe(type, id);
  const profil = await getProfil(code);
  const url = documentUrl(type, id);

  if (type === 'cfacture') {
    const f = serializeFacture(await getFacture(code, id));
    return {
      buffer: withPdf
        ? await avecLangue(f.client.langue, () =>
            generateCorridorDocumentPdf('facture', f, profil, { documentUrl: url }),
          )
        : Buffer.alloc(0),
      filename: `facture-${f.numero}.pdf`,
      summary: {
        type: 'facture',
        numero: f.numero,
        clientNom: f.client.nom,
        clientTelephone: f.client.telephone,
        langue: f.client.langue,
        date: new Date(f.createdAt).toISOString(),
        montant: f.totalTtc,
        devise: f.devise,
        reste: f.reste,
        factureNumero: f.numero,
        whatsapp: profil.whatsapp,
      },
    };
  }

  if (type === 'crecu') {
    const recu = await getPaiement(code, id);
    const p = recu.paiement;
    // Acompte (pas encore de facture) : client du colis
    const client = (p.facture?.client ?? p.colis?.client)!;
    return {
      buffer: withPdf
        ? await avecLangue(client.langue, () => generateCorridorRecuPdf(recu, profil, { documentUrl: url }))
        : Buffer.alloc(0),
      filename: `recu-${p.numero}.pdf`,
      summary: {
        type: 'recu',
        numero: p.numero,
        clientNom: client.fullName,
        clientTelephone: client.phoneWhatsapp || client.phoneGn || client.phoneCn || null,
        langue: client.langue,
        date: p.datePaiement.toISOString(),
        montant: Number(p.montant),
        devise: p.devise,
        reste: resteApres(p) ?? 0,
        factureNumero: p.facture?.numero ?? `colis ${p.colis?.trackingId ?? ''}`.trim(),
        acompte: !p.facture,
        whatsapp: profil.whatsapp,
      },
    };
  }

  const variante = type === 'cproforma' ? 'proforma' : 'devis';
  const d = serializeDevis(await getDevis(code, id));
  const numero = variante === 'proforma' ? d.numeroProforma : d.numero;
  return {
    buffer: withPdf
      ? await avecLangue(d.client.langue, () => generateCorridorDocumentPdf(variante, d, profil, { documentUrl: url }))
      : Buffer.alloc(0),
    filename: `${variante}-${numero}.pdf`,
    summary: {
      type: variante,
      numero,
      clientNom: d.client.nom,
      clientTelephone: d.client.telephone,
      langue: d.client.langue,
      date: new Date(d.createdAt).toISOString(),
      montant: d.totalTtc,
      devise: d.devise,
      reste: d.totalTtc,
      factureNumero: d.numero,
      validUntil: new Date(d.validUntil).toISOString(),
      expire: d.expire,
      whatsapp: profil.whatsapp,
    },
  };
}
