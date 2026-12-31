import { LOCALE, tr, trx } from '@/lib/i18n';
import { useState, useEffect, useCallback, useMemo, FormEvent } from 'react';
import Papa from 'papaparse';
import {
  listDepensesByLot,
  createDepense,
  DepenseLot,
  SousTotalCategorie,
  CategorieDepenseLot,
  libelleCategorie,
} from '../../depenses.api';
import { formatMontantLot } from '../../rentabilite.api';
import { extractErrorMessage } from '@/lib/apiClient';
import { Card, Button, Input, Select, Modal, notify } from '@/ui';
import { formatNumber } from '@/lib/format';
import { z } from 'zod';
import { nombrePositif, useValidation } from '@/lib/validation';

// Dédouanement et Transport aéroport→Madina en premier — postes prioritaires métier.
const CATEGORIES_ORDONNEES: CategorieDepenseLot[] = [
  'DEDOUANEMENT',
  'TRANSPORT_AEROPORT_MADINA',
  'MANUTENTION',
  'STOCKAGE',
  'DOCUMENTATION',
  'DIVERS',
  'LIVRAISON_DOMICILE',
];

const today = () => new Date().toISOString().slice(0, 10);

// Mêmes règles que le serveur (backend depenseLot.schema.ts)
const schemaDepense = z.object({
  libelle: z.string().trim().min(2, tr('Le libellé est requis.')),
  montant: nombrePositif(tr('Le montant doit être supérieur à 0.')),
  dateDepense: z.string().min(1, tr('La date de la dépense est requise.')),
});

interface DepensesTabProps {
  lotId: string;
  lotNumber: string;
  // Devise du lot : GNF (Guinée) ou celle du corridor (EUR, USD, CAD), sans conversion
  devise?: string;
}

