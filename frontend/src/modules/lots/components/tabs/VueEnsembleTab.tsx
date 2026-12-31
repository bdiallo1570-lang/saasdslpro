import { LOCALE, tr, trx } from '@/lib/i18n';
import { useState } from 'react';
import { motion } from 'framer-motion';
import { Wallet, PackageCheck, Receipt, TrendingUp, FileDown } from 'lucide-react';
import {
  Lot,
  LotStatus,
  libelleStatutLot,
  setLotFlightInfo,
  setEmbarquementMaritime,
  updateLotStatus,
  assignColisToLot,
} from '../../lots.api';
import { RentabiliteLot, downloadBilanPdf, formatMontantLot } from '../../rentabilite.api';
import { useEspace } from '@/layout/espaces';
import { Colis, dateReceptionEffective } from '@/modules/colis/colis.api';
import { LienColis } from '@/modules/colis/components/LienColis';
import { useAuth } from '@/context/AuthContext';
import { Card, Button, Badge, Input, StatCard, notify } from '@/ui';
import { formatNumber } from '@/lib/format';
import { z } from 'zod';
import { useValidation } from '@/lib/validation';
import { extractErrorMessage } from '@/lib/apiClient';

const STATUS_ORDER: LotStatus[] = [
  'EN_RECEPTION',
  'FERME',
  'ENVOLE',
  'ARRIVE',
  'EN_DEDOUANEMENT',
  'EN_ENTREPOT',
  'CLOTURE',
];

interface VueEnsembleTabProps {
  lot: Lot;
  rentabilite: RentabiliteLot | null;
  rentabiliteLoading: boolean;
  unassignedColis: Colis[];
  onRefresh: () => Promise<void>;
}

