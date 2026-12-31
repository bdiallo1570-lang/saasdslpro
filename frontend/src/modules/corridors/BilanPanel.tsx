import { LOCALE, tr, trx } from '@/lib/i18n';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, FileSignature, FileText, Landmark, Percent, Receipt, Wallet } from 'lucide-react';
import { Badge, Card, notify } from '@/ui';
import { extractErrorMessage } from '@/lib/apiClient';
import {
  Bilan,
  CodeFinance,
  FACTURE_STATUT_LABELS,
  FactureStatut,
  getBilan,
  METHODE_LABELS,
  Methode,
  montant,
  Transport,
} from './corridors.api';
import { bornes, Periode, PERIODES } from './periodes';

// Bilan financier d'un corridor : page d'accueil de son espace. Pour la période choisie :
// facturé, encaissé, taxes, devis ; à date : ce qui reste à encaisser. Plus l'évolution sur 6
// mois (facturé et encaissé), les moyens de paiement, les plus gros encours et la dernière
// activité. Montants dans la devise du corridor uniquement, jamais convertis.

const TON: Record<FactureStatut, 'red' | 'amber' | 'green' | 'slate'> = {
  IMPAYEE: 'red',
  PARTIELLE: 'amber',
  PAYEE: 'green',
  ANNULEE: 'slate',
};

const nomMois = (cle: string) => {
  const [a, m] = cle.split('-').map(Number);
  return new Date(a, m - 1, 1).toLocaleDateString(LOCALE, { month: 'short' });
};
const dateCourte = (d: string) => new Date(d).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });

// Couleurs des deux séries, validées (contraste et daltonisme) en clair et en sombre
const SERIES = [
  { cle: 'facture' as const, label: tr('Facturé'), classe: 'bg-[#0284c7] dark:bg-[#2a9fd6]' },
  { cle: 'encaisse' as const, label: tr('Encaissé'), classe: 'bg-[#d97706] dark:bg-[#d97706]' },
];

