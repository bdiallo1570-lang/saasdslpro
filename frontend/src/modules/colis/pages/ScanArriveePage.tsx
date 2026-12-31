import { LOCALE, tr, trx } from '@/lib/i18n';
import { useState, FormEvent } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Keyboard, QrCode } from 'lucide-react';
import { QrScanner } from '../components/QrScanner';
import { LienColis } from '../components/LienColis';
import { scanColis, marquerColisLivre, reportWeightDiscrepancy, updateColisStatus, ScanResult } from '../colis.api';
import { relancerClient } from '@/modules/paiements/paiements.api';
import { debloquerLivraison } from '@/modules/factures/factures.api';
import { extractErrorMessage } from '@/lib/apiClient';
import { useAuth } from '@/context/AuthContext';
import { libelleStatutColis } from '@/modules/landing/trackingLabels';
import { relancerFacture } from '@/modules/corridors/corridors.api';
import { Button, Card, Input, notify } from '@/ui';
import { formatNumber } from '@/lib/format';
import { z } from 'zod';
import { numeroSuivi, useValidation } from '@/lib/validation';
import { estCheminMaritime } from '@/lib/voie';

// Progression de statut côté Guinée : arrivée → dédouanement → disponible entrepôt (Conakry).
// Chaque étape n'affiche que le passage suivant, jamais de retour en arrière ni de saut.
const STATUT_SUIVANT_GUINEE: Record<string, string | undefined> = {
  ARRIVE: 'EN_DEDOUANEMENT',
  EN_DEDOUANEMENT: 'DISPONIBLE_ENTREPOT',
};

