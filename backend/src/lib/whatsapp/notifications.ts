import { avecLangue, locale, tr, traduire } from '@/lib/langue';
import { prisma } from '@/lib/prisma';
import { getWhatsAppProvider } from './provider';

const provider = getWhatsAppProvider();

async function sendAndLog(
  clientId: string | null,
  phoneNumber: string,
  messageType: 'CONFIRMATION_RECEPTION' | 'ARRIVEE_LOT' | 'RELANCE_IMPAYE' | 'DEPART_LIVRAISON' | 'ARRIVEE_CORRIDOR',
  // Rédigé dans la langue de la fiche du client
  rediger: () => string,
) {
  if (!phoneNumber) return;

  const client = clientId
    ? await prisma.client.findUnique({ where: { id: clientId }, select: { langue: true } })
    : null;
  const message = avecLangue(client?.langue, rediger);
  const result = await provider.send({ toPhoneNumber: phoneNumber, message });

  await prisma.whatsAppMessageLog.create({
    data: {
      clientId,
      phoneNumber,
      messageType,
      status: result.success ? 'ENVOYE' : 'ECHEC',
      payload: { message },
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
  // Facture proforma : total à régler pour les colis pas encore facturés du client, et son lien
  proforma?: { url: string; reste: string; nombreColis: number; fraisCompris: boolean },
) {
  const rediger = () =>
    tr('Bonjour, votre colis {0} a été enregistré à notre entrepôt de Guangzhou.', trackingId) +
    ' ' +
    (tr('Montant estimé : {0} {1}.', montantEstime.toLocaleString(locale()), currency) + ' ') +
    (proforma
      ? tr(
          'Total à régler{0} : {1}{2}.',
          proforma.nombreColis > 1 ? ' ' + tr('pour vos {0} colis en cours', proforma.nombreColis) : '',
          traduire(proforma.reste),
          proforma.fraisCompris ? ' ' + tr('(frais et taxes compris)') : '',
        ) +
        ' ' +
        (tr('Votre facture proforma : {0} .', proforma.url) + ' ')
      : '') +
    tr('Merci de votre confiance — DSL Air Cargo.');

  return sendAndLog(clientId, phoneNumber, 'CONFIRMATION_RECEPTION', rediger);
}

export async function sendArriveeLotNotification(
  clientId: string,
  phoneNumber: string,
  lotNumber: string,
  trackingIds: string[],
) {
  const rediger = () =>
    tr('Bonjour, votre/vos colis ({0}) du lot {1}', trackingIds.join(', '), lotNumber) +
    ' ' +
    (tr("sont arrivés à l'entrepôt DSL Air Cargo de Madina, Conakry.") + ' ') +
    tr("Vous pouvez venir les récupérer aux heures d'ouverture.");

  return sendAndLog(clientId, phoneNumber, 'ARRIVEE_LOT', rediger);
}

export async function sendRelanceImpaye(
  clientId: string,
  phoneNumber: string,
  clientFullName: string,
  montantDu: number,
  currency: string,
) {
  const rediger = () =>
    tr('Bonjour {0}, nous vous rappelons que votre solde restant dû auprès de', clientFullName) +
    ' ' +
    (tr('DSL Air Cargo est de {0} {1}.', montantDu.toLocaleString(locale()), currency) + ' ') +
    tr('Merci de régulariser votre situation dès que possible. Pour toute question, contactez-nous.');

  return sendAndLog(clientId, phoneNumber, 'RELANCE_IMPAYE', rediger);
}

// Livraison à domicile (Europe, États-Unis, Canada) : le colis part chez le transporteur
export async function sendDepartLivraison(
  clientId: string,
  phoneNumber: string,
  trackingId: string,
  transporteur: string,
  numeroSuivi?: string | null,
) {
  const rediger = () =>
    tr('Bonjour, votre colis {0} est en cours de livraison à votre adresse par {1}', trackingId, transporteur) +
    (numeroSuivi ? ' ' + tr('(numéro de suivi : {0})', numeroSuivi) : '') +
    tr('. Merci de votre confiance — DSL Air Cargo.');
  return sendAndLog(clientId, phoneNumber, 'DEPART_LIVRAISON', rediger);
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
  const rediger = () =>
    tr('Bonjour, votre/vos colis ({0}) sont arrivés ({1}).', trackingIds.join(', '), traduire(destination)) +
    ' ' +
    (tr(
      'Facture {0} : {1}. Dès réception du paiement, nous les livrons à votre adresse.',
      numeroFacture,
      traduire(montant),
    ) +
      ' ') +
    tr('Votre facture : {0} — DSL Air Cargo.', lien);
  return sendAndLog(clientId, phoneNumber, 'ARRIVEE_CORRIDOR', rediger);
}

// Arrivée d'un colis déjà entièrement payé : rien à régler
export async function sendArriveeCorridorRegle(
  clientId: string,
  phoneNumber: string,
  destination: string,
  trackingIds: string[],
  numeroFacture: string,
  lien: string,
) {
  const rediger = () =>
    tr('Bonjour, votre/vos colis ({0}) sont arrivés ({1}).', trackingIds.join(', '), traduire(destination)) +
    ' ' +
    tr('Facture {0} déjà réglée, merci. Votre facture : {1} — DSL Air Cargo.', numeroFacture, lien);
  return sendAndLog(clientId, phoneNumber, 'ARRIVEE_CORRIDOR', rediger);
}

// Corridors hors Guinée : relance d'une facture impayée (bouton de l'agent ou de l'Admin)
export async function sendRelanceCorridor(
  clientId: string,
  phoneNumber: string,
  numeroFacture: string,
  reste: string,
  lien: string,
) {
  const rediger = () =>
    tr('Bonjour, il reste {0} à régler sur votre facture {1}.', traduire(reste), numeroFacture) +
    ' ' +
    tr('Vos colis vous seront livrés dès réception du paiement. Votre facture : {0} — DSL Air Cargo.', lien);
  return sendAndLog(clientId, phoneNumber, 'RELANCE_IMPAYE', rediger);
}
