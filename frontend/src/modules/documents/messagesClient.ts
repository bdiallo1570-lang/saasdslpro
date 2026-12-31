import type { Langue } from '@/lib/i18n';
import type { DocumentSummary } from './documents.api';

// Messages WhatsApp pré-remplis envoyés au client : rédigés dans la langue de sa fiche, qui n'est pas
// forcément celle de l'écran de l'agent. Les deux versions sont donc écrites ici.

export const langueClient = (langue?: string | null): Langue => (langue === 'en' ? 'en' : 'fr');

const centimes = (devise: string) =>
  devise === 'GNF' ? undefined : { minimumFractionDigits: 2, maximumFractionDigits: 2 };

export function messageDocument(s: DocumentSummary, url: string): string {
  const en = langueClient(s.langue) === 'en';
  const locale = en ? 'en-GB' : 'fr-FR';
  const prenom = s.clientNom.split(' ')[0];
  const m = (v: number) => `${v.toLocaleString(locale, centimes(s.devise))} ${s.devise}`;
  const n = s.nombreColis ?? 0;
  const jour = s.validUntil && new Date(s.validUntil).toLocaleDateString(locale, { day: 'numeric', month: 'long' });

  if (en) {
    if (n) {
      return `Hello ${prenom}, here is your DSL Air Cargo proforma invoice ${s.numero} for your ${n > 1 ? `${n} parcels` : 'parcel'} received in Guangzhou. Total: ${m(s.montant)}. Balance due: ${m(s.reste)}.\n\nView and download it: ${url}\n\nThank you for your trust!\nDSL Air Cargo`;
    }
    if (s.type === 'devis' || s.type === 'proforma') {
      return `Hello ${prenom}, here is your DSL Air Cargo ${s.type === 'devis' ? 'quote' : 'proforma invoice'} ${s.numero}, for ${m(s.montant)}.${jour ? ` Valid until ${jour}.` : ''}\n\nView and download it: ${url}\n\nReply here to accept it or ask a question.\nDSL Air Cargo`;
    }
    const reste = s.reste > 0 ? `Balance due: ${m(s.reste)}.` : 'Your invoice is paid in full.';
    const corps =
      s.type === 'facture'
        ? `here is your DSL Air Cargo invoice ${s.numero}, for ${m(s.montant)}. ${reste}`
        : s.acompte
          ? `we have received your deposit of ${m(s.montant)} for ${s.factureNumero.replace(/^colis /, 'parcel ')}. It will be deducted from your invoice when the lot arrives.`
          : `we have received your payment of ${m(s.montant)} (invoice ${s.factureNumero}). ${reste}`;
    return `Hello ${prenom}, ${corps}\n\n${s.type === 'facture' ? 'Download your invoice' : 'Your receipt'}: ${url}\n\nThank you for your trust!\nDSL Air Cargo`;
  }

  if (n) {
    return `Bonjour ${prenom}, voici votre facture proforma ${s.numero} de DSL Air Cargo pour ${n > 1 ? `vos ${n} colis reçus` : 'votre colis reçu'} à Guangzhou. Total : ${m(s.montant)}. Reste à payer : ${m(s.reste)}.\n\nConsultez-la et téléchargez-la : ${url}\n\nMerci de votre confiance !\nDSL Air Cargo`;
  }
  if (s.type === 'devis' || s.type === 'proforma') {
    return `Bonjour ${prenom}, voici ${s.type === 'devis' ? 'votre devis' : 'votre facture proforma'} ${s.numero} de DSL Air Cargo, d'un montant de ${m(s.montant)}.${jour ? ` Valable jusqu'au ${jour}.` : ''}\n\nConsultez et téléchargez-le : ${url}\n\nRépondez-nous ici pour l'accepter ou poser une question.\nDSL Air Cargo`;
  }
  const reste = s.reste > 0 ? `Reste à payer : ${m(s.reste)}.` : 'Votre facture est entièrement réglée.';
  const corps =
    s.type === 'facture'
      ? `voici votre facture ${s.numero} de DSL Air Cargo, d'un montant de ${m(s.montant)}. ${reste}`
      : s.acompte
        ? `nous avons bien reçu votre acompte de ${m(s.montant)} pour le ${s.factureNumero}. Il sera déduit de votre facture à l'arrivée du lot.`
        : `nous avons bien reçu votre paiement de ${m(s.montant)} (facture ${s.factureNumero}). ${reste}`;
  return `Bonjour ${prenom}, ${corps}\n\n${s.type === 'facture' ? 'Téléchargez votre facture' : 'Votre reçu'} : ${url}\n\nMerci de votre confiance !\nDSL Air Cargo`;
}

export function messageAcces(nom: string, identifiant: string, motDePasse: string, langue?: string | null): string {
  const prenom = nom.split(' ')[0];
  const adresse = `${window.location.origin}/connexion`;
  return langueClient(langue) === 'en'
    ? `Hello ${prenom}, your DSL Air Cargo client area is ready: find and download all your invoices and receipts.\n\nSign in: ${adresse}\nLogin: ${identifiant}\nPassword: ${motDePasse}\n\nKeep this message to yourself. DSL Air Cargo`
    : `Bonjour ${prenom}, votre espace client DSL Air Cargo est prêt : retrouvez et téléchargez toutes vos factures et reçus.\n\nConnexion : ${adresse}\nIdentifiant : ${identifiant}\nMot de passe : ${motDePasse}\n\nGardez ce message pour vous. DSL Air Cargo`;
}

export function messageColisArrive(nom: string, lot: string | null | undefined, langue?: string | null): string {
  return langueClient(langue) === 'en'
    ? `Hello ${nom}, your parcel${lot ? ` from lot ${lot}` : ''} has arrived in Madina. Please come and collect your goods. — DSL Air Cargo`
    : `Bonjour ${nom}, votre colis${lot ? ` du lot ${lot}` : ''} est arrivé à Madina. Merci de passer récupérer votre marchandise. — DSL Air Cargo`;
}