// `transport` : bilan de la section Aérien ou Maritime ; ses liens restent dans la même section
export function BilanPanel({ corridor, transport }: { corridor: CodeFinance; transport: Transport }) {
  const [periode, setPeriode] = useState<Periode>('mois');
  const [bilan, setBilan] = useState<Bilan | null>(null);
  const [survol, setSurvol] = useState<number | null>(null);
  const base = `/corridors/${corridor.toLowerCase()}${transport === 'MARITIME' ? '/maritime' : ''}`;

  useEffect(() => {
    let actif = true;
    setBilan(null);
    getBilan(corridor, { ...bornes(periode), transport })
      .then((b) => actif && setBilan(b))
      .catch((err) => notify.error(extractErrorMessage(err)));
    return () => {
      actif = false;
    };
  }, [corridor, periode, transport]);

  const d = bilan?.devise ?? '';
  const m = (v: number) => montant(v, d);

  return (
    <div className="space-y-6">
      <div role="radiogroup" aria-label={tr('Période')} className="flex flex-wrap gap-1.5">
        {PERIODES.map((p) => (
          <button
            key={p.key}
            type="button"
            role="radio"
            aria-checked={periode === p.key}
            onClick={() => setPeriode(p.key)}
            className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
              periode === p.key
                ? 'bg-cargo-500 text-ink-950'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-night-700 dark:text-slate-300 dark:hover:bg-night-600'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {!bilan ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-slate-100 dark:bg-night-800" />
          ))}
        </div>
      ) : (
        <>
          {/* Chiffres clés */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Tuile
              icone={<FileText size={16} />}
              titre={tr('Facturé')}
              valeur={m(bilan.facture.totalTtc)}
              detail={tr(
                '{0} facture{1}{2}',
                bilan.facture.nombre,
                bilan.facture.nombre > 1 ? 's' : '',
                bilan.facture.annulees
                  ? ' ' + tr('· {0} annulée{1}', bilan.facture.annulees, bilan.facture.annulees > 1 ? 's' : '')
                  : '',
              )}
            />
            <Tuile
              icone={<Wallet size={16} />}
              titre={tr('Encaissé')}
              valeur={m(bilan.encaisse.total)}
              detail={tr('{0} reçu{1}', bilan.encaisse.nombre, bilan.encaisse.nombre > 1 ? 's' : '')}
            />
            <Tuile
              icone={<Landmark size={16} />}
              titre={tr('Reste à encaisser')}
              valeur={m(bilan.aEncaisser.total)}
              detail={tr(
                'à ce jour · {0} client{1}',
                bilan.aEncaisser.clients,
                bilan.aEncaisser.clients > 1 ? 's' : '',
              )}
              alerte={bilan.aEncaisser.total > 0}
            />
            <Tuile
              icone={<Percent size={16} />}
              titre={tr('{0} collectée', tr(bilan.libelleTaxe))}
              valeur={m(bilan.facture.taxes)}
              detail={tr('Total hors taxes {0}', m(bilan.facture.totalHt))}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* Évolution sur 6 mois */}
            <Card className="p-5 lg:col-span-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-semibold text-night-900 dark:text-white">
                  {tr('Facturé et encaissé, 6 derniers mois')}
                </h2>
                <ul className="flex gap-4 text-xs text-slate-600 dark:text-slate-300">
                  {SERIES.map((s) => (
                    <li key={s.cle} className="flex items-center gap-1.5">
                      <span className={`h-2.5 w-2.5 rounded-sm ${s.classe}`} aria-hidden="true" />
                      {s.label}
                    </li>
                  ))}
                </ul>
              </div>
              <Evolution mois={bilan.mois} devise={d} survol={survol} setSurvol={setSurvol} />
            </Card>

            {/* Devis et moyens de paiement */}
            <Card className="space-y-5 p-5">
              <div>
                <h2 className="flex items-center gap-2 font-semibold text-night-900 dark:text-white">
                  <FileSignature size={16} className="text-slate-500" /> {tr('Devis')}
                </h2>
                <p className="mt-2 text-2xl font-bold tabular-nums text-night-900 dark:text-white">
                  {m(bilan.devis.montantEnAttente)}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {trx(
                    '{0} devis en attente de réponse · {1} émis sur la période',
                    bilan.devis.enAttente,
                    bilan.devis.nombre,
                  )}
                </p>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                  {tr('Transformés en facture :')}{' '}
                  <span className="font-semibold text-night-900 dark:text-white">
                    {bilan.devis.tauxTransformation === null ? '—' : `${bilan.devis.tauxTransformation} %`}
                  </span>
                </p>
              </div>
              <div>
                <h2 className="font-semibold text-night-900 dark:text-white">{tr('Encaissé par moyen de paiement')}</h2>
                {Object.keys(bilan.encaisse.parMethode).length === 0 ? (
                  <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                    {tr('Aucun encaissement sur la période.')}
                  </p>
                ) : (
                  <ul className="mt-2 space-y-1.5">
                    {(Object.entries(bilan.encaisse.parMethode) as [Methode, number][])
                      .sort((a, b) => b[1] - a[1])
                      .map(([k, v]) => (
                        <li key={k} className="flex items-center justify-between text-sm">
                          <span className="text-slate-600 dark:text-slate-300">{METHODE_LABELS[k]}</span>
                          <span className="font-semibold tabular-nums text-night-900 dark:text-white">{m(v)}</span>
                        </li>
                      ))}
                  </ul>
                )}
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Liste
              titre={tr('Plus gros encours')}
              lien={`${base}/encours`}
              vide={tr('Aucun impayé : tout est encaissé.')}
            >
              {bilan.aEncaisser.top.map((c) => (
                <li key={c.client.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="min-w-0 truncate text-slate-700 dark:text-slate-200">
                    {c.client.nom} <span className="text-xs text-slate-500">· {c.client.code}</span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums text-night-900 dark:text-white">
                    {m(c.reste)}
                  </span>
                </li>
              ))}
            </Liste>
            <Liste
              titre={tr('Dernières factures')}
              lien={`${base}/factures`}
              vide={tr('Aucune facture pour le moment.')}
            >
              {bilan.dernieresFactures.map((f) => (
                <li key={f.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-night-900 dark:text-slate-100">{f.numero}</span>
                    <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                      {f.client} · {dateCourte(f.createdAt)}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-semibold tabular-nums text-night-900 dark:text-white">
                      {m(f.totalTtc)}
                    </span>
                    <Badge tone={TON[f.status]}>{FACTURE_STATUT_LABELS[f.status]}</Badge>
                  </span>
                </li>
              ))}
            </Liste>
            <Liste titre={tr('Derniers reçus')} lien={`${base}/recus`} vide={tr('Aucun reçu pour le moment.')}>
              {bilan.derniersRecus.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5 truncate font-medium text-night-900 dark:text-slate-100">
                      <Receipt size={13} className="shrink-0 text-slate-400" /> {r.numero}
                    </span>
                    <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                      {r.client} · {METHODE_LABELS[r.methode]} · {dateCourte(r.datePaiement)}
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums text-night-900 dark:text-white">
                    {m(r.montant)}
                  </span>
                </li>
              ))}
            </Liste>
          </div>
        </>
      )}
    </div>
  );
}

