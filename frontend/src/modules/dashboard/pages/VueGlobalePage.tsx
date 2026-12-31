import { LOCALE, tr, trx } from '@/lib/i18n';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, ArrowUpRight, Banknote, HandCoins, Receipt, Scale, Wallet } from 'lucide-react';
import { AppShell } from '@/layout/AppShell';
import { Card, PageHeader, StatCard } from '@/ui';
import { useTheme } from '@/context/ThemeContext';
import { extractErrorMessage } from '@/lib/apiClient';
import { formatNumber } from '@/lib/format';
import { FlagIcon } from '@/modules/landing/network/FlagIcon';
import {
  CodeCorridor,
  CorridorGlobal,
  DeviseAffichage,
  Etats,
  getVueGlobale,
  Periode,
  Voie,
  VueGlobale,
} from '../vueGlobale.api';

// Dashboard global (Admin, espace « Vue globale ») : chiffre d'affaires, encaissements, dépenses,
// résultat et activité des quatre corridors, sur la période choisie, dans la devise choisie.
// Chaque corridor reste aussi lisible dans sa propre devise.

const PERIODES: { code: Periode; label: string }[] = [
  { code: 'mois', label: tr('Ce mois') },
  { code: 'trimestre', label: tr('Ce trimestre') },
  { code: 'annee', label: tr('Cette année') },
];
const DEVISES: DeviseAffichage[] = ['GNF', 'EUR', 'USD'];
const ORDRE: CodeCorridor[] = ['GN', 'EU', 'US', 'CA'];

// Couleur fixe par corridor (palette catégorielle vérifiée, ordre constant ; jamais « par rang »)
const COULEURS: Record<CodeCorridor, { clair: string; sombre: string }> = {
  GN: { clair: '#2a78d6', sombre: '#3987e5' },
  EU: { clair: '#eb6834', sombre: '#d95926' },
  US: { clair: '#1baf7a', sombre: '#199e70' },
  CA: { clair: '#eda100', sombre: '#c98500' },
};
const NOMS: Record<CodeCorridor, string> = {
  GN: tr('Guinée'),
  EU: tr('Europe'),
  US: tr('États-Unis'),
  CA: tr('Canada'),
};

// Page de chaque corridor ouverte depuis le tableau
const PAGE_CORRIDOR: Record<CodeCorridor, string> = {
  GN: '/dashboard/financier',
  EU: '/corridors/eu/bilan',
  US: '/corridors/us/bilan',
  CA: '/corridors/ca/bilan',
};

// Espace fine des montants fr-FR remplacée par une espace insécable (rendu identique partout)
const ESPACE_FINE = new RegExp(String.fromCharCode(0x202f), 'g');
const ESPACE_INSECABLE = String.fromCharCode(0xa0);

function formatMontant(valeur: number, devise: string, compact = false) {
  return new Intl.NumberFormat(LOCALE, {
    style: 'currency',
    currency: devise,
    notation: compact ? 'compact' : 'standard',
    maximumFractionDigits: compact ? 1 : devise === 'GNF' ? 0 : 2,
    minimumFractionDigits: 0,
  })
    .format(valeur)
    .replace(ESPACE_FINE, ESPACE_INSECABLE);
}

const formatMarge = (m: number | null) => (m === null ? '—' : `${formatNumber(Math.round(m * 1000) / 10)} %`);

const libelleMois = (cle: string) => {
  const [a, m] = cle.split('-').map(Number);
  return new Date(a, m - 1, 1).toLocaleDateString(LOCALE, { month: 'short', year: '2-digit' });
};