export default function ScanArriveePage() {
  const { user } = useAuth();
  const [scanning, setScanning] = useState(false);
  const [manualEntry, setManualEntry] = useState(false);
  const [manualTrackingId, setManualTrackingId] = useState('');
  const [result, setResult] = useState<ScanResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [motifDeblocage, setMotifDeblocage] = useState('');
  const [showDeblocageForm, setShowDeblocageForm] = useState(false);
  const [poidsGuinee, setPoidsGuinee] = useState('');
  const [signalingWeight, setSignalingWeight] = useState(false);
  const [weightSignaled, setWeightSignaled] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  async function handleScan(trackingId: string) {
    setScanning(false);
    setManualEntry(false);
    setLoading(true);
    setError(null);
    setPoidsGuinee('');
    setWeightSignaled(false);
    try {
      const data = await scanColis(trackingId.trim());
      setResult(data);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  const vScan = useValidation(z.object({ trackingId: numeroSuivi }));

  async function handleManualSubmit(e: FormEvent) {
    e.preventDefault();
    const ok = vScan.valider({ trackingId: manualTrackingId });
    if (!ok) return;
    await handleScan(ok.trackingId);
    setManualTrackingId('');
  }

  async function handleSignalerEcart() {
    if (!result || !poidsGuinee) return;
    setSignalingWeight(true);
    try {
      const discrepancy = await reportWeightDiscrepancy(result.colis.trackingId, Number(poidsGuinee));
      setWeightSignaled(true);
      notify.success(
        discrepancy.depasseSeuil
          ? tr("Écart signalé — au-delà du seuil, une alerte a été envoyée à l'Admin.")
          : tr('Écart signalé et journalisé (sous le seuil, aucune alerte nécessaire).'),
      );
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setSignalingWeight(false);
    }
  }

  async function handleRelance() {
    if (!result) return;
    setLoading(true);
    try {
      // Colis maritime : relance de sa facture maritime (reste à payer en USD), sinon solde GNF du client
      if (maritime && result.facture) await relancerFacture(result.colis.corridor ?? 'GN', result.facture.id);
      else await relancerClient(result.client.id);
      notify.success(tr('Message de relance envoyé sur WhatsApp.'));
    } catch (err) {
      setError(extractErrorMessage(err));
      notify.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleDeblocage() {
    if (!result?.facture || !motifDeblocage.trim()) return;
    setLoading(true);
    try {
      await debloquerLivraison(result.facture.id, motifDeblocage);
      notify.success(tr("Livraison débloquée — motif tracé au journal d'audit."));
      const refreshed = await scanColis(result.colis.trackingId);
      setResult(refreshed);
      setShowDeblocageForm(false);
      setMotifDeblocage('');
    } catch (err) {
      setError(extractErrorMessage(err));
      notify.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleAvancerStatut(nextStatus: string) {
    if (!result) return;
    setUpdatingStatus(true);
    try {
      await updateColisStatus(result.colis.trackingId, nextStatus);
      notify.success(
        tr(
          'Statut mis à jour : « {0} ».',
          libelleStatutColis(nextStatus, result.colis.corridor, result.colis.transport),
        ),
      );
      const refreshed = await scanColis(result.colis.trackingId);
      setResult(refreshed);
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setUpdatingStatus(false);
    }
  }

  async function handleMarquerLivre() {
    if (!result) return;
    setLoading(true);
    try {
      await marquerColisLivre(result.colis.trackingId);
      notify.success(tr('Colis marqué comme livré.'));
      const refreshed = await scanColis(result.colis.trackingId);
      setResult(refreshed);
    } catch (err) {
      setError(extractErrorMessage(err));
      notify.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  const maritime = result?.colis.transport === 'MARITIME';
  // Colis maritime payé d'avance : il ne sort qu'une fois disponible à l'entrepôt
  const pasEncoreArrive = maritime && !['DISPONIBLE_ENTREPOT', 'LIVRE'].includes(result?.colis.status ?? '');
  const libelleStatut = (status: string) => libelleStatutColis(status, result?.colis.corridor, result?.colis.transport);

  return (
    <div className="space-y-4">
      {!scanning && !manualEntry && !result && (
        <div className="flex gap-2">
          <Button
            variant="cargo"
            fullWidth
            size="lg"
            onClick={() => {
              setResult(null);
              setError(null);
              setScanning(true);
            }}
          >
            <QrCode size={18} className="mr-2" />
            {tr('Scanner (QR Code)')}
          </Button>
          <Button
            variant="secondary"
            fullWidth
            size="lg"
            onClick={() => {
              setResult(null);
              setError(null);
              setManualEntry(true);
            }}
          >
            <Keyboard size={18} className="mr-2" />
            {tr('Saisir manuellement')}
          </Button>
        </div>
      )}

      {scanning && (
        <div className="space-y-3">
          <QrScanner active={scanning} onScan={handleScan} />
          <Button variant="secondary" fullWidth onClick={() => setScanning(false)}>
            {tr('Annuler')}
          </Button>
        </div>
      )}

      {manualEntry && (
        <form onSubmit={handleManualSubmit} noValidate className="space-y-3">
          <Input
            type="text"
            autoFocus
            label={tr('Numéro de suivi du colis')}
            placeholder={
              estCheminMaritime(window.location.pathname) ? tr('Ex : MAR-2026-00042') : tr('Ex : DSL-2026-00042')
            }
            value={manualTrackingId}
            error={vScan.erreurs.trackingId}
            onChange={(e) => {
              setManualTrackingId(e.target.value);
              vScan.effacer('trackingId');
            }}
          />
          <div className="flex gap-2">
            <Button type="submit" variant="cargo" fullWidth loading={loading}>
              {tr('Rechercher le colis')}
            </Button>
            <Button
              type="button"
              variant="secondary"
              fullWidth
              onClick={() => {
                setManualEntry(false);
                setManualTrackingId('');
              }}
            >
              {tr('Annuler')}
            </Button>
          </div>
        </form>
      )}

      {loading && <p className="text-center text-sm text-slate-400">{tr('Traitement en cours…')}</p>}

      {error && (
        <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 dark:bg-red-500/10 dark:border-red-500/30 dark:text-red-300">
          {error}
        </div>
      )}

      <AnimatePresence>
        {result && (
          <motion.div
            key={result.colis.trackingId}
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.2 }}
          >
            <Card className="p-5 space-y-4">
              <div className="text-center">
                <p className="text-xs text-slate-400">{tr('Colis')}</p>
                <p className="text-xl font-bold text-night-900 dark:text-slate-100">{result.colis.trackingId}</p>
                <p className="text-sm text-slate-500 dark:text-slate-400">{result.colis.description}</p>
                {/* Fiche complète : paiement, reçus, documents, message au client… */}
                <LienColis
                  trackingId={result.colis.trackingId}
                  className="mt-2 text-sm font-medium text-sky-700 hover:underline dark:text-sky-400"
                >
                  {tr('Ouvrir la fiche du colis (paiement, reçus, documents)')}
                </LienColis>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="bg-slate-50 dark:bg-night-700 rounded-lg p-3">
                  <p className="text-xs text-slate-400">{tr('Client')}</p>
                  <p className="font-medium text-night-900 dark:text-slate-100">{result.client.fullName}</p>
                  <p className="text-xs text-slate-400">{result.client.clientCode}</p>
                </div>
                {maritime ? (
                  <div className="bg-slate-50 dark:bg-night-700 rounded-lg p-3">
                    <p className="text-xs text-slate-400">{tr('Colis maritime · volume facturé')}</p>
                    <p className="font-medium text-night-900 dark:text-slate-100">
                      {Number(result.colis.volumeFactureM3 ?? 0).toLocaleString(LOCALE, { maximumFractionDigits: 3 })}{' '}
                      m³
                    </p>
                  </div>
                ) : (
                  <div className="bg-slate-50 dark:bg-night-700 rounded-lg p-3">
                    <p className="text-xs text-slate-400">{tr('Poids saisi en Chine (lecture seule)')}</p>
                    <p className="font-medium text-night-900 dark:text-slate-100">
                      {Number(result.colis.poidsReelKg) > 0 ? `${result.colis.poidsReelKg} kg` : tr('Non pesé')}
                    </p>
                  </div>
                )}
              </div>

              {/* Contrôle du poids : aérien seulement (un colis maritime est facturé au volume) */}
              {!maritime && (
                <div className="bg-slate-50 dark:bg-night-700 rounded-lg p-3 space-y-2">
                  <p className="text-xs text-slate-400">{tr('Poids constaté à Conakry (contrôle)')}</p>
                  {weightSignaled ? (
                    <p className="text-sm text-green-700 dark:text-emerald-300">{tr('Écart signalé et journalisé.')}</p>
                  ) : (
                    <div className="flex gap-2">
                      <Input
                        type="number"
                        step="0.01"
                        min="0.01"
                        placeholder={tr('Poids constaté (kg)')}
                        value={poidsGuinee}
                        onChange={(e) => setPoidsGuinee(e.target.value)}
                        className="flex-1"
                      />
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={!poidsGuinee}
                        loading={signalingWeight}
                        onClick={handleSignalerEcart}
                      >
                        {tr("Signaler l'écart")}
                      </Button>
                    </div>
                  )}
                </div>
              )}

              <div className="bg-slate-50 dark:bg-night-700 rounded-lg p-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-400">{tr('Statut du colis')}</p>
                  <p className="font-medium text-night-900 dark:text-slate-100">{libelleStatut(result.colis.status)}</p>
                </div>
                {user?.role !== 'Caissier' && STATUT_SUIVANT_GUINEE[result.colis.status] && (
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={updatingStatus}
                    onClick={() => handleAvancerStatut(STATUT_SUIVANT_GUINEE[result.colis.status]!)}
                  >
                    {trx('Passer à « {0} »', libelleStatut(STATUT_SUIVANT_GUINEE[result.colis.status]!))}
                  </Button>
                )}
              </div>

              {!result.livraisonAutorisee ? (
                <div className="rounded-lg p-4 text-center bg-red-50 border-2 border-red-400 dark:bg-red-500/10 dark:border-red-500/50">
                  <p className="font-bold text-red-700 dark:text-red-300 text-base">
                    {tr('⚠️ IMPAYÉ — LIVRAISON BLOQUÉE')}
                  </p>
                  {!maritime && result.client.outstandingBalance !== undefined && (
                    <p className="text-sm text-red-600 dark:text-red-400 mt-1">
                      {trx('Solde restant : {0} GNF', formatNumber(Number(result.client.outstandingBalance)))}
                    </p>
                  )}
                  {result.facture ? (
                    <p className="text-xs text-red-500 dark:text-red-400 mt-1">
                      {trx(
                        'Facture {0}{1} — {2}',
                        maritime ? 'maritime ' : '',
                        result.facture.factureNumber,
                        result.facture.status === 'PARTIEL' ? tr('paiement partiel') : tr('impayée'),
                      )}
                    </p>
                  ) : (
                    maritime && (
                      <p className="text-xs text-red-500 dark:text-red-400 mt-1">
                        {tr(
                          'Pas encore facturé : la facture est émise dès que le colis est entièrement réglé, ou quand il passe « disponible ». Encaissez depuis la fiche du colis.',
                        )}
                      </p>
                    )
                  )}

                  <div className="flex gap-2 mt-3">
                    <Button
                      variant="secondary"
                      size="sm"
                      className="flex-1 !bg-white dark:!bg-night-800 border border-red-300 dark:border-red-500/40 !text-red-700 dark:!text-red-300"
                      onClick={handleRelance}
                    >
                      {tr('Relancer sur WhatsApp')}
                    </Button>
                    {user?.role === 'Admin' && !maritime && (
                      <Button
                        variant="danger"
                        size="sm"
                        className="flex-1"
                        onClick={() => setShowDeblocageForm((v) => !v)}
                      >
                        {tr('Débloquer la livraison')}
                      </Button>
                    )}
                  </div>

                  {showDeblocageForm && (
                    <div className="mt-3 text-left space-y-2">
                      <Input
                        label={tr("Motif du déblocage (obligatoire, tracé à l'audit)")}
                        type="text"
                        value={motifDeblocage}
                        onChange={(e) => setMotifDeblocage(e.target.value)}
                        placeholder={tr('Motif du déblocage')}
                        className="border-red-300 dark:border-red-500/40"
                      />
                      <Button
                        variant="danger"
                        fullWidth
                        disabled={!motifDeblocage.trim()}
                        loading={loading}
                        onClick={handleDeblocage}
                      >
                        {tr('Confirmer le déblocage')}
                      </Button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-lg p-4 text-center bg-green-50 border border-green-200 dark:bg-emerald-500/10 dark:border-emerald-500/30">
                  <p className="font-semibold text-green-700 dark:text-emerald-300">
                    ✅ {result.paymentStatus === 'NON_FACTURE' ? tr('Pas encore facturé') : tr('Payé intégralement')}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                    {pasEncoreArrive
                      ? tr('Pas encore disponible à l’entrepôt : la sortie sera possible à son arrivée.')
                      : tr('Sortie / livraison autorisée.')}
                  </p>
                  {result.colis.status !== 'LIVRE' && !pasEncoreArrive && (
                    <Button
                      variant="cargo"
                      fullWidth
                      size="sm"
                      className="mt-3"
                      loading={loading}
                      onClick={handleMarquerLivre}
                    >
                      {tr('Marquer comme livré')}
                    </Button>
                  )}
                </div>
              )}

              <Button
                variant="secondary"
                fullWidth
                onClick={() => {
                  setResult(null);
                  setError(null);
                }}
              >
                {tr('Contrôler un autre colis')}
              </Button>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