export function Tuile({
  icone,
  titre,
  valeur,
  detail,
  alerte = false,
}: {
  icone: React.ReactNode;
  titre: string;
  valeur: string;
  detail: string;
  alerte?: boolean;
}) {
  return (
    <Card className="p-4">
      <p className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
        <span className="text-slate-400">{icone}</span>
        {titre}
      </p>
      <p
        className={`mt-2 text-2xl font-bold tabular-nums ${
          alerte ? 'text-red-600 dark:text-red-400' : 'text-night-900 dark:text-white'
        }`}
      >
        {valeur}
      </p>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{detail}</p>
    </Card>
  );
}

function Liste({
  titre,
  lien,
  vide,
  children,
}: {
  titre: string;
  lien: string;
  vide: string;
  children: React.ReactNode[];
}) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold text-night-900 dark:text-white">{titre}</h2>
        <Link
          to={lien}
          className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:underline dark:text-slate-300"
        >
          {tr('Tout voir')} <ArrowRight size={12} />
        </Link>
      </div>
      {children.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{vide}</p>
      ) : (
        <ul className="mt-2 divide-y divide-slate-100 dark:divide-night-700">{children}</ul>
      )}
    </Card>
  );
}

// Barres groupées (facturé, encaissé) par mois, sur un seul axe ; survol = valeurs du mois. Un
// tableau équivalent est fourni aux lecteurs d'écran.
function Evolution({
  mois,
  devise,
  survol,
  setSurvol,
}: {
  mois: Bilan['mois'];
  devise: string;
  survol: number | null;
  setSurvol: (i: number | null) => void;
}) {
  const max = Math.max(...mois.flatMap((x) => [x.facture, x.encaisse]), 0);
  const vide = max === 0;
  const actif = survol !== null ? mois[survol] : null;

  return (
    <div className="mt-4">
      <p className="h-5 text-xs text-slate-600 dark:text-slate-300" aria-live="polite">
        {actif
          ? tr(
              '{0} : facturé {1} · encaissé {2}',
              nomMois(actif.mois),
              montant(actif.facture, devise),
              montant(actif.encaisse, devise),
            )
          : vide
            ? tr('Aucune facture ni encaissement sur les 6 derniers mois.')
            : tr('Survolez un mois pour voir le détail.')}
      </p>
      <div className="relative mt-2 h-44 border-b border-slate-200 dark:border-night-600" aria-hidden="true">
        <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-slate-100 dark:border-night-700" />
        <div className="relative flex h-full items-end justify-around gap-2">
          {mois.map((x, i) => (
            <div
              key={x.mois}
              className={`flex h-full flex-1 items-end justify-center gap-[2px] rounded-t-md px-1 transition-colors ${
                survol === i ? 'bg-slate-100/70 dark:bg-night-700/50' : ''
              }`}
              onMouseEnter={() => setSurvol(i)}
              onMouseLeave={() => setSurvol(null)}
            >
              {SERIES.map((s) => {
                const v = x[s.cle];
                return (
                  <div
                    key={s.cle}
                    className={`w-full max-w-[18px] rounded-t-[4px] ${s.classe}`}
                    style={{ height: vide ? 0 : `${Math.max(v > 0 ? 2 : 0, (v / max) * 100)}%` }}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-1.5 flex justify-around text-[11px] text-slate-500 dark:text-slate-400" aria-hidden="true">
        {mois.map((x) => (
          <span key={x.mois} className="flex-1 text-center capitalize">
            {nomMois(x.mois)}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>{trx('Facturé et encaissé par mois, en {0}', devise)}</caption>
        <thead>
          <tr>
            <th>{tr('Mois')}</th>
            <th>{tr('Facturé')}</th>
            <th>{tr('Encaissé')}</th>
          </tr>
        </thead>
        <tbody>
          {mois.map((x) => (
            <tr key={x.mois}>
              <td>{nomMois(x.mois)}</td>
              <td>{montant(x.facture, devise)}</td>
              <td>{montant(x.encaisse, devise)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
