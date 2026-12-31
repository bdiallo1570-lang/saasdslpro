import { LOCALE, tr, trx } from '@/lib/i18n';
import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Eye } from 'lucide-react';
import { Badge, Button, Input, Select, Textarea, notify } from '@/ui';
import { extractErrorMessage } from '@/lib/apiClient';
import { SendToClientButton } from '@/modules/documents/SendToClientButton';
import {
  CodeFinance,
  encaisser,
  getReglementColis,
  Methode,
  METHODE_LABELS,
  montant,
  Paiement,
  ReglementColis as Reglement,
  verserAcompte,
  voirPdf,
} from './corridors.api';

// Règlement d'un colis des corridors Europe, États-Unis, Canada (onglet « Paiement » du colis, page
// Livraisons) : avant la facture, le client verse des acomptes dès la réception à Guangzhou (plafond :
// estimation fret, dédouanement inclus en maritime, + livraison + taxe) ; ils sont déduits de la facture
// émise à l'arrivée du lot ou du conteneur, sur
// laquelle se font ensuite les paiements suivants. Chaque versement a son reçu.

const nombre = (v: string) => Number(v.replace(',', '.').replace(/\s/g, ''));
const aujourdhui = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const dateCourte = (d: string) =>
  new Date(d).toLocaleDateString(LOCALE, { day: '2-digit', month: '2-digit', year: 'numeric' });

interface ReglementColisProps {
  // Corridors hors Guinée, et la Guinée pour ses colis maritimes (en USD)
  corridor: CodeFinance;
  colisId: string;
  // Après un versement (liste à recharger)
  onPaid?: () => void;
}