export default function VueGlobalePage() {
  const [periode, setPeriode] = useState<Periode>('mois');
  const [devise, setDevise] = useState<DeviseAffichage>('GNF');
  const [vue, setVue] = useState<VueGlobale | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [chargement, setChargement] = useState(true);

  const charger = useCallback(async () => {
    setChargement(true);
    setErreur(null);
    try {
      setVue(await getVueGlobale(periode, devise));
    } catch (err) {
      setErreur(extractErrorMessage(err));
    } finally {
      setChargement(false);
    }
  }, [periode, devise]);

  useEffect(() => {
    charger();
  }, [charger]);

  const total = vue?.total;
  const fmt = (v: number) => formatMontant(v, devise);

  return (
    <AppShell>
      <PageHeader
        title={tr('Dashboard global')}
        description={tr('États financiers des quatre corridors : chacun dans sa devise, et convertis pour les totaux.')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Segments label={tr('Période')} valeur={periode} options={PERIODES} onChange={setPeriode} />
            <Segments
              label={tr('Devise des totaux')}
              valeur={devise}
              options={DEVISES.map((d) => ({ code: d, label: d }))}
              onChange={setDevise}
            />
          </div>
        }
      />

      {erreur && (
        <Card className="mb-6 border-red-200 p-4 text-sm text-red-700 dark:border-red-500/30 dark:text-red-300">
          {erreur}
        </Card>
      )}

      {vue && vue.tauxManquants.length > 0 && (
        <div
          role="status"
          className="mb-6 flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
        >
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <p>
            {tr('Taux de change manquant :')} <strong>{vue.tauxManquants.map((d) => `${d} → GNF`).join(', ')}</strong>
            {trx(
              '. Les corridors concernés restent affichés dans leur devise mais ne sont pas comptés dans les totaux en {0}.',
              devise,
            )}{' '}
            <Link to="/parametres/taux-change" className="font-semibold underline underline-offset-2">
              {tr('Saisir les taux')}
            </Link>
          </p>
        </div>
      )}

      {/* Totaux de la période, dans la devise choisie */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          label={tr("Chiffre d'affaires (HT)")}
          value={total?.facture ?? 0}
          formatter={fmt}
          icon={<Receipt size={18} />}
          tone="sky"
          loading={chargement && !vue}
        />
        <StatCard
          label={tr('Encaissé')}
          value={total?.encaisse ?? 0}
          formatter={fmt}
          icon={<HandCoins size={18} />}
          tone="green"
          loading={chargement && !vue}
        />
        <StatCard
          label={tr('Reste à encaisser')}
          value={total?.reste ?? 0}
          formatter={fmt}
          icon={<Wallet size={18} />}
          tone="cargo"
          loading={chargement && !vue}
        />
        <StatCard
          label={tr('Dépenses')}
          value={total?.depenses ?? 0}
          formatter={fmt}
          icon={<Banknote size={18} />}
          tone="neutral"
          loading={chargement && !vue}
        />
        <StatCard
          label={tr('Résultat · marge {0}', formatMarge(total?.marge ?? null))}
          value={total?.resultat ?? 0}
          formatter={fmt}
          icon={<Scale size={18} />}
          tone={(total?.resultat ?? 0) < 0 ? 'red' : 'green'}
          loading={chargement && !vue}
        />
      </div>
      {vue && !vue.total.complet && (
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          {tr('Totaux sans')}{' '}
          {vue.corridors
            .filter((c) => !c.converti)
            .map((c) => c.nom)
            .join(', ')}{' '}
          {tr('(taux de change manquant).')}
        </p>
      )}

      {vue && (
        <>
          <TableauEtats vue={vue} />
          <TableauVoies vue={vue} />
          <Evolution vue={vue} />
          <TableauActivite vue={vue} />
          <p className="mt-6 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {tr(
              'Chiffre d’affaires : factures émises sur la période, hors taxe. Encaissé : paiements reçus, taxe comprise. Dépenses : dépenses des lots, dépenses maritimes et sorties de caisse. Résultat : encaissé hors taxe moins les dépenses. Reste à encaisser : soldes impayés à ce jour. Aérien et maritime : mêmes calculs par voie, sans les sorties de caisse (frais généraux). Conversion aux derniers taux saisis dans « Taux de change ».',
            )}
          </p>
        </>
      )}
    </AppShell>
  );
}

// ─── Choix de période, de devise et de mesure ──────────────────────────────

