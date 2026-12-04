import { prisma } from '@/lib/prisma';
import { getWhatsAppProvider } from './provider';
import { WhatsAppSendParams } from './types';

const provider = getWhatsAppProvider();

async function sendAndLog(
  clientId: string | null,
  phoneNumber: string,
  messageType: 'CONFIRMATION_RECEPTION' | 'ARRIVEE_LOT' | 'RELANCE_IMPAYE' | 'DEPART_LIVRAISON' | 'ARRIVEE_CORRIDOR',
  params: WhatsAppSendParams,
) {
  if (!phoneNumber) return;

  const result = await provider.send(params);

  await prisma.whatsAppMessageLog.create({
    data: {
      clientId,
      phoneNumber,
      messageType,
      status: result.success ? 'ENVOYE' : 'ECHEC',
      payload: { message: params.message },
      errorMessage: result.errorMessage ?? null,
    },
  });

  return result;
}

export async function sendConfirmationReception(
  clientId: string,
  phoneNumber: string,
  trackingId: string,
  montantEstime: number,
  currency: string,
  receiptPdfBase64?: string,
) {
  const message =
    `Bonjour, votre colis ${trackingId} a été enregistré à notre entrepôt de Guangzhou. ` +
    `Montant estimé : ${montantEstime.toLocaleString('fr-FR')} ${currency}. ` +
    `Merci de votre confiance — DSL Air Cargo.`;

  return sendAndLog(clientId, phoneNumber, 'CONFIRMATION_RECEPTION', {
    toPhoneNumber: phoneNumber,
    message,
    attachment: receiptPdfBase64
      ? { filename: `recu-${trackingId}.pdf`, contentBase64: receiptPdfBase64, mimeType: 'application/pdf' }
      : undefined,
  });
}

export async function sendArriveeLotNotification(
  clientId: string,
  phoneNumber: string,
  lotNumber: string,
  trackingIds: string[],
) {
  const message =
    `Bonjour, votre/vos colis (${trackingIds.join(', ')}) du lot ${lotNumber} ` +
    `sont arrivés à l'entrepôt DSL Air Cargo de Madina, Conakry. ` +
    `Vous pouvez venir les récupérer aux heures d'ouverture.`;

  return sendAndLog(clientId, phoneNumber, 'ARRIVEE_LOT', {
    toPhoneNumber: phoneNumber,
    message,
  });
}

export async function sendRelanceImpaye(
  clientId: string,
  phoneNumber: string,
  clientFullName: string,
  montantDu: number,
  currency: string,
) {
  const message =
    `Bonjour ${clientFullName}, nous vous rappelons que votre solde restant dû auprès de ` +
    `DSL Air Cargo est de ${montantDu.toLocaleString('fr-FR')} ${currency}. ` +
    `Merci de régulariser votre situation dès que possible. Pour toute question, contactez-nous.`;

  return sendAndLog(clientId, phoneNumber, 'RELANCE_IMPAYE', {
    toPhoneNumber: phoneNumber,
    message,
  });
}

// Livraison à domicile (Europe, États-Unis, Canada) : le colis part chez le transporteur
export async function sendDepartLivraison(
  clientId: string,
  phoneNumber: string,
  trackingId: string,
  transporteur: string,
  numeroSuivi?: string | null,
) {
  const message =
    `Bonjour, votre colis ${trackingId} est en cours de livraison à votre adresse par ${transporteur}` +
    (numeroSuivi ? ` (numéro de suivi : ${numeroSuivi})` : '') +
    `. Merci de votre confiance — DSL Air Cargo.`;
  return sendAndLog(clientId, phoneNumber, 'DEPART_LIVRAISON', { toPhoneNumber: phoneNumber, message });
}

// Corridors hors Guinée : lot arrivé, facture émise ; la livraison suit le paiement
export async function sendArriveeCorridor(
  clientId: string,
  phoneNumber: string,
  destination: string,
  trackingIds: string[],
  numeroFacture: string,
  montant: string,
  lien: string,
) {
  const message =
    `Bonjour, votre/vos colis (${trackingIds.join(', ')}) sont arrivés (${destination}). ` +
    `Facture ${numeroFacture} : ${montant}. Dès réception du paiement, nous les livrons à votre adresse. ` +
    `Votre facture : ${lien} — DSL Air Cargo.`;
  return sendAndLog(clientId, phoneNumber, 'ARRIVEE_CORRIDOR', { toPhoneNumber: phoneNumber, message });
}

// Corridors hors Guinée : relance d'une facture impayée (bouton de l'agent ou de l'Admin)
export async function sendRelanceCorridor(
  clientId: string,
  phoneNumber: string,
  numeroFacture: string,
  reste: string,
  lien: string,
) {
  const message =
    `Bonjour, il reste ${reste} à régler sur votre facture ${numeroFacture}. ` +
    `Vos colis vous seront livrés dès réception du paiement. Votre facture : ${lien} — DSL Air Cargo.`;
  return sendAndLog(clientId, phoneNumber, 'RELANCE_IMPAYE', { toPhoneNumber: phoneNumber, message });
}
