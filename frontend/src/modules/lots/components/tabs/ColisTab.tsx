import { LOCALE, tr, trx } from '@/lib/i18n';
import { useState } from 'react';
import { Colis, StatutPaiementColis, dateReceptionEffective } from '@/modules/colis/colis.api';
import { ColisActionsModal } from '@/modules/colis/components/ColisActionsModal';
import { libelleStatutColis } from '@/modules/landing/trackingLabels';
import { STATUT_PAIEMENT_LABELS } from '../../paiementsLot.api';
import { useAuth } from '@/context/AuthContext';
import { Card, Badge } from '@/ui';
import { formatNumber } from '@/lib/format';

const STATUT_PAIEMENT_TONE: Record<StatutPaiementColis, 'red' | 'amber' | 'green' | 'sky'> = {
  IMPAYE: 'red',
  PARTIEL: 'amber',
  SOLDE: 'green',
  TROP_PERCU: 'sky',
};

interface ColisTabProps {
  colis: Colis[];
}

// Onglet "Colis" — liste du manifeste avec colonnes Payé / Reste à payer + pastille de statut
// (rouge Impayé, orange Partiel, vert Soldé, bleu Trop-perçu). Pour Admin/Agent Guinée (les
// seuls avec paiements:write), une ligne cliquable ouvre le panneau d'actions centralisé
// (paiement, reçu, message client, statut) — évite de naviguer vers un autre écran.
export function ColisTab({ colis }: ColisTabProps) {
  const { user } = useAuth();
  const [selectedColis, setSelectedColis] = useState<Colis | null>(null);
  const canAgir = user?.role === 'Admin' || user?.role === 'Agent Guinée';

  return (
    <Card className="overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-100 dark:border-night-700">
        <h2 className="font-medium text-night-800 dark:text-slate-100">{trx('Colis du lot ({0})', colis.length)}</h2>
      </div>
      {colis.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400 px-5 py-6">{tr('Aucun colis dans ce lot.')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-night-700">
                <th className="px-5 py-3 font-medium">{tr('Colis')}</th>
                <th className="px-3 py-3 font-medium">{tr('Reçu le')}</th>
                <th className="px-3 py-3 font-medium">{tr('Client')}</th>
                <th className="px-3 py-3 font-medium">{tr('Statut')}</th>
                <th className="px-3 py-3 font-medium text-right">{tr('Dû')}</th>
                <th className="px-3 py-3 font-medium text-right">{tr('Payé')}</th>
                <th className="px-3 py-3 font-medium text-right">{tr('Reste à payer')}</th>
                <th className="px-5 py-3 font-medium">{tr('Paiement')}</th>
              </tr>
            </thead>
            <tbody>
              {colis.map((c) => (
                <tr
                  key={c.id}
                  onClick={canAgir ? () => setSelectedColis(c) : undefined}
                  className={`border-b border-slate-100 dark:border-night-700 last:border-0 ${
                    canAgir ? 'cursor-pointer hover:bg-slate-50 dark:hover:bg-night-700/50 transition-colors' : ''
                  }`}
                >
                  <td className="px-5 py-3 font-medium text-night-800 dark:text-slate-100">{c.trackingId}</td>
                  <td className="px-3 py-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {new Date(dateReceptionEffective(c)).toLocaleString(LOCALE, {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </td>
                  <td className="px-3 py-3 text-slate-600 dark:text-slate-300">{c.client.fullName}</td>
                  <td className="px-3 py-3">
                    <Badge tone="slate">{libelleStatutColis(c.status, c.corridor, c.transport)}</Badge>
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {c.montantDuGnf !== undefined ? formatNumber(Math.round(c.montantDuGnf)) : '—'}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums text-green-600 dark:text-emerald-400">
                    {c.montantPayeGnf !== undefined ? formatNumber(Math.round(c.montantPayeGnf)) : '—'}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums font-semibold text-night-900 dark:text-slate-100">
                    {c.resteAPayerGnf !== undefined ? formatNumber(Math.round(c.resteAPayerGnf)) : '—'}
                  </td>
                  <td className="px-5 py-3">
                    {c.statutPaiement && (
                      <Badge tone={STATUT_PAIEMENT_TONE[c.statutPaiement]}>
                        {STATUT_PAIEMENT_LABELS[c.statutPaiement]}
                      </Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {canAgir && <ColisActionsModal colis={selectedColis} onClose={() => setSelectedColis(null)} />}
    </Card>
  );
}
