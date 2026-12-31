import { LOCALE, tr, trx } from '@/lib/i18n';
import { useEffect, useState } from 'react';
import { Download, Eye, FileText, Receipt, Tag, Truck } from 'lucide-react';
import { Button, notify } from '@/ui';
import { apiClient, extractErrorMessage } from '@/lib/apiClient';
import { formatNumber } from '@/lib/format';
import { SendToClientButton } from '@/modules/documents/SendToClientButton';
import { downloadFacturePdf } from '@/modules/factures/factures.api';
import {
  getReglementColis,
  METHODE_LABELS,
  montant,
  ReglementColis,
  telechargerPdf,
  voirPdf,
} from '@/modules/corridors/corridors.api';
import { Colis } from '../colis.api';
import { corridorDuColis } from '../colisVoie';
import { ImprimerEtiquette } from './ImprimerEtiquette';
import { ProformaColis } from './ProformaColis';

// Onglet « Documents » de la fiche d'un colis, pour tous les corridors : étiquette à réimprimer,
// facture (Guinée : facture du colis ; Europe, États-Unis, Canada : facture du lot, émise à
// l'arrivée), reçus de chaque versement, bon de sortie d'entrepôt (Guinée). Chaque document se
// consulte, se télécharge et s'envoie au client sur WhatsApp.

const ligne =
  'flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-4 dark:border-night-600';
const pastille = (couleur: string) => `rounded-lg p-2 ${couleur}`;

