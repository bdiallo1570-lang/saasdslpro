import { tr, trx } from '@/lib/i18n';
import { CREDITS_PHOTOS } from '../photos';
import { Link } from 'react-router-dom';
import { FileText } from 'lucide-react';
import { LegalLayout, Liste } from '../legal/LegalLayout';
import { ADRESSE, LegalSection, WHATSAPP } from '../legal/legalInfo';

// Conditions générales de vente et de transport, publiques. Elles reprennent les règles déjà
// annoncées sur le site (FAQ, produits interdits) et appliquées par la plateforme (poids réel de
// Chine, tarif du jour de l'enregistrement, remise après paiement complet, devis à 15 jours),
// plus trois règles fixées par la direction : responsabilité limitée au fret payé, stockage
// gratuit 30 jours, réclamations au retrait ou sous 48 h. Aucun prix ici : ils sont en base.

const SECTIONS: LegalSection[] = [
  {
    id: 'objet',
    titre: tr('Objet et acceptation'),
    contenu: (
      <p>
        {tr(
          'Ces conditions s’appliquent à tous les services de DSL Air Cargo : fret aérien et fret maritime de la Chine vers la Guinée. En déposant un colis dans l’un de nos entrepôts, ou en acceptant un devis, vous acceptez ces conditions. Ce sont celles en vigueur le jour du dépôt de votre colis qui s’appliquent à cet envoi.',
        )}
      </p>
    ),
  },
  {
    id: 'services',
    titre: tr('Nos services'),
    contenu: (
      <Liste
        items={[
          <>
            <strong>{tr('Réception')}</strong>{' '}
            {tr(
              'de vos colis à Guangzhou, dans notre entrepôt aérien ou notre entrepôt maritime selon le mode choisi. Chaque colis est pesé, enregistré et reçoit un numéro de suivi.',
            )}
          </>,
          <>
            <strong>{tr('Transport')}</strong> {tr('jusqu’à Conakry, par avion ou par bateau.')}
          </>,
          <>
            <strong>{tr('Dédouanement')}</strong>{' '}
            {tr('à l’arrivée : inclus dans le prix, en aérien comme en maritime.')}
          </>,
          <>
            <strong>{tr('Mise à disposition')}</strong>{' '}
            {tr('à notre entrepôt de Madina, avec un message WhatsApp dès que votre colis est disponible.')}
          </>,
        ]}
      />
    ),
  },
  {
    id: 'marchandises',
    titre: tr('Vos marchandises'),
    contenu: (
      <>
        <p>
          {tr(
            'Vous êtes responsable du contenu de vos colis et de l’exactitude de leur description. Certains produits sont',
          )}{' '}
          <strong>interdits</strong>{' '}
          {tr(
            ': matières dangereuses (explosifs, produits inflammables, corrosifs, radioactifs), armes et drogues, contrefaçons et faux documents, batteries au lithium seules en avion, liquides non identifiés, animaux vivants et denrées périssables non autorisées.',
          )}
        </p>
        <p className="mt-3">
          {tr('D’autres passent')} <strong>{tr('sous conditions')}</strong>{' '}
          {tr(
            ': batteries intégrées aux appareils, liquides, crèmes et poudres bien identifiés et fermés hermétiquement, médicaments réglementés et déclarés. En cas de doute, demandez-nous avant d’envoyer.',
          )}
        </p>
        <Liste
          items={[
            tr('Nous pouvons refuser un colis interdit, mal décrit ou mal emballé.'),
            tr('L’emballage est à votre charge : cartons solides, objets fragiles protégés et signalés.'),
            tr(
              'Si un contenu interdit ou non déclaré entraîne une saisie, une amende ou des frais, ils restent à votre charge.',
            ),
          ]}
        />
      </>
    ),
  },
  {
    id: 'prix',
    titre: tr('Prix et calcul'),
    contenu: (
      <>
        <Liste
          items={[
            <>
              <strong>{tr('Aérien')}</strong>{' '}
              {tr(
                ': prix au kilo selon la catégorie de marchandise (Standard ou Sensible), tout compris jusqu’à Madina, dédouanement inclus. Un prix négocié peut être accordé pour les gros volumes.',
              )}
            </>,
            <>
              <strong>{tr('Poids facturé')}</strong>{' '}
              {tr(
                ': le poids réel pesé à la réception en Chine. C’est lui qui fait foi ; un écart constaté à l’arrivée est vérifié et vous est communiqué avant tout ajustement.',
              )}
            </>,
            <>
              <strong>{tr('Maritime')}</strong> {tr(': prix au mètre cube (m³), dédouanement inclus.')}
            </>,
            <>
              <strong>{tr('Tarif appliqué')}</strong>{' '}
              {tr(
                ': celui en vigueur le jour où votre colis est enregistré à notre entrepôt. Les tarifs du jour sont affichés sur notre site.',
              )}
            </>,
            <>
              <strong>{tr('Devis')}</strong>{' '}
              {tr(
                ': valable jusqu’à la date indiquée dessus (15 jours par défaut). Une facture proforma est une proposition de prix, sans valeur de facture.',
              )}
            </>,
          ]}
        />
        <p className="mt-4">{tr('Les montants sont exprimés et payables en francs guinéens (GNF).')}</p>
      </>
    ),
  },
  {
    id: 'delais',
    titre: tr('Délais'),
    contenu: (
      <p>
        {tr(
          'Dès que votre colis est enregistré et placé sur un vol, nous vous donnons une date d’arrivée estimée. En maritime, comptez environ 3 mois de Guangzhou à Madina. Ces délais sont',
        )}{' '}
        <strong>{tr('indicatifs')}</strong>{' '}
        {tr(
          ': un retard dû aux compagnies de transport, à la douane, à la météo ou à un événement que nous ne maîtrisons pas ne donne pas lieu à indemnisation.',
        )}
      </p>
    ),
  },
  {
    id: 'paiement',
    titre: tr('Paiement'),
    contenu: (
      <Liste
        items={[
          tr('Au comptoir de Madina, en espèces, par Orange Money ou par virement.'),
          tr('En une ou plusieurs fois : chaque paiement donne lieu à un reçu, et votre solde reste consultable.'),
          <>
            <strong>{tr('Un colis n’est remis qu’une fois sa facture entièrement payée.')}</strong>
          </>,
        ]}
      />
    ),
  },
  {
    id: 'retrait',
    titre: tr('Retrait et stockage'),
    contenu: (
      <Liste
        items={[
          tr('Votre colis est à retirer à notre entrepôt de Madina dès réception de notre message de disponibilité.'),
          tr(
            'Une autre personne peut le retirer pour vous : son nom et le numéro de sa pièce d’identité sont inscrits sur le bon de sortie.',
          ),
          <>
            <strong>{tr('Stockage gratuit pendant 30 jours')}</strong>{' '}
            {tr(
              'à compter du message de disponibilité. Au-delà, des frais de stockage peuvent être facturés ; leur montant vous est communiqué sur demande.',
            )}
          </>,
          tr(
            'Un colis non retiré 6 mois après le message de disponibilité, et malgré une relance de notre part, est considéré comme abandonné : nous pouvons alors en disposer.',
          ),
        ]}
      />
    ),
  },
  {
    id: 'responsabilite',
    titre: tr('Responsabilité'),
    contenu: (
      <>
        <p>
          {tr(
            'Nous sommes responsables de votre colis de sa réception à notre entrepôt de Guangzhou jusqu’à sa remise à Madina. S’il est perdu ou endommagé par notre faute pendant cette période,',
          )}{' '}
          <strong>{tr('nous vous remboursons les frais de transport payés pour ce colis')}</strong>
          {tr(
            '. La valeur de la marchandise elle-même n’est pas couverte : pour des marchandises de valeur, nous vous conseillons de les assurer.',
          )}
        </p>
        <p className="mt-3">{tr('Notre responsabilité ne s’applique pas aux dommages qui viennent :')}</p>
        <Liste
          items={[
            tr('d’un emballage insuffisant ou inadapté ;'),
            tr('de la nature même de la marchandise (fragilité, péremption, fuite d’un liquide mal fermé) ;'),
            tr('d’un contenu interdit, non déclaré ou mal décrit, y compris sa saisie par la douane ;'),
            tr(
              'd’un événement que nous ne pouvons ni prévoir ni empêcher (catastrophe, guerre, décision des autorités).',
            ),
          ]}
        />
      </>
    ),
  },
  {
    id: 'reclamations',
    titre: tr('Réclamations'),
    contenu: (
      <>
        <p>
          {tr(
            'Vérifiez votre colis au moment du retrait et signalez tout problème (colis abîmé, ouvert ou manquant) avant de partir. Si vous le découvrez après, vous avez',
          )}{' '}
          <strong>{tr('48 heures')}</strong> {tr('pour nous le signaler, avec votre numéro de suivi et des photos.')}
        </p>
        <p className="mt-3">
          {trx(
            'Passé ce délai sans réserve, le colis est considéré comme remis en bon état. Les réclamations se font sur WhatsApp au {0} ou à notre boutique : {1}.',
            WHATSAPP,
            ADRESSE,
          )}
        </p>
      </>
    ),
  },
  {
    id: 'donnees',
    titre: tr('Données personnelles'),
    contenu: (
      <p>
        {tr(
          'Les informations que vous nous confiez servent uniquement à traiter vos envois. Leur utilisation et vos droits sont détaillés dans notre',
        )}{' '}
        <Link to="/confidentialite" className="underline-offset-2 hover:underline">
          {tr('politique de confidentialité')}
        </Link>
        .
      </p>
    ),
  },
  {
    id: 'litiges',
    titre: tr('Droit applicable et litiges'),
    contenu: (
      <p>
        {tr(
          'Ces conditions sont soumises au droit guinéen. En cas de désaccord, nous cherchons d’abord une solution amiable avec vous. À défaut, le litige est porté devant les juridictions compétentes de Conakry.',
        )}
      </p>
    ),
  },
  {
    id: 'credits-photos',
    titre: tr('Crédits photos'),
    contenu: (
      <>
        <p>{tr('Photos de Conakry issues de Wikimedia Commons, recadrées pour ce site :')}</p>
        <ul className="mt-3 space-y-2">
          {CREDITS_PHOTOS.map((c) => (
            <li key={c.source}>
              <a href={c.source} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                {c.sujet}
              </a>{' '}
              : {c.auteur},{' '}
              <a
                href={c.lienLicence}
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-2"
              >
                {c.licence}
              </a>
            </li>
          ))}
        </ul>
      </>
    ),
  },
];

const EN_BREF = [
  tr('Prix au kilo sur le poids réel pesé en Chine (aérien) ou au m³ (maritime).'),
  tr('Votre colis vous est remis à Madina une fois sa facture entièrement payée.'),
  tr('Stockage gratuit 30 jours ; tout problème est à signaler au retrait ou sous 48 h.'),
];

export default function ConditionsGeneralesPage() {
  return (
    <LegalLayout
      surtitre={tr('Nos engagements')}
      Icone={FileText}
      titre={tr('Conditions générales')}
      description={tr(
        'Conditions générales de DSL Air Cargo : prix, paiement, retrait à Madina, stockage, responsabilité et réclamations pour vos envois Chine-Guinée.',
      )}
      intro={tr(
        'Les règles qui s’appliquent quand vous confiez un colis à DSL Air Cargo, de la Chine jusqu’à la remise à Conakry.',
      )}
      miseAJour={tr('19 novembre 2026')}
      enBref={EN_BREF}
      sections={SECTIONS}
      question={tr('Une question sur ces conditions ?')}
      autrePage={{ to: '/confidentialite', label: tr('Politique de confidentialité') }}
    />
  );
}