// Onglet "Dépenses" — cartes de sous-totaux par catégorie, formulaire de création en modal,
// tableau filtrable, export CSV du relevé.
export function DepensesTab({ lotId, lotNumber, devise = 'GNF' }: DepensesTabProps) {
  // Catégories proposées : la livraison à domicile n'existe que hors Guinée
  const categories = CATEGORIES_ORDONNEES.filter((c) => devise !== 'GNF' || c !== 'LIVRAISON_DOMICILE');
  const [depenses, setDepenses] = useState<DepenseLot[]>([]);
  const [sousTotaux, setSousTotaux] = useState<SousTotalCategorie[]>([]);
  const [loading, setLoading] = useState(true);
  const [filtreCategorie, setFiltreCategorie] = useState<CategorieDepenseLot | ''>('');
  const [modalOpen, setModalOpen] = useState(false);

  // Champs du formulaire de création
  const [categorie, setCategorie] = useState<CategorieDepenseLot>('DEDOUANEMENT');
  const [libelle, setLibelle] = useState('');
  const [montant, setMontant] = useState('');
  const [currency, setCurrency] = useState(devise);
  const [tauxVersGnf, setTauxVersGnf] = useState('');
  const [dateDepense, setDateDepense] = useState(today());
  const [beneficiaire, setBeneficiaire] = useState('');
  const [referenceRecu, setReferenceRecu] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const result = await listDepensesByLot(lotId, filtreCategorie ? { categorie: filtreCategorie } : undefined);
      setDepenses(result.depenses);
      setSousTotaux(result.sousTotaux);
    } finally {
      setLoading(false);
    }
  }, [lotId, filtreCategorie]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const montantGnfPreview = useMemo(() => {
    const m = Number(montant) || 0;
    const taux = currency === 'GNF' ? 1 : Number(tauxVersGnf) || 0;
    return m * taux;
  }, [montant, tauxVersGnf, currency]);

  function resetForm() {
    setCategorie('DEDOUANEMENT');
    setLibelle('');
    setMontant('');
    setCurrency(devise);
    setTauxVersGnf('');
    setDateDepense(today());
    setBeneficiaire('');
    setReferenceRecu('');
  }

  const v = useValidation(schemaDepense);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!v.valider({ libelle, montant, dateDepense })) return;
    setSubmitting(true);
    try {
      await createDepense(lotId, {
        categorie,
        libelle,
        montant: Number(montant),
        currency,
        tauxVersGnf: currency === 'GNF' ? undefined : Number(tauxVersGnf),
        dateDepense,
        beneficiaire: beneficiaire || undefined,
        referenceRecu: referenceRecu || undefined,
      });
      notify.success(tr('Dépense enregistrée.'));
      setModalOpen(false);
      resetForm();
      await refresh();
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  function handleExportCsv() {
    const rows = depenses.map((d) => ({
      [tr('Date')]: new Date(d.dateDepense).toLocaleDateString(LOCALE),
      [tr('Catégorie')]: libelleCategorie(d.categorie, devise),
      [tr('Libellé')]: d.libelle,
      [tr('Bénéficiaire')]: d.beneficiaire ?? '',
      [tr('Montant saisi')]: `${d.montant} ${d.currency}`,
      [tr('Équivalent GNF')]: Math.round(Number(d.montantGnf)),
    }));
    const csv = Papa.unparse(rows);
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `depenses-${lotNumber}.csv`;
    link.click();
    window.URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <Button variant="cargo" onClick={() => setModalOpen(true)}>
          {tr('+ Nouvelle dépense')}
        </Button>
        <div className="flex gap-2">
          <Select
            value={filtreCategorie}
            onChange={(e) => setFiltreCategorie(e.target.value as CategorieDepenseLot | '')}
          >
            <option value="">{tr('Toutes catégories')}</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {libelleCategorie(c, devise)}
              </option>
            ))}
          </Select>
          <Button variant="secondary" onClick={handleExportCsv} disabled={depenses.length === 0}>
            {tr('Exporter CSV')}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {sousTotaux.map((s) => (
          <Card key={s.categorie} className="p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {libelleCategorie(s.categorie, devise)}
            </p>
            <p className="mt-1.5 text-lg font-bold tabular-nums text-night-900 dark:text-slate-100">
              {formatMontantLot(s.totalGnf, devise)}
            </p>
          </Card>
        ))}
      </div>

      <Card className="overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-night-700">
          <h2 className="font-medium text-night-800 dark:text-slate-100">{trx('Dépenses ({0})', depenses.length)}</h2>
        </div>
        {loading ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 px-5 py-6">{tr('Chargement…')}</p>
        ) : depenses.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 px-5 py-6">{tr('Aucune dépense pour le moment.')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-night-700">
                  <th className="px-5 py-3 font-medium">{tr('Date')}</th>
                  <th className="px-3 py-3 font-medium">{tr('Catégorie')}</th>
                  <th className="px-3 py-3 font-medium">{tr('Libellé')}</th>
                  <th className="px-3 py-3 font-medium">{tr('Bénéficiaire')}</th>
                  <th className="px-3 py-3 font-medium text-right">{tr('Montant')}</th>
                  {devise === 'GNF' && <th className="px-5 py-3 font-medium text-right">{tr('Équivalent GNF')}</th>}
                </tr>
              </thead>
              <tbody>
                {depenses.map((d) => (
                  <tr key={d.id} className="border-b border-slate-100 dark:border-night-700 last:border-0">
                    <td className="px-5 py-3 text-slate-500 dark:text-slate-400">
                      {new Date(d.dateDepense).toLocaleDateString(LOCALE)}
                    </td>
                    <td className="px-3 py-3 text-night-800 dark:text-slate-100">
                      {libelleCategorie(d.categorie, devise)}
                    </td>
                    <td className="px-3 py-3 text-slate-600 dark:text-slate-300">{d.libelle}</td>
                    <td className="px-3 py-3 text-slate-500 dark:text-slate-400">{d.beneficiaire ?? '—'}</td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {formatNumber(Number(d.montant))} {d.currency}
                    </td>
                    {devise === 'GNF' && (
                      <td className="px-5 py-3 text-right tabular-nums font-semibold text-night-900 dark:text-slate-100">
                        {formatNumber(Math.round(Number(d.montantGnf)))} GNF
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={tr('Nouvelle dépense')}
        maxWidthClassName="max-w-md"
      >
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <Select
            label={tr('Catégorie')}
            value={categorie}
            onChange={(e) => setCategorie(e.target.value as CategorieDepenseLot)}
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {libelleCategorie(c, devise)}
              </option>
            ))}
          </Select>
          <Input
            label={tr('Libellé')}
            type="text"
            required
            value={libelle}
            error={v.erreurs.libelle}
            onChange={(e) => {
              setLibelle(e.target.value);
              v.effacer('libelle');
            }}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label={tr('Montant')}
              type="number"
              inputMode="numeric"
              min="0.01"
              step="0.01"
              required
              value={montant}
              error={v.erreurs.montant}
              onChange={(e) => {
                setMontant(e.target.value);
                v.effacer('montant');
              }}
            />
            <Select label={tr('Devise')} value={currency} onChange={(e) => setCurrency(e.target.value)}>
              <option value={devise}>{devise}</option>
            </Select>
          </div>
          {currency !== 'GNF' && (
            <div>
              <Input
                label={tr('Taux vers GNF')}
                type="number"
                inputMode="numeric"
                min="0.000001"
                step="0.000001"
                required
                value={tauxVersGnf}
                onChange={(e) => setTauxVersGnf(e.target.value)}
              />
              {montantGnfPreview > 0 && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  ≈ {formatNumber(Math.round(montantGnfPreview))} GNF
                </p>
              )}
            </div>
          )}
          <Input
            label={tr('Date')}
            type="date"
            required
            value={dateDepense}
            error={v.erreurs.dateDepense}
            onChange={(e) => {
              setDateDepense(e.target.value);
              v.effacer('dateDepense');
            }}
          />
          <Input
            label={tr('Bénéficiaire (optionnel)')}
            type="text"
            value={beneficiaire}
            onChange={(e) => setBeneficiaire(e.target.value)}
          />
          <Input
            label={tr('N° reçu (optionnel)')}
            type="text"
            value={referenceRecu}
            onChange={(e) => setReferenceRecu(e.target.value)}
          />
          <Button type="submit" variant="cargo" fullWidth size="lg" loading={submitting}>
            {tr('Enregistrer')}
          </Button>
        </form>
      </Modal>
    </div>
  );
}