function Segments<T extends string>({
  label,
  valeur,
  options,
  onChange,
}: {
  label: string;
  valeur: T;
  options: { code: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-night-700 dark:bg-night-800"
    >
      {options.map((o) => (
        <button
          key={o.code}
          type="button"
          role="radio"
          aria-checked={valeur === o.code}
          onClick={() => onChange(o.code)}
          className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
            valeur === o.code
              ? 'bg-night-900 text-white dark:bg-slate-100 dark:text-night-900'
              : 'text-slate-600 hover:text-night-900 dark:text-slate-300 dark:hover:text-white'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ─── États financiers par corridor ─────────────────────────────────────────

const COLONNES: { cle: keyof Etats; label: string }[] = [
  { cle: 'facture', label: tr('CA (HT)') },
  { cle: 'encaisse', label: tr('Encaissé') },
  { cle: 'reste', label: tr('Reste à encaisser') },
  { cle: 'depenses', label: tr('Dépenses') },
  { cle: 'resultat', label: tr('Résultat') },
];

// Montant d'un corridor dans SA devise (Guinée en GNF, Europe en EUR, États-Unis en USD, Canada en
// CAD) ; en dessous, son équivalent dans la devise des totaux, pour comparer les corridors
function Cellule({ c, cle, devise }: { c: CorridorGlobal; cle: keyof Etats; devise: string }) {
  const local = c.etats[cle] as number;
  const converti = c.converti ? (c.converti[cle] as number) : undefined;
  const memeDevise = c.devise === devise;
  return (
    <td className="px-4 py-3 text-right tabular-nums">
      <span
        className={`block font-medium ${local < 0 ? 'text-red-600 dark:text-red-400' : 'text-night-900 dark:text-slate-100'}`}
      >
        {formatMontant(local, c.devise)}
      </span>
      {!memeDevise && (
        <span className="block text-xs text-slate-500 dark:text-slate-400">
          {converti !== undefined ? `≈ ${formatMontant(converti, devise)}` : tr('taux manquant')}
        </span>
      )}
    </td>
  );
}

function TableauEtats({ vue }: { vue: VueGlobale }) {
  return (
    <Card className="mt-6 overflow-hidden">
      <div className="border-b border-slate-100 px-5 py-4 dark:border-night-700">
        <h2 className="font-semibold text-night-900 dark:text-white">{tr('États financiers par corridor')}</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {trx('Chaque corridor dans sa devise ; en dessous, l’équivalent en {0}, la devise du total.', vue.devise)}
        </p>
      </div>
      <div className="relative overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
              <th className="px-5 py-3 font-medium">{tr('Corridor')}</th>
              {COLONNES.map((col) => (
                <th key={col.cle} className="px-4 py-3 text-right font-medium">
                  {col.label}
                </th>
              ))}
              <th className="px-4 py-3 text-right font-medium">{tr('Marge')}</th>
              <th className="px-4 py-3">
                <span className="sr-only">{tr('Ouvrir')}</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-night-700">
            {vue.corridors.map((c) => (
              <tr key={c.code} className="hover:bg-slate-50 dark:hover:bg-night-800/60">
                <td className="px-5 py-3">
                  <span className="flex items-center gap-2.5">
                    <FlagIcon code={c.code} className="h-3.5 w-5 rounded-[2px]" />
                    <span>
                      <span className="block font-medium text-night-900 dark:text-slate-100">{c.nom}</span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">{c.devise}</span>
                    </span>
                  </span>
                </td>
                {COLONNES.map((col) => (
                  <Cellule key={col.cle} c={c} cle={col.cle} devise={vue.devise} />
                ))}
                <td className="px-4 py-3 text-right tabular-nums text-night-900 dark:text-slate-100">
                  {formatMarge(c.etats.marge)}
                </td>
                <td className="px-4 py-3 text-right">
                  <Link
                    to={PAGE_CORRIDOR[c.code]}
                    className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 hover:underline dark:text-sky-400"
                  >
                    {tr('Ouvrir')} <ArrowUpRight size={13} />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold dark:border-night-600 dark:bg-night-800/60">
              <td className="px-5 py-3 text-night-900 dark:text-white">
                {trx('Total {0}', vue.devise)}
                {!vue.total.complet && (
                  <span className="block text-xs font-normal text-slate-500">{tr('incomplet')}</span>
                )}
              </td>
              {COLONNES.map((col) => (
                <td
                  key={col.cle}
                  className={`px-4 py-3 text-right tabular-nums ${
                    (vue.total[col.cle] as number) < 0
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-night-900 dark:text-white'
                  }`}
                >
                  {formatMontant(vue.total[col.cle] as number, vue.devise)}
                </td>
              ))}
              <td className="px-4 py-3 text-right tabular-nums text-night-900 dark:text-white">
                {formatMarge(vue.total.marge)}
              </td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </Card>
  );
}

// ─── Aérien et maritime ────────────────────────────────────────────────────

const VOIES: { voie: Voie; label: string }[] = [
  { voie: 'AERIEN', label: tr('Aérien') },
  { voie: 'MARITIME', label: tr('Maritime') },
];
const COLONNES_VOIE: { cle: 'facture' | 'depenses' | 'resultat'; label: string }[] = [
  { cle: 'facture', label: tr('CA (HT)') },
  { cle: 'depenses', label: tr('Dépenses') },
  { cle: 'resultat', label: tr('Résultat') },
];

// Chaque corridor séparé entre sa voie aérienne et sa voie maritime, dans sa devise (équivalent en
// dessous) ; le total par voie dans la devise d'affichage
function TableauVoies({ vue }: { vue: VueGlobale }) {
  return (
    <Card className="mt-6 overflow-hidden">
      <div className="border-b border-slate-100 px-5 py-4 dark:border-night-700">
        <h2 className="font-semibold text-night-900 dark:text-white">{tr('Aérien et maritime')}</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {tr(
            'Les mêmes états séparés par voie, sans les sorties de caisse. Guinée maritime : documents en USD, convertis en GNF.',
          )}
        </p>
      </div>
      <div className="relative overflow-x-auto">
        <table className="w-full min-w-[880px] text-sm">
          <thead>
            <tr className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
              <th rowSpan={2} className="px-5 py-3 text-left font-medium">
                {tr('Corridor')}
              </th>
              {VOIES.map((v) => (
                <th
                  key={v.voie}
                  colSpan={COLONNES_VOIE.length}
                  className="border-l border-slate-100 px-4 pt-3 text-center font-semibold text-night-800 dark:border-night-700 dark:text-slate-200"
                >
                  {v.label}
                </th>
              ))}
            </tr>
            <tr className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {VOIES.flatMap((v) =>
                COLONNES_VOIE.map((col, i) => (
                  <th
                    key={`${v.voie}-${col.cle}`}
                    className={`px-4 pb-3 pt-1 text-right font-medium ${i === 0 ? 'border-l border-slate-100 dark:border-night-700' : ''}`}
                  >
                    {col.label}
                  </th>
                )),
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-night-700">
            {vue.corridors.map((c) => (
              <tr key={c.code}>
                <td className="px-5 py-3">
                  <span className="flex items-center gap-2.5">
                    <FlagIcon code={c.code} className="h-3.5 w-5 rounded-[2px]" />
                    <span className="font-medium text-night-900 dark:text-slate-100">{c.nom}</span>
                  </span>
                </td>
                {VOIES.flatMap((v) => {
                  const ligne = c.voies.find((x) => x.voie === v.voie);
                  return COLONNES_VOIE.map((col, i) => {
                    const local = ligne?.etats[col.cle] ?? 0;
                    const converti = ligne?.converti?.[col.cle];
                    return (
                      <td
                        key={`${v.voie}-${col.cle}`}
                        className={`px-4 py-3 text-right tabular-nums ${i === 0 ? 'border-l border-slate-100 dark:border-night-700' : ''}`}
                      >
                        <span
                          className={`block font-medium ${local < 0 ? 'text-red-600 dark:text-red-400' : 'text-night-900 dark:text-slate-100'}`}
                        >
                          {formatMontant(local, c.devise)}
                        </span>
                        {c.devise !== vue.devise && (
                          <span className="block text-xs text-slate-500 dark:text-slate-400">
                            {converti !== undefined ? `≈ ${formatMontant(converti, vue.devise)}` : tr('taux manquant')}
                          </span>
                        )}
                      </td>
                    );
                  });
                })}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold dark:border-night-600 dark:bg-night-800/60">
              <td className="px-5 py-3 text-night-900 dark:text-white">{trx('Total {0}', vue.devise)}</td>
              {VOIES.flatMap((v) => {
                const t = vue.totalParVoie.find((x) => x.voie === v.voie);
                return COLONNES_VOIE.map((col, i) => {
                  const valeur = t?.[col.cle] ?? 0;
                  return (
                    <td
                      key={`${v.voie}-${col.cle}`}
                      className={`px-4 py-3 text-right tabular-nums ${i === 0 ? 'border-l border-slate-200 dark:border-night-600' : ''} ${
                        valeur < 0 ? 'text-red-600 dark:text-red-400' : 'text-night-900 dark:text-white'
                      }`}
                    >
                      {formatMontant(valeur, vue.devise)}
                    </td>
                  );
                });
              })}
            </tr>
          </tfoot>
        </table>
      </div>
    </Card>
  );
}

// ─── Évolution sur douze mois ──────────────────────────────────────────────

function Evolution({ vue }: { vue: VueGlobale }) {
  const { theme } = useTheme();
  const sombre = theme === 'dark';
  const [mesure, setMesure] = useState<'facture' | 'resultat'>('facture');
  const [tableau, setTableau] = useState(false);
  const donnees: Record<string, string | number | null>[] = vue.evolution.map((p) => ({
    mois: libelleMois(p.mois),
    ...Object.fromEntries(ORDRE.map((c) => [c, p[c] ? p[c]![mesure] : null])),
  }));
  // Corridors sans aucune valeur convertible (taux manquant) : retirés du graphique
  const absents = ORDRE.filter((c) => vue.evolution.every((p) => p[c] === null));
  const encre = sombre ? '#94a3b8' : '#64748b';

  return (
    <Card className="mt-6 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-night-900 dark:text-white">{tr('Évolution sur douze mois')}</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">{trx('Par corridor, en {0}.', vue.devise)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Segments
            label={tr('Mesure')}
            valeur={mesure}
            options={[
              { code: 'facture', label: tr("Chiffre d'affaires") },
              { code: 'resultat', label: tr('Résultat') },
            ]}
            onChange={setMesure}
          />
          <button
            type="button"
            onClick={() => setTableau((t) => !t)}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 hover:text-night-900 dark:border-night-700 dark:text-slate-300 dark:hover:text-white"
          >
            {tableau ? tr('Voir le graphique') : tr('Voir le tableau')}
          </button>
        </div>
      </div>

      {tableau ? (
        <div className="relative mt-4 overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
                <th className="py-2 pr-4 font-medium">{tr('Mois')}</th>
                {ORDRE.map((c) => (
                  <th key={c} className="px-3 py-2 text-right font-medium">
                    {NOMS[c]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-night-700">
              {donnees.map((d) => (
                <tr key={String(d.mois)}>
                  <td className="py-2 pr-4 text-night-900 dark:text-slate-100">{d.mois}</td>
                  {ORDRE.map((c) => {
                    const v = d[c] as number | null;
                    return (
                      <td key={c} className="px-3 py-2 text-right tabular-nums text-night-900 dark:text-slate-100">
                        {v === null ? '—' : formatMontant(v, vue.devise)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mt-4 h-72">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={donnees} margin={{ top: 8, right: 12, bottom: 0, left: 4 }}>
              <CartesianGrid vertical={false} stroke={sombre ? '#1e293b' : '#e2e8f0'} />
              <XAxis dataKey="mois" tick={{ fontSize: 12, fill: encre }} axisLine={false} tickLine={false} />
              <YAxis
                tick={{ fontSize: 11, fill: encre }}
                axisLine={false}
                tickLine={false}
                width={76}
                tickFormatter={(v: number) => formatMontant(v, vue.devise, true)}
              />
              {mesure === 'resultat' && <ReferenceLine y={0} stroke={encre} strokeDasharray="3 3" />}
              <Tooltip
                formatter={(v, nom) => [formatMontant(Number(v), vue.devise), NOMS[nom as CodeCorridor] ?? String(nom)]}
                contentStyle={{
                  borderRadius: 10,
                  border: `1px solid ${sombre ? '#334155' : '#e2e8f0'}`,
                  background: sombre ? '#0f172a' : '#ffffff',
                  color: sombre ? '#f1f5f9' : '#0f172a',
                  fontSize: 13,
                }}
                cursor={{ stroke: encre, strokeDasharray: '3 3' }}
                itemSorter={(item) => ORDRE.indexOf(item.dataKey as CodeCorridor)}
              />
              <Legend
                formatter={(nom: string) => (
                  <span style={{ color: sombre ? '#cbd5e1' : '#334155' }}>{NOMS[nom as CodeCorridor] ?? nom}</span>
                )}
                iconType="plainline"
                itemSorter={(item) => ORDRE.indexOf(item.dataKey as CodeCorridor)}
              />
              {ORDRE.filter((c) => !absents.includes(c)).map((c) => (
                <Line
                  key={c}
                  type="linear"
                  dataKey={c}
                  name={c}
                  stroke={sombre ? COULEURS[c].sombre : COULEURS[c].clair}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 5, strokeWidth: 2, stroke: sombre ? '#0f172a' : '#ffffff' }}
                  connectNulls={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
      {absents.length > 0 && (
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          {tr('Non affiché (taux de change manquant) :')} {absents.map((c) => NOMS[c]).join(', ')}.
        </p>
      )}
    </Card>
  );
}

// ─── Activité par corridor ─────────────────────────────────────────────────

function TableauActivite({ vue }: { vue: VueGlobale }) {
  const lignes = [
    ...vue.corridors.map((c) => ({ code: c.code as CodeCorridor | null, nom: c.nom, a: c.activite })),
    { code: null, nom: tr('Total'), a: vue.activiteTotale },
  ];
  return (
    <Card className="mt-6 overflow-hidden">
      <div className="border-b border-slate-100 px-5 py-4 dark:border-night-700">
        <h2 className="font-semibold text-night-900 dark:text-white">{tr('Activité')}</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {tr('Colis reçus et poids sur la période ; colis en route et lots en cours à ce jour.')}
        </p>
      </div>
      <div className="relative overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
              <th className="px-5 py-3 font-medium">{tr('Corridor')}</th>
              <th className="px-4 py-3 text-right font-medium">{tr('Colis reçus')}</th>
              <th className="px-4 py-3 text-right font-medium">{tr('Poids')}</th>
              <th className="px-4 py-3 text-right font-medium">{tr('Colis en route')}</th>
              <th className="px-4 py-3 text-right font-medium">{tr('Lots en cours')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-night-700">
            {lignes.map((l) => (
              <tr key={l.nom} className={l.code ? '' : 'bg-slate-50 font-semibold dark:bg-night-800/60'}>
                <td className="px-5 py-3 text-night-900 dark:text-slate-100">
                  <span className="flex items-center gap-2.5">
                    {l.code && <FlagIcon code={l.code} className="h-3.5 w-5 rounded-[2px]" />}
                    {l.nom}
                  </span>
                </td>
                <td className="px-4 py-3 text-right tabular-nums text-night-900 dark:text-slate-100">
                  {formatNumber(l.a.colisRecus)}
                </td>
                <td className="px-4 py-3 text-right tabular-nums text-night-900 dark:text-slate-100">
                  {formatNumber(l.a.poidsKg)} kg
                </td>
                <td className="px-4 py-3 text-right tabular-nums text-night-900 dark:text-slate-100">
                  {formatNumber(l.a.colisEnRoute)}
                </td>
                <td className="px-4 py-3 text-right tabular-nums text-night-900 dark:text-slate-100">
                  {formatNumber(l.a.lotsEnCours)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
