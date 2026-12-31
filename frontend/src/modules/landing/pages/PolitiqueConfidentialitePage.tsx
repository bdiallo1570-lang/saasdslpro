import { tr, trx } from '@/lib/i18n';
import { ShieldCheck } from 'lucide-react';
import { LegalLayout, Liste } from '../legal/LegalLayout';
import { ADRESSE, LegalSection, WHATSAPP } from '../legal/legalInfo';

// Politique de confidentialité, publique. Le contenu décrit ce que fait réellement la plateforme
// (données en base, stockage navigateur, prestataires) : à mettre à jour si l'un d'eux change.

const SECTIONS: LegalSection[] = [
  {
    id: 'responsable',
    titre: tr('Qui est responsable de vos données'),
    contenu: (
      <p>
        {trx(
          'DSL Air Cargo, entreprise de fret aérien et maritime entre la Chine et la Guinée, est responsable des données traitées sur ce site et dans sa plateforme de gestion. Vous pouvez nous joindre sur WhatsApp au {0} ou à notre boutique : {1}.',
          WHATSAPP,
          ADRESSE,
        )}
      </p>
    ),
  },
  {
    id: 'donnees',
    titre: tr('Les données que nous collectons'),
    contenu: (
      <>
        <p>{tr('Nous ne collectons que ce qui est utile pour transporter, facturer et livrer vos colis :')}</p>
        <Liste
          items={[
            <>
              <strong>{tr('Identité et contact')}</strong>{' '}
              {tr(': nom, numéros de téléphone (Guinée, Chine, WhatsApp), adresse, et votre code client.')}
            </>,
            <>
              <strong>{tr('Vos colis')}</strong>{' '}
              {tr(
                ': description des marchandises, poids, dimensions, photos prises à la réception, dates et étapes d’acheminement.',
              )}
            </>,
            <>
              <strong>{tr('Facturation')}</strong>{' '}
              {tr(
                ': devis, factures, montants, paiements effectués (montant, date, mode de paiement, référence) et reçus.',
              )}
            </>,
            <>
              <strong>{tr('Messages')}</strong>{' '}
              {tr(
                ': les messages WhatsApp que la plateforme vous envoie (réception de votre colis, arrivée, rappels de paiement) sont conservés avec leur date.',
              )}
            </>,
            <>
              <strong>{tr('Retrait')}</strong>{' '}
              {tr(
                ': si quelqu’un retire un colis à votre place, son nom et le numéro de sa pièce d’identité sont inscrits sur le bon de sortie.',
              )}
            </>,
            <>
              <strong>{tr('Espace client')}</strong>
              {tr(
                ', si vous l’activez : numéro de téléphone, e-mail éventuel et mot de passe, enregistré uniquement sous forme chiffrée.',
              )}
            </>,
            <>
              <strong>{tr('Traçabilité')}</strong>{' '}
              {tr(
                ': chaque action de notre personnel sur un colis (enregistrement, correction, changement de statut, remise) est inscrite dans un journal, avec son auteur et sa date.',
              )}
            </>,
            <>
              <strong>{tr('Statistiques de visite')}</strong>{' '}
              {tr(
                ': pages consultées du site public, pays, type d’appareil et navigateur, mesurés de façon anonyme, sans cookie ni identifiant personnel. Les écrans de l’espace de gestion ne sont pas mesurés.',
              )}
            </>,
          ]}
        />
        <p className="mt-4">
          {tr(
            'Le calculateur de prix et le suivi de colis du site ne demandent ni nom ni téléphone : seuls le poids saisi ou le numéro de suivi sont utilisés, le temps de vous répondre.',
          )}
        </p>
      </>
    ),
  },
  {
    id: 'utilisation',
    titre: tr('Pourquoi nous les utilisons'),
    contenu: (
      <Liste
        items={[
          tr(
            'Réceptionner vos colis à notre entrepôt en Chine, les expédier, les dédouaner et vous les remettre en Guinée.',
          ),
          tr('Établir vos devis, factures et reçus, et enregistrer vos paiements.'),
          tr('Vous tenir informé de l’avancement de vos envois et de ce qui reste à payer.'),
          tr('Vérifier l’identité de la personne qui retire un colis, pour qu’il soit remis à la bonne personne.'),
          tr('Assurer la sécurité de la plateforme et garder une trace de chaque modification.'),
          tr('Respecter nos obligations légales, notamment comptables.'),
        ]}
      />
    ),
  },
  {
    id: 'partage',
    titre: tr('Qui peut y accéder'),
    contenu: (
      <>
        <p>
          <strong>{tr('Nous ne vendons ni ne louons vos données.')}</strong> {tr('Elles ne sont accessibles qu’à :')}
        </p>
        <Liste
          items={[
            <>
              <strong>{tr('Notre personnel')}</strong>
              {tr(
                ', en Chine et en Guinée, chacun selon son rôle (réception, caisse, administration) et uniquement pour ce dont il a besoin.',
              )}
            </>,
            <>
              <strong>{tr('Nos prestataires techniques')}</strong>
              {tr(
                ', qui agissent pour notre compte : Vercel et Render (hébergement du site et de la plateforme, statistiques de visite anonymes avec Vercel Analytics), Green API et WhatsApp (envoi des messages). Ils n’utilisent pas vos données pour leur propre compte.',
              )}
            </>,
            <>
              <strong>{tr('Les autorités')}</strong>
              {tr(', lorsque la loi nous y oblige (par exemple la douane pour le dédouanement).')}
            </>,
          ]}
        />
        <p className="mt-4">
          {tr(
            'Vos factures, reçus et devis peuvent vous être envoyés sous forme d’un lien personnel, protégé par une signature et valable 180 jours. Toute personne qui possède ce lien peut ouvrir le document : ne le transférez qu’aux personnes de confiance.',
          )}
        </p>
      </>
    ),
  },
  {
    id: 'transferts',
    titre: tr('Données hors de Guinée'),
    contenu: (
      <p>
        {tr(
          'Notre activité relie la Chine et la Guinée : vos données sont donc consultées par notre équipe de Guangzhou pour réceptionner vos colis. Les serveurs de nos hébergeurs peuvent aussi se trouver hors de Guinée. Dans tous les cas, l’accès reste limité aux personnes et prestataires décrits ci-dessus.',
        )}
      </p>
    ),
  },
  {
    id: 'conservation',
    titre: tr('Combien de temps nous les gardons'),
    contenu: (
      <Liste
        items={[
          <>
            <strong>{tr('Factures, reçus et paiements')}</strong>{' '}
            {tr(': 10 ans, durée de conservation des pièces comptables prévue par le droit OHADA.')}
          </>,
          <>
            <strong>{tr('Fiche client, colis, devis et messages')}</strong>{' '}
            {tr(': 3 ans après votre dernier envoi, puis ils sont supprimés ou rendus anonymes.')}
          </>,
          <>
            <strong>{tr('Espace client')}</strong>{' '}
            {tr(': tant que votre compte est actif ; vous pouvez demander sa fermeture à tout moment.')}
          </>,
          <>
            <strong>{tr('Journal des actions')}</strong> {tr(': aussi longtemps que les données qu’il concerne.')}
          </>,
        ]}
      />
    ),
  },
  {
    id: 'securite',
    titre: tr('Comment nous les protégeons'),
    contenu: (
      <Liste
        items={[
          tr('Échanges chiffrés entre votre appareil et nos serveurs (HTTPS).'),
          tr('Mots de passe enregistrés uniquement sous forme chiffrée : personne, même chez nous, ne peut les lire.'),
          tr(
            'Accès du personnel limité selon son rôle ; chaque action est inscrite dans un journal que le personnel ne peut ni modifier ni effacer.',
          ),
          tr('Liens de documents signés et limités dans le temps.'),
        ]}
      />
    ),
  },
  {
    id: 'navigateur',
    titre: tr('Cookies et stockage sur votre appareil'),
    contenu: (
      <p>
        {tr('Ce site n’utilise')} <strong>{tr('aucun cookie publicitaire ni de suivi')}</strong>
        {tr(
          '. La fréquentation est mesurée avec Vercel Analytics, de façon anonyme : sans cookie, sans identifiant personnel et sans rien enregistrer sur votre appareil. Lorsque vous vous connectez à votre espace, votre navigateur garde seulement de quoi rester connecté (effacé à la déconnexion), votre préférence d’affichage (mode clair ou sombre) et le fait que vous avez fermé le bandeau d’information sur les cookies. Ces informations restent sur votre appareil.',
        )}
      </p>
    ),
  },
  {
    id: 'droits',
    titre: tr('Vos droits'),
    contenu: (
      <>
        <p>{tr('Vous pouvez à tout moment :')}</p>
        <Liste
          items={[
            tr('savoir quelles données nous avons sur vous et en obtenir une copie ;'),
            tr('faire corriger une information inexacte ou incomplète ;'),
            tr(
              'demander la suppression de vos données, sauf celles que la loi nous oblige à garder (pièces comptables) ;',
            ),
            tr('vous opposer à recevoir des messages qui ne concernent pas directement un de vos envois.'),
          ]}
        />
        <p className="mt-4">
          {trx(
            'Écrivez-nous sur WhatsApp au {0} ou passez à notre boutique. Nous pourrons vous demander de confirmer votre identité (par exemple depuis le numéro enregistré à votre nom) avant de répondre, et nous vous répondrons dans un délai de 30 jours.',
            WHATSAPP,
          )}
        </p>
      </>
    ),
  },
  {
    id: 'loi',
    titre: tr('Cadre légal et mises à jour'),
    contenu: (
      <p>
        {tr(
          'Cette politique s’inscrit dans le cadre de la loi guinéenne L/2016/037/AN du 28 juillet 2016 relative à la cybersécurité et à la protection des données à caractère personnel. Nous pouvons la faire évoluer, par exemple si nous ajoutons un service ; la date de dernière mise à jour figure en haut de cette page.',
        )}
      </p>
    ),
  },
];

const EN_BREF = [
  tr('Vos données servent uniquement à transporter, facturer et livrer vos colis.'),
  tr('Nous ne les vendons pas et n’utilisons aucun cookie publicitaire.'),
  tr('Vous pouvez les consulter, les corriger ou demander leur suppression sur WhatsApp.'),
];

export default function PolitiqueConfidentialitePage() {
  return (
    <LegalLayout
      surtitre={tr('Vos données')}
      Icone={ShieldCheck}
      titre={tr('Politique de confidentialité')}
      description={tr(
        'Comment DSL Air Cargo collecte, utilise et protège vos données lors de vos envois Chine-Guinée, et comment exercer vos droits.',
      )}
      intro={tr(
        'Ce que nous faisons des informations que vous nous confiez quand vous expédiez avec DSL Air Cargo, et comment garder la main dessus.',
      )}
      miseAJour={tr('19 novembre 2026')}
      enBref={EN_BREF}
      sections={SECTIONS}
      question={tr('Une question sur vos données ?')}
      autrePage={{ to: '/conditions-generales', label: tr('Conditions générales') }}
    />
  );
}