// Onglet "Vue d'ensemble" — informations de vol, progression statut, manifeste, assignation
// (sections déjà existantes) + barre de 4 KPI (CA facturé, Encaissé, Dépenses, Marge brute).
export function VueEnsembleTab({
  lot,
  rentabilite,
  rentabiliteLoading,
  unassignedColis,
  onRefresh,
}: VueEnsembleTabProps) {
  const { espace } = useEspace();
  const enGuinee = espace === 'GN';
  // Conteneur de l'onglet Maritime : embarquement (navire, BL…) au lieu du vol, volumes au lieu des poids
  const maritime = lot.transport === 'MARITIME';
  const mesure = (c: Colis) =>
    maritime
      ? `${Number(c.volumeFactureM3 ?? 0).toLocaleString(LOCALE, { maximumFractionDigits: 3 })} m³`
      : `${c.poidsReelKg} kg`;
  // Chiffres du lot dans sa devise (GNF en Guinée, devise du corridor ailleurs)
  const formatGnf = (value: number) => formatMontantLot(value, rentabilite?.devise);
  // Hors Guinée, « En entrepôt » devient « Prêt à livrer » (livraison à domicile) ; en mer pour un conteneur
  const libelleLot = (s: LotStatus) => libelleStatutLot(s, espace, lot.transport);
  const etapes = STATUS_ORDER;
  const { user } = useAuth();
  const [selectedColisIds, setSelectedColisIds] = useState<string[]>([]);
  const [flightNumber, setFlightNumber] = useState(lot.flightNumber ?? '');
  const [departureDate, setDepartureDate] = useState('');
  const [navire, setNavire] = useState(lot.navire ?? '');
  const [numeroConteneur, setNumeroConteneur] = useState(lot.numeroConteneur ?? '');
  const [numeroBl, setNumeroBl] = useState(lot.numeroBl ?? '');
  const [transitJours, setTransitJours] = useState('45');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exportingRapport, setExportingRapport] = useState(false);

  const currentIndex = etapes.indexOf(lot.status);
  const nextStatus = etapes[currentIndex + 1];
  const margeBrute = rentabilite?.resultats.margeBruteGnf ?? 0;

  async function handleAssign() {
    if (selectedColisIds.length === 0) return;
    setSaving(true);
    try {
      await assignColisToLot(lot.id, selectedColisIds);
      setSelectedColisIds([]);
      await onRefresh();
      notify.success(maritime ? tr('Colis mis dans le conteneur.') : tr('Colis assignés au lot avec succès.'));
    } finally {
      setSaving(false);
    }
  }

  const vVol = useValidation(
    z.object({
      flightNumber: z.string().trim().min(1, tr('Le numéro de vol est requis.')),
      departureDate: z.string().min(1, tr("La date d'embarquement est requise.")),
    }),
  );

  async function handleSetFlightInfo() {
    if (!vVol.valider({ flightNumber, departureDate })) return;
    setSaving(true);
    setError(null);
    try {
      await setLotFlightInfo(lot.id, flightNumber, new Date(departureDate).toISOString());
      await onRefresh();
      notify.success(tr('Informations de vol enregistrées.'));
    } catch {
      setError(tr("Impossible d'enregistrer les informations de vol."));
      notify.error(tr("Impossible d'enregistrer les informations de vol."));
    } finally {
      setSaving(false);
    }
  }

  const vMer = useValidation(
    z.object({
      navire: z.string().trim().min(2, tr('Le nom du navire est requis.')),
      numeroConteneur: z.string().trim().min(4, tr('Le numéro de conteneur est requis.')),
      departureDate: z.string().min(1, tr('La date de départ est requise.')),
      transitJours: z.string().refine((v) => {
        const n = Number(v);
        return Number.isInteger(n) && n > 0 && n <= 120;
      }, tr('Durée en jours, de 1 à 120.')),
    }),
  );

  async function handleEmbarquement() {
    if (!vMer.valider({ navire, numeroConteneur, departureDate, transitJours })) return;
    setSaving(true);
    setError(null);
    try {
      await setEmbarquementMaritime(lot.id, {
        navire: navire.trim(),
        numeroConteneur: numeroConteneur.trim(),
        numeroBl: numeroBl.trim() || undefined,
        departureDate: new Date(departureDate).toISOString(),
        transitJours: Number(transitJours),
      });
      await onRefresh();
      notify.success(tr('Embarquement enregistré : le conteneur est en mer.'));
    } catch (err) {
      const message = extractErrorMessage(err);
      setError(message);
      notify.error(message);
    } finally {
      setSaving(false);
    }
  }

  async function handleAdvanceStatus(next: LotStatus) {
    setSaving(true);
    try {
      const { avertissement } = await updateLotStatus(lot.id, next);
      await onRefresh();
      if (avertissement) notify.error(avertissement);
      notify.success(tr('Statut du lot mis à jour : « {0} ».', libelleLot(next)));
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleExportRapport() {
    setExportingRapport(true);
    try {
      await downloadBilanPdf(lot.id, lot.lotNumber);
    } finally {
      setExportingRapport(false);
    }
  }

  return (
    <div className="space-y-6">
      {!maritime && (user?.role === 'Admin' || user?.role === (enGuinee ? 'Agent Guinée' : 'Agent destination')) && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label={tr('CA facturé')}
              value={rentabilite?.revenus.caFactureGnf ?? 0}
              formatter={formatGnf}
              tone="sky"
              icon={<Receipt size={18} />}
              loading={rentabiliteLoading}
            />
            <StatCard
              label={tr('Encaissé')}
              value={rentabilite?.revenus.encaissementsGnf ?? 0}
              formatter={formatGnf}
              tone="green"
              icon={<Wallet size={18} />}
              loading={rentabiliteLoading}
            />
            <StatCard
              label={tr('Dépenses')}
              value={rentabilite?.depenses.totalGnf ?? 0}
              formatter={formatGnf}
              tone="cargo"
              icon={<PackageCheck size={18} />}
              loading={rentabiliteLoading}
            />
            <StatCard
              label={tr('Marge brute')}
              value={margeBrute}
              formatter={formatGnf}
              tone={margeBrute >= 0 ? 'green' : 'red'}
              icon={<TrendingUp size={18} />}
              loading={rentabiliteLoading}
            />
          </div>
        </motion.div>
      )}

      {/* Rapport PDF : lots de tous les espaces et conteneurs maritimes */}
      {(user?.role === 'Admin' || user?.role === (enGuinee ? 'Agent Guinée' : 'Agent destination')) && (
        <div className="-mt-3">
          <Button variant="secondary" size="sm" loading={exportingRapport} onClick={handleExportRapport}>
            <FileDown size={14} className="mr-1.5" />
            {maritime ? tr('Télécharger le rapport du conteneur (PDF)') : tr('Télécharger le rapport du lot (PDF)')}
          </Button>
        </div>
      )}

      {maritime ? (
        <Card className="p-5">
          <h2 className="font-medium text-night-800 dark:text-slate-100 mb-3">{tr('Embarquement')}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label={tr('Navire')}
              type="text"
              value={navire}
              error={vMer.erreurs.navire}
              placeholder={tr('Ex : MSC Aurora')}
              onChange={(e) => {
                setNavire(e.target.value);
                vMer.effacer('navire');
              }}
            />
            <Input
              label={tr('N° de conteneur')}
              type="text"
              value={numeroConteneur}
              error={vMer.erreurs.numeroConteneur}
              placeholder={tr('Ex : MSCU1234567')}
              onChange={(e) => {
                setNumeroConteneur(e.target.value.toUpperCase());
                vMer.effacer('numeroConteneur');
              }}
            />
            <Input
              label={tr('N° de connaissement (BL, optionnel)')}
              type="text"
              value={numeroBl}
              onChange={(e) => setNumeroBl(e.target.value.toUpperCase())}
            />
            <Input
              label={tr('Date de départ')}
              type="datetime-local"
              value={departureDate}
              error={vMer.erreurs.departureDate}
              onChange={(e) => {
                setDepartureDate(e.target.value);
                vMer.effacer('departureDate');
              }}
            />
            <Input
              label={tr('Durée de traversée (jours)')}
              type="number"
              min="1"
              max="120"
              value={transitJours}
              error={vMer.erreurs.transitJours}
              onChange={(e) => {
                setTransitJours(e.target.value);
                vMer.effacer('transitJours');
              }}
            />
            <div className="flex items-end">
              <Button variant="primary" loading={saving} disabled={saving} onClick={handleEmbarquement} fullWidth>
                {tr('Enregistrer')}
              </Button>
            </div>
          </div>
          {error && <p className="text-sm text-red-500 mt-2">{error}</p>}
          {lot.estimatedArrival && (
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-3">
              {tr('Arrivée estimée au port :')}{' '}
              <span className="font-medium text-night-700 dark:text-slate-200">
                {new Date(lot.estimatedArrival).toLocaleDateString(LOCALE, {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
              </span>
            </p>
          )}
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
            {trx(
              "À l'étape « {0} », chaque client reçoit sa facture maritime (fret au m³, dédouanement inclus).",
              libelleLot('EN_ENTREPOT'),
            )}
          </p>
        </Card>
      ) : (
        <Card className="p-5">
          <h2 className="font-medium text-night-800 dark:text-slate-100 mb-3">{tr('Informations de vol')}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label={tr('Numéro de vol')}
              type="text"
              value={flightNumber}
              error={vVol.erreurs.flightNumber}
              onChange={(e) => {
                setFlightNumber(e.target.value);
                vVol.effacer('flightNumber');
              }}
            />
            <Input
              label={tr("Date d'embarquement")}
              type="datetime-local"
              value={departureDate}
              error={vVol.erreurs.departureDate}
              onChange={(e) => {
                setDepartureDate(e.target.value);
                vVol.effacer('departureDate');
              }}
            />
            <div className="flex items-end">
              <Button variant="primary" loading={saving} disabled={saving} onClick={handleSetFlightInfo} fullWidth>
                {tr('Enregistrer')}
              </Button>
            </div>
          </div>
          {error && <p className="text-sm text-red-500 mt-2">{error}</p>}
          {lot.estimatedArrival && (
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-3">
              {tr('ETA Conakry estimée :')}{' '}
              <span className="font-medium text-night-700 dark:text-slate-200">
                {new Date(lot.estimatedArrival).toLocaleString(LOCALE)}
              </span>
            </p>
          )}
          {user?.role === 'Admin' && lot.tauxVersGnfFige && (
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              {tr('Taux figé de ce lot :')}{' '}
              <span className="font-medium text-night-700 dark:text-slate-200">
                1 {lot.tauxDeviseOrigine} = {formatNumber(Number(lot.tauxVersGnfFige))} GNF
              </span>
            </p>
          )}
        </Card>
      )}

      <Card className="p-5">
        <h2 className="font-medium text-night-800 dark:text-slate-100 mb-3">
          {maritime ? tr('Statut du conteneur') : tr('Statut du lot')}
        </h2>
        <div className="flex flex-wrap gap-2">
          {etapes.map((s, idx) => (
            <motion.div key={s} layout transition={{ duration: 0.25 }}>
              <Badge tone={idx <= currentIndex ? 'sky' : 'slate'}>{libelleLot(s)}</Badge>
            </motion.div>
          ))}
        </div>
        {nextStatus && (
          <Button
            variant="cargo"
            loading={saving}
            disabled={saving}
            onClick={() => handleAdvanceStatus(nextStatus)}
            className="mt-4"
          >
            {trx('Passer à « {0} »', libelleLot(nextStatus))}
          </Button>
        )}
      </Card>

      <Card className="p-5">
        <h2 className="font-medium text-night-800 dark:text-slate-100 mb-3">
          {maritime ? tr('Colis du conteneur') : tr('Colis du manifeste')} ({lot.colis?.length ?? 0})
        </h2>
        {lot.colis && lot.colis.length > 0 ? (
          <div className="divide-y divide-slate-100 dark:divide-night-700">
            {lot.colis.map((c) => (
              <div key={c.id} className="py-2 flex justify-between text-sm">
                <span className="text-night-800 dark:text-slate-200">
                  <LienColis trackingId={c.trackingId} /> — {c.client.fullName}
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  {mesure(c)} ·{' '}
                  {new Date(dateReceptionEffective(c)).toLocaleDateString(LOCALE, {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                  })}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {maritime ? tr('Aucun colis dans ce conteneur.') : tr('Aucun colis assigné à ce lot.')}
          </p>
        )}
      </Card>

      <Card className="p-5">
        <h2 className="font-medium text-night-800 dark:text-slate-100 mb-3">
          {maritime ? tr('Mettre des colis maritimes en conteneur') : tr('Assigner des colis en attente')}
        </h2>
        {unassignedColis.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">{tr("Aucun colis en attente d'assignation.")}</p>
        ) : (
          <>
            <div className="divide-y divide-slate-100 dark:divide-night-700 max-h-64 overflow-y-auto mb-3">
              {unassignedColis.map((c) => (
                <label
                  key={c.id}
                  className="flex items-center gap-3 py-2 px-1 text-sm cursor-pointer hover:bg-slate-50 dark:hover:bg-night-700/50 rounded-md"
                >
                  <input
                    type="checkbox"
                    checked={selectedColisIds.includes(c.id)}
                    onChange={(e) =>
                      setSelectedColisIds((prev) =>
                        e.target.checked ? [...prev, c.id] : prev.filter((x) => x !== c.id),
                      )
                    }
                    className="rounded border-slate-300 text-sky-500 focus:ring-sky-400 dark:border-night-600 dark:bg-night-700"
                  />
                  <span className="text-night-800 dark:text-slate-200">
                    <LienColis trackingId={c.trackingId} /> — {c.client.fullName} ({mesure(c)})
                  </span>
                </label>
              ))}
            </div>
            <Button
              variant="primary"
              loading={saving}
              disabled={saving || selectedColisIds.length === 0}
              onClick={handleAssign}
            >
              {maritime ? tr('Mettre en conteneur') : tr('Assigner au lot')} ({selectedColisIds.length})
            </Button>
          </>
        )}
      </Card>
    </div>
  );
}
