import { LOCALE, tr, trx } from '@/lib/i18n';
import { useCallback, useEffect, useState } from 'react';
import { Boxes, Coins, FileText, Plus, Save, Scale, Trash2, Wallet } from 'lucide-react';
import { Button, Card, Input, Select, notify } from '@/ui';
import { extractErrorMessage } from '@/lib/apiClient';
import { formatNumber } from '@/lib/format';
import {
  CATEGORIE_DEPENSE_LABELS,
  CategorieDepenseMaritime,
  CodeFinance,
  createDepenseMaritime,
  deleteDepenseMaritime,
  DepenseMaritime,
  getRentabiliteMaritime,
  listDepensesMaritimes,
  montant,
  RentabiliteMaritime as Rentabilite,
} from './corridors.api';
import { Tuile } from './BilanPanel';
import { bornes, Periode, PERIODES } from './periodes';

// Dépenses et rentabilité de la voie maritime d'un corridor, par période (aucun conteneur suivi) :
// facturé hors taxes, dépenses par catégorie, marge, trésorerie, coût et prix moyen au m³. Saisie des
// dépenses (agents de destination et Admin), suppression réservée à l'Admin.

const CATEGORIES = Object.keys(CATEGORIE_DEPENSE_LABELS) as CategorieDepenseMaritime[];

const aujourdhui = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const nombre = (v: string) => Number(v.replace(',', '.').replace(/\s/g, ''));
const dateCourte = (d: string) =>
  new Date(d).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' });

const SAISIE_VIDE = {
  categorie: 'FRET_MARITIME' as CategorieDepenseMaritime,
  libelle: '',
  montant: '',
  enGnf: false,
  dateDepense: aujourdhui(),
  beneficiaire: '',
  referenceRecu: '',
};

interface Props {
  corridor: CodeFinance;
  devise: string;
  peutSupprimer: boolean;
}

