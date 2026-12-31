import { BoutonLangue } from '@/components/BoutonLangue';
import { LOCALE, tr, trx } from '@/lib/i18n';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Download, ExternalLink, FileText, MessageCircle, Receipt, ShieldCheck } from 'lucide-react';
import { formatNumber } from '@/lib/format';
import { avecCentimes, DocumentSummary, getPublicDocument, montantDocument, publicPdfUrl } from '../documents.api';
import { usePageMeta } from '@/lib/pageMeta';

// Numéro WhatsApp de l'entreprise (le même que sur les factures et la landing)
const WHATSAPP_DSL = '224628674895';
const EASE_OUT = [0.16, 1, 0.3, 1] as const;

// Page publique ouverte par le client depuis le lien WhatsApp ou le QR code de son PDF : résumé du
// document et téléchargement, sans compte. L'accès repose sur la signature du lien.
export default function DocumentPage() {
  // Document personnel (facture, reçu, devis) : jamais dans les moteurs de recherche
  usePageMeta({
    titre: tr('Votre document'),
    description: tr('Votre document DSL Air Cargo à télécharger.'),
    indexable: false,
  });
  const { token = '' } = useParams();
  const [doc, setDoc] = useState<DocumentSummary | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    getPublicDocument(token)
      .then(setDoc)
      .catch(() => setFailed(true));
  }, [token]);

  return (
    <div className="relative flex min-h-screen flex-col items-center bg-ink-950 px-4 py-10 text-cream">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(ellipse_at_top,rgba(245,158,11,0.18),transparent_70%)]" />

      <Link to="/" className="relative flex items-center gap-3">
        <img
          src="/images/backgrounds/dsl-logo-96.webp"
          alt=""
          className="h-11 w-11 rounded-full bg-white object-cover"
        />
        <span className="font-editorial text-2xl">DSL Air Cargo</span>
      </Link>

      <BoutonLangue sombre className="relative mt-5" />

      <main className="relative mt-6 w-full max-w-md">
        {!doc && !failed && (
          <div className="space-y-4 rounded-3xl border border-white/10 bg-white/[0.03] p-7">
            <div className="h-4 w-32 animate-pulse rounded bg-white/10" />
            <div className="h-9 w-56 animate-pulse rounded bg-white/10" />
            <div className="h-24 animate-pulse rounded-2xl bg-white/5" />
            <div className="h-12 animate-pulse rounded-xl bg-white/10" />
          </div>
        )}

        {failed && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: EASE_OUT }}
            className="rounded-3xl border border-white/10 bg-white/[0.03] p-7 text-center"
          >
            <FileText size={34} className="mx-auto text-slate-500" />
            <h1 className="mt-4 text-xl font-semibold">{tr("Ce lien n'est plus valable")}</h1>
            <p className="mt-2 text-sm text-slate-400">
              {tr(
                'Il a peut-être expiré ou a été mal copié. Écrivez-nous, nous vous renvoyons votre document tout de suite.',
              )}
            </p>
            <a
              href={`https://wa.me/${WHATSAPP_DSL}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-ink-950 hover:bg-emerald-400"
            >
              <MessageCircle size={17} />
              {tr('Nous écrire sur WhatsApp')}
            </a>
          </motion.div>
        )}

        {doc && <DocumentCard doc={doc} token={token} />}
      </main>

      <p className="relative mt-8 flex items-center gap-1.5 text-center text-xs text-slate-400">
        <ShieldCheck size={13} className="shrink-0" />
        {tr("Lien personnel et sécurisé : ne le partagez qu'avec des personnes de confiance.")}
      </p>
    </div>
  );
}

function DocumentCard({ doc, token }: { doc: DocumentSummary; token: string }) {
  // Corridors Europe, États-Unis et Canada : WhatsApp du corridor ; sinon celui de la Guinée
  const whatsapp = doc.whatsapp?.replace(/\D/g, '') || WHATSAPP_DSL;
  const centimes = avecCentimes(doc.devise) ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : undefined;
  const isFacture = doc.type === 'facture';
  const isDevis = doc.type === 'devis' || doc.type === 'proforma';
  const Icon = doc.type === 'recu' ? Receipt : FileText;
  const titre =
    doc.type === 'facture'
      ? tr('Votre facture')
      : doc.type === 'recu'
        ? tr('Votre reçu de paiement')
        : doc.type === 'devis'
          ? tr('Votre devis')
          : tr('Votre facture proforma');
  const validite = doc.validUntil
    ? new Date(doc.validUntil).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' })
    : null;
  const prenom = doc.clientNom.split(' ')[0];
  const date = new Date(doc.date).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' });
  const solde = doc.reste <= 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 24, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.7, ease: EASE_OUT }}
      className="overflow-hidden rounded-3xl border border-white/10 bg-white/[0.03] shadow-2xl"
    >
      <div className="p-7">
        <p className="text-sm text-slate-400">{trx('Bonjour {0},', prenom)}</p>
        <div className="mt-3 flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-ember-400/15 text-ember-400">
            <Icon size={21} />
          </span>
          <div>
            <h1 className="font-label text-[11px] uppercase tracking-[0.2em] text-ember-400">{titre}</h1>
            <p className="text-lg font-semibold">{doc.numero}</p>
          </div>
        </div>

        <div className="mt-6 rounded-2xl bg-white/[0.04] p-5">
          <p className="text-xs text-slate-400">
            {isFacture ? tr('Montant de la facture') : isDevis ? tr('Montant total') : tr('Montant reçu')}
          </p>
          <p className="mt-1 text-3xl font-bold tabular-nums">
            {formatNumber(doc.montant, centimes)}{' '}
            <span className="text-lg font-semibold text-slate-300">{doc.devise}</span>
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 text-sm">
            <span className="text-slate-400">
              {isFacture || doc.type === 'proforma'
                ? tr('Émise le {0}', date)
                : isDevis
                  ? tr('Émis le {0}', date)
                  : tr('Payé le {0}', date)}
            </span>
            {doc.nombreColis ? (
              <span
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                  solde ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'
                }`}
              >
                {solde ? tr('Réglé') : tr('Reste {0}', montantDocument(doc.reste, doc.devise))}
              </span>
            ) : isDevis ? (
              <span
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                  doc.expire ? 'bg-red-500/15 text-red-300' : 'bg-sky-500/15 text-sky-300'
                }`}
              >
                {doc.expire ? tr('Expiré') : tr("Valable jusqu'au {0}", validite)}
              </span>
            ) : (
              <span
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                  doc.acompte
                    ? 'bg-amber-500/15 text-amber-300'
                    : solde
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-red-500/15 text-red-300'
                }`}
              >
                {doc.acompte
                  ? tr('Acompte')
                  : solde
                    ? tr('Facture soldée')
                    : tr('Reste {0}', montantDocument(doc.reste, doc.devise))}
              </span>
            )}
          </div>
          {doc.nombreColis && (
            <p className="mt-2 text-xs text-slate-400">
              {trx(
                'Pour {0} et pas encore{1}. Ce montant se met à jour à chaque nouveau colis.',
                doc.nombreColis > 1 ? tr('vos {0} colis reçus', doc.nombreColis) : tr('votre colis reçu'),
                doc.nombreColis > 1 ? ' ' + tr('facturés') : ' ' + tr('facturé'),
              )}
            </p>
          )}
          {doc.type === 'recu' && (
            <p className="mt-2 text-xs text-slate-400">
              {doc.acompte
                ? tr("Acompte sur le {0}, déduit de la facture à l'arrivée du lot", doc.factureNumero)
                : tr('Facture {0}', doc.factureNumero)}
            </p>
          )}
        </div>

        <a
          href={publicPdfUrl(token, true)}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-ember-400 px-5 py-4 text-base font-semibold text-ink-950 shadow-[0_10px_40px_-10px_rgba(245,158,11,0.7)] transition-colors hover:bg-ember-300"
        >
          <Download size={19} />
          {tr('Télécharger le PDF')}
        </a>
        <a
          href={publicPdfUrl(token, false)}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 px-5 py-3 text-sm font-medium text-slate-200 transition-colors hover:bg-white/5"
        >
          <ExternalLink size={16} />
          {tr('Ouvrir sans télécharger')}
        </a>
      </div>
      <a
        href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(tr("Bonjour DSL, j'ai une question sur le document {0}.", doc.numero))}`}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center justify-center gap-2 border-t border-white/10 bg-white/[0.02] px-5 py-4 text-sm text-slate-300 transition-colors hover:text-white"
      >
        <MessageCircle size={16} className="text-emerald-400" />
        {tr('Une question ? Écrivez-nous sur WhatsApp')}
      </a>
    </motion.div>
  );
}
