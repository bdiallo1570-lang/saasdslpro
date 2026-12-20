import { Request, Response } from 'express';
import { prisma } from '@/lib/prisma';
import { canReadPricing, livraisonAutorisee, livraisonMaritimeAutorisee } from './colis.presenter';

// Scan QR à l'arrivée entrepôt Madina (Agent Guinée) : identifie le colis et vérifie
// si sa facture est payée. Règle 3.4 GEMINI.md : un colis ne peut pas être livré tant
// que sa facture n'est pas payée, sauf déblocage manuel admin tracé au journal d'audit.
export async function scanColisHandler(req: Request, res: Response) {
  const trackingId = req.params.trackingId;

  const colis = await prisma.colis.findFirst({
    where: { trackingId, deletedAt: null },
    include: {
      client: true,
      lot: true,
      facture: true,
      corridorFacture: { select: { id: true, numero: true, status: true, totalTtc: true } },
    },
  });

  if (!colis) {
    return res.status(404).json({ success: false, data: null, error: 'Colis introuvable — vérifiez le code scanné.' });
  }

  // Colis maritime : sa facture est la facture maritime de son conteneur (documents du corridor)
  const maritime = colis.transport === 'MARITIME';
  const cf = colis.corridorFacture && colis.corridorFacture.status !== 'ANNULEE' ? colis.corridorFacture : null;
  const facture = maritime
    ? cf && {
        id: cf.id,
        factureNumber: cf.numero,
        status: cf.status === 'PAYEE' ? 'PAYE' : cf.status === 'PARTIELLE' ? 'PARTIEL' : 'IMPAYE',
        montantTotal: cf.totalTtc,
        livraisonDebloqueeManuel: false,
      }
    : colis.facture;
  const estPaye = facture?.status === 'PAYE';
  const livraisonDebloqueeManuel = facture?.livraisonDebloqueeManuel ?? false;

  // Agent Guinée : ne voit ni montant/devise du colis, ni créance client, ni montant de
  // facture — seulement les booléens dérivés nécessaires au verrou de livraison (règle 3.4).
  const canSeePricing = canReadPricing(req.user!.roleName);

  return res.status(200).json({
    success: true,
    data: {
      colis: {
        id: colis.id,
        corridor: colis.corridor,
        transport: colis.transport,
        volumeFactureM3: colis.volumeFactureM3,
        trackingId: colis.trackingId,
        description: colis.description,
        poidsReelKg: colis.poidsReelKg,
        status: colis.status,
        ...(canSeePricing ? { montantEstime: colis.montantEstime, currency: colis.currency } : {}),
      },
      client: {
        id: colis.client.id,
        clientCode: colis.client.clientCode,
        fullName: colis.client.fullName,
        ...(canSeePricing ? { outstandingBalance: colis.client.outstandingBalance } : {}),
      },
      lot: colis.lot ? { lotNumber: colis.lot.lotNumber, status: colis.lot.status } : null,
      facture: facture
        ? {
            id: facture.id,
            factureNumber: facture.factureNumber,
            status: facture.status,
            ...(canSeePricing ? { montantTotal: facture.montantTotal } : {}),
            livraisonDebloqueeManuel,
          }
        : null,
      paymentStatus: !facture ? 'NON_FACTURE' : estPaye ? 'PAYE' : 'IMPAYE_OU_PARTIEL',
      livraisonAutorisee: maritime ? livraisonMaritimeAutorisee(cf) : livraisonAutorisee(colis.facture),
    },
    error: null,
  });
}