export function ReglementColis({ corridor, colisId, onPaid }: ReglementColisProps) {
  const [r, setR] = useState<Reglement | null>(null);
  const [erreurChargement, setErreurChargement] = useState<string | null>(null);
  const [valeur, setValeur] = useState('');
  const [methode, setMethode] = useState<Methode>('VIREMENT');
  const [reference, setReference] = useState('');
  const [date, setDate] = useState(aujourdhui());
  const [commentaire, setCommentaire] = useState('');
  const [erreur, setErreur] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  const [recu, setRecu] = useState<Paiement | null>(null);

  const charger = useCallback(async () => {
    try {
      const data = await getReglementColis(corridor, colisId);
      setR(data);
      setValeur(data.reste > 0 ? String(data.reste).replace('.', ',') : '');
    } catch (err) {
      setErreurChargement(extractErrorMessage(err));
    }
  }, [corridor, colisId]);

  useEffect(() => {
    charger();
  }, [charger]);

  if (erreurChargement) return <p className="text-sm text-red-600 dark:text-red-400">{erreurChargement}</p>;
  if (!r) return <p className="text-sm text-slate-500 dark:text-slate-400">{tr('Chargement…')}</p>;

  const facture = r.facture;

  async function valider() {
    const m = nombre(valeur);
    if (!(m > 0)) return setErreur(tr('Le montant doit être supérieur à 0.'));
    if (m > r!.reste + 0.001)
      return setErreur(tr('Pas plus que le reste à payer ({0}).', montant(r!.reste, r!.devise)));
    setSaving(true);
    try {
      const input = {
        montant: m,
        methode,
        reference: reference.trim() || undefined,
        datePaiement: `${date}T12:00:00`,
        commentaire: commentaire.trim() || undefined,
      };
      const p = facture ? await encaisser(corridor, facture.id, input) : await verserAcompte(corridor, colisId, input);
      setRecu(p);
      setReference('');
      setCommentaire('');
      notify.success(tr('{0} enregistré — reçu {1}', facture ? tr('Paiement') : tr('Acompte'), p.numero));
      await charger();
      onPaid?.();
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const ouvrirRecu = async (id: string) => {
    try {
      await voirPdf(corridor, `paiements/${id}/pdf`);
    } catch (err) {
      notify.error(extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-4">
      {/* Situation : facture émise à l'arrivée du lot, ou estimation (acomptes possibles) */}
      <div className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-night-800">
        {facture ? (
          <>
            <p className="text-slate-600 dark:text-slate-300">
              {trx('Facture {0} · total {1}', facture.numero, montant(facture.totalTtc, r.devise))}
            </p>
            <p className="mt-0.5 font-semibold text-night-900 dark:text-white">
              {facture.reste > 0 ? tr('Reste à payer : {0}', montant(facture.reste, r.devise)) : tr('Facture soldée')}
            </p>
          </>
        ) : (
          <>
            <p className="text-slate-600 dark:text-slate-300">
              {tr(
                'Pas encore de facture : elle est émise dès que le colis est entièrement réglé, ou à son arrivée. Les acomptes versés en sont déduits.',
              )}
            </p>
            <p className="mt-1 tabular-nums text-slate-600 dark:text-slate-300">
              {trx(
                'Estimation : fret{0} {1}',
                r.colis.transport === 'MARITIME' ? ' ' + tr('(dédouanement inclus)') : '',
                montant(r.estimation.fret, r.devise),
              )}
              {r.estimation.livraison > 0 && <> {trx('+ livraison {0}', montant(r.estimation.livraison, r.devise))}</>}
              {r.estimation.taxe > 0 && (
                <>
                  {' '}
                  + {tr(r.estimation.libelleTaxe)} {montant(r.estimation.taxe, r.devise)}
                </>
              )}{' '}
              = <strong>{montant(r.estimation.ttc, r.devise)}</strong>
            </p>
            <p className="mt-0.5 font-semibold text-night-900 dark:text-white">
              {r.reste > 0
                ? tr('Reste à verser : {0}', montant(r.reste, r.devise))
                : tr('Colis entièrement réglé par acompte')}
            </p>
          </>
        )}
      </div>

      {/* Versements déjà reçus, avec leur reçu */}
      {r.versements.length > 0 && (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 text-sm dark:divide-night-700 dark:border-night-700">
          {r.versements.map((v) => (
            <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <span className="text-slate-600 dark:text-slate-300">
                {dateCourte(v.datePaiement)} · {v.numero} · {METHODE_LABELS[v.methode]}
                {v.acompte && (
                  <Badge tone="amber" className="ml-2">
                    {tr('Acompte')}
                  </Badge>
                )}
              </span>
              <span className="flex items-center gap-2">
                <strong className="tabular-nums text-night-900 dark:text-white">{montant(v.montant, v.devise)}</strong>
                <Button variant="secondary" size="sm" onClick={() => ouvrirRecu(v.id)}>
                  <Eye size={14} className="mr-1" /> {tr('Reçu')}
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}

      {recu && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 size={16} /> {trx('Reçu {0} · {1}', recu.numero, montant(recu.montant, recu.devise))}
          </span>
          <SendToClientButton type="crecu" corridor={corridor} id={recu.id} label={tr('Envoyer le reçu au client')} />
        </div>
      )}

      {r.reste > 0 && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label={`${facture ? tr('Montant reçu') : tr('Acompte reçu')} (${r.devise})`}
              inputMode="decimal"
              value={valeur}
              error={erreur}
              onChange={(e) => {
                setValeur(e.target.value);
                setErreur(undefined);
              }}
            />
            <Select
              label={tr('Moyen de paiement')}
              value={methode}
              onChange={(e) => setMethode(e.target.value as Methode)}
            >
              {(Object.keys(METHODE_LABELS) as Methode[]).map((k) => (
                <option key={k} value={k}>
                  {METHODE_LABELS[k]}
                </option>
              ))}
            </Select>
            <Input
              label={tr('Référence (facultatif)')}
              placeholder={tr('N° de virement, de chèque…')}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
            <Input
              label={tr('Date du paiement')}
              type="date"
              value={date}
              max={aujourdhui()}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <Textarea
            label={tr('Commentaire (facultatif, imprimé sur le reçu)')}
            rows={2}
            value={commentaire}
            onChange={(e) => setCommentaire(e.target.value)}
          />
          <div className="flex justify-end">
            <Button variant="cargo" loading={saving} onClick={valider}>
              {facture ? tr('Enregistrer le paiement') : tr('Enregistrer l’acompte')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