function telechargerBlob(blob: Blob, nom: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nom;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function DocumentsColis({
  colis,
  peutVoirFactures,
  peutBonDeSortie,
}: {
  colis: Colis;
  peutVoirFactures: boolean;
  // Droit « entrepot:read » (Admin, Agent Guinée, Agent destination), exigé par le serveur
  peutBonDeSortie: boolean;
}) {
  // Colis réglé par les documents du corridor (hors Guinée, ou maritime) : facture du lot ou du conteneur
  const corridor = corridorDuColis(colis);
  const [reglement, setReglement] = useState<ReglementColis | null>(null);
  const [enCours, setEnCours] = useState<string | null>(null);

  useEffect(() => {
    if (!corridor || !peutVoirFactures) return;
    getReglementColis(corridor, colis.id)
      .then(setReglement)
      .catch((err) => notify.error(extractErrorMessage(err)));
  }, [corridor, colis.id, peutVoirFactures]);

  async function action(cle: string, fn: () => Promise<void>) {
    setEnCours(cle);
    try {
      await fn();
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setEnCours(null);
    }
  }

  const bonDeSortiePossible =
    !corridor &&
    peutBonDeSortie &&
    (colis.status === 'LIVRE' || colis.facture?.status === 'PAYE' || colis.facture?.livraisonDebloqueeManuel);

  // Colis pas encore facturé ni livré
  const sansFacture =
    peutVoirFactures && colis.status !== 'LIVRE' && (corridor ? !!reglement && !reglement.facture : !colis.facture);

  return (
    <div className="space-y-3">
      {/* Étiquette */}
      <div className={ligne}>
        <div className="flex items-center gap-3">
          <div className={pastille('bg-slate-100 dark:bg-night-700')}>
            <Tag size={18} className="text-slate-600 dark:text-slate-300" />
          </div>
          <div>
            <p className="text-sm font-semibold text-night-800 dark:text-slate-100">{tr('Étiquette du colis')}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {tr('Format 100 × 150 mm, avec le code de suivi')}
            </p>
          </div>
        </div>
        <ImprimerEtiquette colis={colis} />
      </div>

      {/* Avant la facture : proforma des colis reçus du client */}
      {sansFacture && (
        <div className={ligne}>
          <div className="flex items-center gap-3">
            <div className={pastille('bg-amber-50 dark:bg-amber-500/10')}>
              <FileText size={18} className="text-amber-600 dark:text-amber-400" />
            </div>
            <div>
              <p className="text-sm font-semibold text-night-800 dark:text-slate-100">
                {tr('Facture proforma du client')}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {tr('Montant à prévoir pour tous ses colis pas encore facturés')}
              </p>
            </div>
          </div>
          <ProformaColis colis={colis} />
        </div>
      )}

      {/* Guinée : facture du colis */}
      {!corridor && peutVoirFactures && (
        <div className={ligne}>
          <div className="flex items-center gap-3">
            <div className={pastille('bg-sky-50 dark:bg-sky-500/10')}>
              <FileText size={18} className="text-sky-600 dark:text-sky-400" />
            </div>
            <div>
              <p className="text-sm font-semibold text-night-800 dark:text-slate-100">
                {colis.facture ? colis.facture.factureNumber : tr('Facture')}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {colis.facture
                  ? tr(
                      'Facture · {0} {1}',
                      formatNumber(Number(colis.facture.montantTotal ?? 0)),
                      colis.facture.currency ?? 'GNF',
                    )
                  : tr('Émise à l’arrivée du colis à Conakry')}
              </p>
            </div>
          </div>
          {colis.facture && (
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                loading={enCours === 'facture'}
                onClick={() =>
                  action('facture', () => downloadFacturePdf(colis.facture!.id, colis.facture!.factureNumber))
                }
              >
                <Download size={14} className="mr-1.5" /> PDF
              </Button>
              <SendToClientButton type="facture" id={colis.facture.id} />
            </div>
          )}
        </div>
      )}

      {/* Corridors : facture du lot (émise à l'arrivée) et reçus de chaque versement */}
      {corridor && peutVoirFactures && (
        <>
          <div className={ligne}>
            <div className="flex items-center gap-3">
              <div className={pastille('bg-sky-50 dark:bg-sky-500/10')}>
                <FileText size={18} className="text-sky-600 dark:text-sky-400" />
              </div>
              <div>
                <p className="text-sm font-semibold text-night-800 dark:text-slate-100">
                  {reglement?.facture ? reglement.facture.numero : tr('Facture')}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {!reglement
                    ? tr('Chargement…')
                    : reglement.facture
                      ? `${montant(reglement.facture.totalTtc, reglement.devise)} · ${
                          reglement.facture.reste > 0
                            ? tr('reste {0}', montant(reglement.facture.reste, reglement.devise))
                            : tr('soldée')
                        }`
                      : tr('Émise à l’arrivée du lot (les acomptes en sont déduits)')}
                </p>
              </div>
            </div>
            {reglement?.facture && (
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => action('cf-voir', () => voirPdf(corridor, `factures/${reglement.facture!.id}/pdf`))}
                >
                  <Eye size={14} className="mr-1.5" /> {tr('Voir')}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  loading={enCours === 'cf'}
                  onClick={() =>
                    action('cf', () =>
                      telechargerPdf(
                        corridor,
                        `factures/${reglement.facture!.id}/pdf`,
                        `facture-${reglement.facture!.numero}.pdf`,
                      ),
                    )
                  }
                >
                  <Download size={14} className="mr-1.5" /> PDF
                </Button>
                <SendToClientButton type="cfacture" corridor={corridor} id={reglement.facture.id} />
              </div>
            )}
          </div>

          {reglement?.versements.map((v) => (
            <div key={v.id} className={ligne}>
              <div className="flex items-center gap-3">
                <div className={pastille('bg-emerald-50 dark:bg-emerald-500/10')}>
                  <Receipt size={18} className="text-emerald-600 dark:text-emerald-400" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-night-800 dark:text-slate-100">
                    {trx('Reçu {0} {1}', v.numero, v.acompte ? tr('· acompte') : '')}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {montant(v.montant, v.devise)} · {METHODE_LABELS[v.methode]} ·{' '}
                    {new Date(v.datePaiement).toLocaleDateString(LOCALE)}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => action(`r-voir-${v.id}`, () => voirPdf(corridor, `paiements/${v.id}/pdf`))}
                >
                  <Eye size={14} className="mr-1.5" /> {tr('Voir')}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  loading={enCours === `r-${v.id}`}
                  onClick={() =>
                    action(`r-${v.id}`, () => telechargerPdf(corridor, `paiements/${v.id}/pdf`, `recu-${v.numero}.pdf`))
                  }
                >
                  <Download size={14} className="mr-1.5" /> PDF
                </Button>
                <SendToClientButton type="crecu" corridor={corridor} id={v.id} label={tr('Envoyer')} />
              </div>
            </div>
          ))}
          {reglement && reglement.versements.length === 0 && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {tr('Aucun versement pour l’instant : les reçus apparaîtront ici (onglet « Paiement » pour encaisser).')}
            </p>
          )}
        </>
      )}

      {/* Guinée : bon de sortie d'entrepôt, une fois le colis payé ou débloqué */}
      {bonDeSortiePossible && (
        <div className={ligne}>
          <div className="flex items-center gap-3">
            <div className={pastille('bg-cargo-50 dark:bg-cargo-500/10')}>
              <Truck size={18} className="text-cargo-500" />
            </div>
            <div>
              <p className="text-sm font-semibold text-night-800 dark:text-slate-100">
                {tr("Bon de sortie d'entrepôt")}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{tr('Document de livraison officiel signé')}</p>
            </div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            loading={enCours === 'bon'}
            onClick={() =>
              action('bon', async () => {
                const res = await apiClient.get(`/colis/${colis.trackingId}/bon-de-sortie-pdf`, {
                  responseType: 'blob',
                });
                telechargerBlob(
                  new Blob([res.data], { type: 'application/pdf' }),
                  `bon-sortie-${colis.trackingId}.pdf`,
                );
              })
            }
          >
            <Download size={14} className="mr-1.5" /> PDF
          </Button>
        </div>
      )}
    </div>
  );
}