export function RentabiliteMaritimePanel({ corridor, devise, peutSupprimer }: Props) {
  const [periode, setPeriode] = useState<Periode>('mois');
  const [rentabilite, setRentabilite] = useState<Rentabilite | null>(null);
  const [depenses, setDepenses] = useState<DepenseMaritime[] | null>(null);
  const [saisie, setSaisie] = useState(SAISIE_VIDE);
  const [erreurs, setErreurs] = useState<Partial<Record<'libelle' | 'montant' | 'dateDepense', string>>>({});
  const [enCours, setEnCours] = useState<string | null>(null);
  const guinee = corridor === 'GN';

  const charger = useCallback(async () => {
    try {
      const params = bornes(periode);
      const [r, d] = await Promise.all([
        getRentabiliteMaritime(corridor, params),
        listDepensesMaritimes(corridor, params),
      ]);
      setRentabilite(r);
      setDepenses(d.depenses);
    } catch (err) {
      notify.error(extractErrorMessage(err));
    }
  }, [corridor, periode]);

  useEffect(() => {
    setRentabilite(null);
    setDepenses(null);
    charger();
  }, [charger]);

  async function enregistrer() {
    const e: typeof erreurs = {};
    if (saisie.libelle.trim().length < 2) e.libelle = tr('Indiquez le libellé de la dépense.');
    if (!(nombre(saisie.montant) > 0)) e.montant = tr('Montant supérieur à 0.');
    if (!saisie.dateDepense) e.dateDepense = tr('Indiquez la date.');
    setErreurs(e);
    if (Object.keys(e).length) return;
    setEnCours('saisie');
    try {
      const d = await createDepenseMaritime(corridor, {
        categorie: saisie.categorie,
        libelle: saisie.libelle.trim(),
        montant: nombre(saisie.montant),
        enGnf: guinee && saisie.enGnf ? true : undefined,
        dateDepense: `${saisie.dateDepense}T12:00:00`,
        beneficiaire: saisie.beneficiaire.trim() || undefined,
        referenceRecu: saisie.referenceRecu.trim() || undefined,
      });
      notify.success(
        d.montantSaisi !== null
          ? tr(
              'Dépense enregistrée : {0} soit {1}.',
              montant(d.montantSaisi, 'GNF').replace(',00 ', ' '),
              montant(d.montant, d.devise),
            )
          : tr('Dépense enregistrée.'),
      );
      setSaisie({ ...SAISIE_VIDE, dateDepense: saisie.dateDepense });
      await charger();
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setEnCours(null);
    }
  }

  async function supprimer(d: DepenseMaritime) {
    if (!window.confirm(tr('Supprimer la dépense « {0} » ({1}) ?', d.libelle, montant(d.montant, d.devise)))) return;
    setEnCours(d.id);
    try {
      await deleteDepenseMaritime(corridor, d.id);
      notify.success(tr('Dépense supprimée.'));
      await charger();
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setEnCours(null);
    }
  }

  const r = rentabilite;
  const m = (v: number) => montant(v, r?.devise ?? devise);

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

      {!r ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-slate-100 dark:bg-night-800" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Tuile
              icone={<FileText size={16} />}
              titre={tr('Facturé hors taxes')}
              valeur={m(r.factureHt)}
              detail={tr(
                '{0} facture{1} maritime{2}',
                r.factures,
                r.factures > 1 ? 's' : '',
                r.factures > 1 ? 's' : '',
              )}
            />
            <Tuile
              icone={<Coins size={16} />}
              titre={tr('Dépenses')}
              valeur={m(r.depenses)}
              detail={tr('{0} catégorie{1}', r.parCategorie.length, r.parCategorie.length > 1 ? 's' : '')}
            />
            <Tuile
              icone={<Scale size={16} />}
              titre={tr('Marge')}
              valeur={m(r.marge)}
              detail={
                r.tauxMarge === null
                  ? tr('Aucun facturé sur la période')
                  : tr('{0} % du facturé', formatNumber(r.tauxMarge))
              }
              alerte={r.marge < 0}
            />
            <Tuile
              icone={<Wallet size={16} />}
              titre={tr('Trésorerie')}
              valeur={m(r.tresorerie)}
              detail={tr('Encaissé {0} moins les dépenses', m(r.encaisse))}
              alerte={r.tresorerie < 0}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card className="p-5">
              <h2 className="flex items-center gap-2 font-semibold text-night-900 dark:text-white">
                <Boxes size={17} /> {tr('Volume facturé')}
              </h2>
              <p className="mt-3 text-3xl font-bold tabular-nums text-night-900 dark:text-white">
                {formatNumber(r.volumeM3, { maximumFractionDigits: 3 })} m³
              </p>
              <dl className="mt-3 space-y-1.5 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500 dark:text-slate-400">{tr('Prix moyen du fret')}</dt>
                  <dd className="font-medium tabular-nums text-night-900 dark:text-slate-100">
                    {r.prixMoyenM3 === null ? '—' : `${m(r.prixMoyenM3)} / m³`}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500 dark:text-slate-400">{tr('Dépenses par m³')}</dt>
                  <dd className="font-medium tabular-nums text-night-900 dark:text-slate-100">
                    {r.coutM3 === null ? '—' : `${m(r.coutM3)} / m³`}
                  </dd>
                </div>
              </dl>
            </Card>

            <Card className="p-5 lg:col-span-2">
              <h2 className="font-semibold text-night-900 dark:text-white">{tr('Dépenses par catégorie')}</h2>
              {r.parCategorie.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                  {tr('Aucune dépense sur cette période.')}
                </p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {r.parCategorie.map((c) => (
                    <li key={c.categorie}>
                      <div className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="text-slate-700 dark:text-slate-200">{c.libelle}</span>
                        <span className="font-semibold tabular-nums text-night-900 dark:text-white">
                          {m(c.montant)}
                          <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">
                            {Math.round((c.montant / r.depenses) * 100)} %
                          </span>
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 rounded-full bg-slate-100 dark:bg-night-700" aria-hidden="true">
                        <div
                          className="h-2 rounded-full bg-[#0284c7] dark:bg-[#2a9fd6]"
                          style={{ width: `${Math.max(2, (c.montant / r.depenses) * 100)}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </>
      )}

      {/* Saisie d'une dépense */}
      <Card className="p-5">
        <h2 className="flex items-center gap-2 font-semibold text-night-900 dark:text-white">
          <Plus size={17} /> {tr('Nouvelle dépense maritime')}
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {trx(
            'En {0}{1}. Elle compte dans la période de sa date.',
            devise,
            guinee ? tr(', ou en GNF (converti en USD au taux du jour saisi dans « Taux de change »)') : '',
          )}
        </p>
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          <Select
            label={tr('Catégorie')}
            value={saisie.categorie}
            onChange={(e) => setSaisie({ ...saisie, categorie: e.target.value as CategorieDepenseMaritime })}
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORIE_DEPENSE_LABELS[c]}
              </option>
            ))}
          </Select>
          <Input
            label={tr('Libellé')}
            placeholder={tr('Ex. conteneur 20 pieds de mars')}
            value={saisie.libelle}
            error={erreurs.libelle}
            onChange={(e) => setSaisie({ ...saisie, libelle: e.target.value })}
          />
          <Input
            label={tr('Montant ({0})', guinee && saisie.enGnf ? 'GNF' : devise)}
            inputMode="decimal"
            value={saisie.montant}
            error={erreurs.montant}
            onChange={(e) => setSaisie({ ...saisie, montant: e.target.value })}
          />
          <Input
            label={tr('Date')}
            type="date"
            value={saisie.dateDepense}
            error={erreurs.dateDepense}
            onChange={(e) => setSaisie({ ...saisie, dateDepense: e.target.value })}
          />
          <Input
            label={tr('Bénéficiaire (facultatif)')}
            placeholder={tr('Transitaire, transporteur…')}
            value={saisie.beneficiaire}
            onChange={(e) => setSaisie({ ...saisie, beneficiaire: e.target.value })}
          />
          <Input
            label={tr('Référence du reçu (facultatif)')}
            value={saisie.referenceRecu}
            onChange={(e) => setSaisie({ ...saisie, referenceRecu: e.target.value })}
          />
          {guinee && (
            <label className="flex items-center gap-2 self-end pb-2.5 text-sm text-night-800 dark:text-slate-200">
              <input
                type="checkbox"
                className="h-4 w-4 accent-cargo-500"
                checked={saisie.enGnf}
                onChange={(e) => setSaisie({ ...saisie, enGnf: e.target.checked })}
              />
              {tr('Montant payé en GNF')}
            </label>
          )}
        </div>
        <div className="mt-4 flex justify-end">
          <Button loading={enCours === 'saisie'} onClick={enregistrer}>
            <Save size={15} className="mr-1.5" /> {tr('Enregistrer la dépense')}
          </Button>
        </div>
      </Card>

      {/* Dépenses de la période */}
      <Card className="overflow-x-auto p-0">
        <div className="relative">
          <table className="w-full min-w-[760px] text-sm">
            <caption className="px-4 pt-4 text-left font-semibold text-night-900 dark:text-white">
              {tr('Dépenses de la période')}
            </caption>
            <thead className="text-left text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-4 py-2.5">{tr('Date')}</th>
                <th className="px-4 py-2.5">{tr('Catégorie')}</th>
                <th className="px-4 py-2.5">{tr('Libellé')}</th>
                <th className="px-4 py-2.5">{tr('Bénéficiaire')}</th>
                <th className="px-4 py-2.5 text-right">{tr('Montant')}</th>
                {peutSupprimer && (
                  <th className="px-4 py-2.5">
                    <span className="sr-only">{tr('Actions')}</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {depenses === null ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-500 dark:text-slate-400">
                    {tr('Chargement…')}
                  </td>
                </tr>
              ) : depenses.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-500 dark:text-slate-400">
                    {tr('Aucune dépense sur cette période.')}
                  </td>
                </tr>
              ) : (
                depenses.map((d) => (
                  <tr key={d.id} className="border-t border-slate-100 dark:border-night-700">
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{dateCourte(d.dateDepense)}</td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">
                      {CATEGORIE_DEPENSE_LABELS[d.categorie]}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-night-900 dark:text-slate-100">
                      {d.libelle}
                      {d.referenceRecu ? (
                        <span className="ml-1 text-xs font-normal text-slate-500"> · {d.referenceRecu}</span>
                      ) : null}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{d.beneficiaire ?? '—'}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      <span className="font-semibold text-night-900 dark:text-white">
                        {montant(d.montant, d.devise)}
                      </span>
                      {d.montantSaisi !== null && d.deviseSaisie && (
                        <span className="block text-xs text-slate-500 dark:text-slate-400">
                          {trx('payé {0}', montant(d.montantSaisi, d.deviseSaisie).replace(',00 ', ' '))}
                        </span>
                      )}
                    </td>
                    {peutSupprimer && (
                      <td className="px-4 py-2.5 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={tr('Supprimer la dépense {0}', d.libelle)}
                          loading={enCours === d.id}
                          onClick={() => supprimer(d)}
                        >
                          <Trash2 size={14} className="text-red-500" />
                        </Button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
