import { LOCALE, tr, trx } from '@/lib/i18n';
import { useState, useEffect, useCallback, FormEvent } from 'react';
import { motion } from 'framer-motion';
import { listExchangeRates, createExchangeRate, ExchangeRate, ForeignCurrency } from '../exchangeRates.api';
import { extractErrorMessage } from '@/lib/apiClient';
import { AppShell } from '@/layout/AppShell';
import { PageHeader, Card, Button, Input, Select, notify } from '@/ui';
import { formatNumber } from '@/lib/format';
import { z } from 'zod';
import { nombrePositif, useValidation } from '@/lib/validation';

// Mêmes règles que le serveur (backend exchangeRates.schema.ts)
const schemaTaux = z.object({
  rate: nombrePositif(tr('Le taux doit être supérieur à 0.')),
  effectiveFrom: z.string().min(1, tr("La date d'effet est requise.")),
});

const listContainer = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.05 } },
};
const listItem = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: { duration: 0.25, ease: 'easeOut' } },
};

const today = () => new Date().toISOString().slice(0, 10);

// Taux de change manuels vers GNF, historisés (règle 3.2 GEMINI.md — jamais d'API externe,
// jamais de modification rétroactive d'un taux passé, toujours une nouvelle ligne datée).
export default function ExchangeRatesPage() {
  const [rates, setRates] = useState<ExchangeRate[]>([]);
  const [loading, setLoading] = useState(true);
  const [fromCurrency, setFromCurrency] = useState<ForeignCurrency>('USD');
  const [rate, setRate] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState(today());
  const [submitting, setSubmitting] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setRates(await listExchangeRates());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const v = useValidation(schemaTaux);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!v.valider({ rate, effectiveFrom })) return;
    setSubmitting(true);
    try {
      await createExchangeRate({ fromCurrency, rate: Number(rate), effectiveFrom });
      notify.success(tr('Taux de change enregistré.'));
      setRate('');
      await refresh();
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell>
      <PageHeader
        title={tr('Taux de change')}
        description={tr(
          'Taux manuels vers GNF, historisés — chaque nouveau taux est daté, les anciens sont conservés.',
        )}
      />

      <Card className="p-5 mb-8">
        <form onSubmit={handleSubmit} noValidate className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-start">
          <Select
            label={tr('Devise')}
            value={fromCurrency}
            onChange={(e) => setFromCurrency(e.target.value as ForeignCurrency)}
          >
            <option value="USD">USD</option>
            <option value="EUR">EUR</option>
            <option value="CNY">CNY</option>
            {/* Corridor Chine → Canada (dashboard global : conversion des montants en CAD) */}
            <option value="CAD">CAD</option>
          </Select>
          <Input
            label={tr('Taux vers GNF')}
            type="number"
            step="0.000001"
            min="0.000001"
            required
            value={rate}
            error={v.erreurs.rate}
            onChange={(e) => {
              setRate(e.target.value);
              v.effacer('rate');
            }}
          />
          <Input
            label={tr("Date d'effet")}
            type="date"
            required
            value={effectiveFrom}
            error={v.erreurs.effectiveFrom}
            onChange={(e) => {
              setEffectiveFrom(e.target.value);
              v.effacer('effectiveFrom');
            }}
          />
          <Button type="submit" variant="cargo" loading={submitting} className="sm:mt-7">
            {tr('Enregistrer')}
          </Button>
        </form>
      </Card>

      <Card className="overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-night-700">
          <h2 className="font-medium text-night-800 dark:text-slate-100">
            {trx('Historique des taux ({0})', rates.length)}
          </h2>
        </div>

        {loading ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 px-5 py-6">{tr('Chargement…')}</p>
        ) : rates.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 px-5 py-6">
            {tr('Aucun taux de change configuré pour le moment.')}
          </p>
        ) : (
          <motion.div
            variants={listContainer}
            initial="hidden"
            animate="show"
            className="divide-y divide-slate-100 dark:divide-night-700"
          >
            {rates.map((r) => (
              <motion.div key={r.id} variants={listItem} className="px-5 py-3 flex items-center justify-between gap-4">
                <p className="font-medium text-night-800 dark:text-slate-100">
                  1 {r.fromCurrency} = {formatNumber(Number(r.rate))} GNF
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {trx('Effectif depuis le {0}', new Date(r.effectiveFrom).toLocaleDateString(LOCALE))}
                </p>
              </motion.div>
            ))}
          </motion.div>
        )}
      </Card>
    </AppShell>
  );
}
