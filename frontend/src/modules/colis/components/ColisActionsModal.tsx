import { LOCALE, tr, trx } from '@/lib/i18n';
import { useState, useEffect, useCallback, FormEvent } from 'react';
import { CreditCard, Receipt, Truck, Scale, DollarSign, AlertTriangle } from 'lucide-react';
import {
  Colis,
  updateColisStatus,
  updateColisPrice,
  getColisByTrackingId,
  scanColis,
  marquerColisLivre,
  reportWeightDiscrepancy,
  ScanResult,
  dateReceptionEffective,
} from '../colis.api';
import {
  createPaiementColis,
  listPaiementsForColis,
  downloadRecuPaiement,
  Paiement,
  ModePaiement,
  MODE_PAIEMENT_LABELS,
  STATUT_PAIEMENT_LABELS,
} from '@/modules/lots/paiementsLot.api';
import { debloquerLivraison } from '@/modules/factures/factures.api';
import { RelancerWhatsAppButton } from '@/modules/paiements/components/RelancerWhatsAppButton';
import { libelleStatutColis } from '@/modules/landing/trackingLabels';
import { extractErrorMessage } from '@/lib/apiClient';
import { hasPermission } from '@/lib/permissions';
import { useAuth } from '@/context/AuthContext';
import { Modal, Tabs, Button, Input, Select, Badge, notify } from '@/ui';
import { SendToClientButton } from '@/modules/documents/SendToClientButton';
import { formatNumber } from '@/lib/format';
import { ROLE_NAMES } from '@/lib/roles';
import { ModifierColisForm } from './ModifierColisForm';
import { ModifierColisMaritimeForm } from './ModifierColisMaritimeForm';
import { HistoriqueColis } from './HistoriqueColis';
import { ReglementColis } from '@/modules/corridors/ReglementColis';
import { DocumentsColis } from './DocumentsColis';
import { cheminLotDuColis, corridorDuColis } from '../colisVoie';
import { z } from 'zod';
import { nombrePositif, useValidation } from '@/lib/validation';

const STATUT_TONE: Record<string, 'red' | 'amber' | 'green' | 'sky'> = {
  IMPAYE: 'red',
  PARTIEL: 'amber',
  SOLDE: 'green',
  TROP_PERCU: 'sky',
};

// Séquence unique et complète des statuts modifiables manuellement — reflète exactement
// STATUTS_MODIFIABLES_MANUELLEMENT côté backend (colis.service.ts::updateColisStatus). LIVRE
// n'en fait pas partie côté serveur (verrou paiement dédié via marquerColisLivre) mais est
// ajouté ici en dernière position pour piloter l'affichage du bouton "suivant" dans l'UI.
const SEQUENCE_STATUTS = [
  'ENREGISTRE',
  'ASSIGNE_LOT',
  'ENVOLE',
  'ARRIVE',
  'EN_DEDOUANEMENT',
  'DISPONIBLE_ENTREPOT',
  'LIVRE',
] as const;

// Hors Guinée, la suite du voyage (en livraison, livré) se fait depuis la page Livraisons
function prochainStatut(status: string, corridor?: string | null): string | undefined {
  const index = SEQUENCE_STATUTS.indexOf(status as (typeof SEQUENCE_STATUTS)[number]);
  if (index === -1 || index === SEQUENCE_STATUTS.length - 1) return undefined;
  if (corridor && corridor !== 'GN' && status === 'DISPONIBLE_ENTREPOT') return undefined;
  return SEQUENCE_STATUTS[index + 1];
}

const today = () => new Date().toISOString().slice(0, 10);
const volume = (v?: string | null) => Number(v ?? 0).toLocaleString(LOCALE, { maximumFractionDigits: 3 });

// Mêmes règles que le serveur (backend paiements.schema.ts, colis.schema.ts) ; la date d'un
// paiement ne peut en plus pas être dans le futur (un paiement est enregistré une fois reçu)
const schemaPaiement = z.object({
  montant: nombrePositif(tr('Le montant doit être supérieur à 0.')),
  datePaiement: z
    .string()
    .min(1, tr('La date du paiement est requise.'))
    .refine((d) => d <= today(), tr('La date du paiement ne peut pas être dans le futur.')),
});
const schemaPrix = z.object({
  nouveauPrix: nombrePositif(tr('Le montant doit être supérieur à 0.')),
  motifPrix: z.string().trim().min(3, tr('Un motif est requis pour justifier la modification du prix.')),
});
const schemaEcart = z.object({
  poidsGuinee: nombrePositif(tr('Le poids constaté doit être supérieur à 0.')),
});

interface ColisActionsModalProps {
  colis: Colis | null;
  onClose: () => void;
  onUpdated?: (colis: Colis) => void;
  // Onglet affiché à l'ouverture (ex. 'modifier' depuis la liste « Colis enregistrés »)
  ongletInitial?: string;
}

// Correction des informations saisies : mêmes rôles que la route PATCH /colis/:trackingId
const ROLES_MODIFICATION: string[] = [ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_CHINE];

// Panneau d'actions centralisé pour un colis — point unique de vérité pour toute action liée à
// un colis (page Colis, onglet Colis d'un lot, Lots à régler, panneau Client). Regroupe : infos,
// prix, paiement, reçu, écart de poids, statut/livraison, message client. Chaque onglet n'est
// construit que si le rôle connecté a la permission correspondante (frontend/src/lib/permissions.ts,
// miroir du backend — la vérification faisant autorité reste toujours côté serveur).
export function ColisActionsModal({ colis: colisProp, onClose, onUpdated, ongletInitial }: ColisActionsModalProps) {
  const { user } = useAuth();
  const role = user?.role;
  const [tab, setTab] = useState('infos');

  // Reflète colisProp à l'ouverture, mais se met à jour localement après chaque action (paiement,
  // prix, statut) — sans ça, le panneau resterait figé sur l'état d'origine tant qu'il reste
  // ouvert, même après une action réussie.
  const [colisActuel, setColisActuel] = useState<Colis | null>(colisProp);
  const colis = colisActuel ?? colisProp;

  const [historique, setHistorique] = useState<Paiement[]>([]);
  const [loadingHistorique, setLoadingHistorique] = useState(false);

  const [montant, setMontant] = useState('');
  const [currency, setCurrency] = useState('GNF');
  const [tauxVersGnf, setTauxVersGnf] = useState('');
  const [method, setMethod] = useState<ModePaiement>('ESPECES');
  const [reference, setReference] = useState('');
  const [datePaiement, setDatePaiement] = useState(today());
  const [commentaire, setCommentaire] = useState('');
  const [submittingPaiement, setSubmittingPaiement] = useState(false);

  const [nouveauPrix, setNouveauPrix] = useState('');
  const [motifPrix, setMotifPrix] = useState('');
  const [submittingPrix, setSubmittingPrix] = useState(false);

  const [poidsGuinee, setPoidsGuinee] = useState('');
  const [signalingWeight, setSignalingWeight] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const vPaiement = useValidation(schemaPaiement);
  const vPrix = useValidation(schemaPrix);
  const vEcart = useValidation(schemaEcart);

  // Incrémenté après une modification : recharge l'historique et réinitialise le formulaire
  const [versionModif, setVersionModif] = useState(0);
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [loadingScan, setLoadingScan] = useState(false);
  const [motifDeblocage, setMotifDeblocage] = useState('');
  const [showDeblocageForm, setShowDeblocageForm] = useState(false);

  const refreshHistorique = useCallback(async () => {
    if (!colis) return;
    setLoadingHistorique(true);
    try {
      setHistorique(await listPaiementsForColis(colis.id));
    } finally {
      setLoadingHistorique(false);
    }
  }, [colis]);

  // Le blocage de livraison (impayé) n'est renvoyé que par scanColis, pas par getColisByTrackingId
  // — appelé seulement quand l'onglet Statut est actif et pertinent, pour ne pas alourdir
  // inutilement les autres onglets d'une requête supplémentaire.
  const refreshScanResult = useCallback(async () => {
    if (!colis) return;
    setLoadingScan(true);
    try {
      setScanResult(await scanColis(colis.trackingId));
    } catch {
      setScanResult(null);
    } finally {
      setLoadingScan(false);
    }
  }, [colis]);

  useEffect(() => {
    // colisProp passe à null à la fermeture (onClose met selectedColis à null côté parent) —
    // sans ce cas, colisActuel garderait la dernière valeur non-null pour toujours (le composant
    // reste monté en permanence), donc `colis = colisActuel ?? colisProp` ne redeviendrait
    // jamais null et la modal resterait ouverte indéfiniment après le premier colis ouvert.
    if (!colisProp) {
      setColisActuel(null);
      return;
    }
    setColisActuel(colisProp);
    setTab(ongletInitial ?? 'infos');
    setMontant(colisProp.resteAPayerGnf !== undefined ? String(Math.round(colisProp.resteAPayerGnf)) : '');
    setCurrency('GNF');
    setTauxVersGnf('');
    setMethod('ESPECES');
    setReference('');
    setDatePaiement(today());
    setCommentaire('');
    setNouveauPrix(colisProp.montantEstime ?? '');
    setMotifPrix('');
    setPoidsGuinee('');
    setMotifDeblocage('');
    setShowDeblocageForm(false);
    setScanResult(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- l'onglet initial ne s'applique qu'à l'ouverture
  }, [colisProp]);

  useEffect(() => {
    refreshHistorique();
  }, [refreshHistorique]);

  useEffect(() => {
    if (tab === 'statut') refreshScanResult();
  }, [tab, refreshScanResult]);

  if (!colis) return null;

  // Recharge le colis complet depuis le serveur et met à jour l'état local — appelé après
  // chaque action qui change dû/payé/prix/statut, pour que le panneau reste cohérent avec la
  // base sans devoir fermer/rouvrir la modal.
  async function refreshColis() {
    if (!colis) return;
    try {
      const updated = await getColisByTrackingId(colis.trackingId);
      setColisActuel(updated);
      onUpdated?.(updated);
    } catch {
      // Le rafraîchissement est un confort d'affichage — une erreur ici ne doit pas
      // masquer le succès de l'action qui vient d'avoir lieu.
    }
  }

  async function handlePaiementSubmit(e: FormEvent) {
    e.preventDefault();
    if (!colis || !colis.lotId) return;
    if (!vPaiement.valider({ montant, datePaiement })) return;
    // Garde anti double-soumission : le bouton est désactivé pendant l'envoi, mais une
    // resoumission du <form> (ex. touche Entrée pressée deux fois très vite) contourne le
    // disabled du bouton — on bloque donc aussi ici, sur l'état lui-même.
    if (submittingPaiement) return;
    setSubmittingPaiement(true);
    try {
      const { avertissement } = await createPaiementColis(colis.lotId, {
        colisId: colis.id,
        montant: Number(montant),
        currency,
        tauxVersGnf: currency === 'GNF' ? undefined : Number(tauxVersGnf),
        method,
        reference: reference || undefined,
        datePaiement,
        commentaire: commentaire || undefined,
      });
      notify.success(tr('Paiement enregistré.'));
      if (avertissement) notify.error(avertissement);
      await refreshHistorique();
      await refreshColis();
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setSubmittingPaiement(false);
    }
  }

  async function handlePrixSubmit() {
    if (!colis) return;
    if (!vPrix.valider({ nouveauPrix, motifPrix })) return;
    setSubmittingPrix(true);
    try {
      await updateColisPrice(colis.trackingId, Number(nouveauPrix), motifPrix.trim());
      notify.success(tr('Prix mis à jour.'));
      setMotifPrix('');
      await refreshColis();
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setSubmittingPrix(false);
    }
  }

  async function handleSignalerEcart() {
    if (!colis) return;
    if (!vEcart.valider({ poidsGuinee })) return;
    setSignalingWeight(true);
    try {
      const discrepancy = await reportWeightDiscrepancy(colis.trackingId, Number(poidsGuinee));
      notify.success(
        discrepancy.depasseSeuil
          ? tr("Écart signalé — au-delà du seuil, une alerte a été envoyée à l'Admin.")
          : tr('Écart signalé et journalisé (sous le seuil, aucune alerte nécessaire).'),
      );
      setPoidsGuinee('');
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setSignalingWeight(false);
    }
  }

  async function handleAvancerStatut(nextStatus: string) {
    if (!colis) return;
    setUpdatingStatus(true);
    try {
      await updateColisStatus(colis.trackingId, nextStatus);
      notify.success(
        tr('Statut mis à jour : « {0} ».', libelleStatutColis(nextStatus, colis.corridor, colis.transport)),
      );
      await refreshColis();
      await refreshScanResult();
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setUpdatingStatus(false);
    }
  }

  async function handleMarquerLivre() {
    if (!colis) return;
    setUpdatingStatus(true);
    try {
      await marquerColisLivre(colis.trackingId);
      notify.success(tr('Colis marqué comme livré.'));
      await refreshColis();
      await refreshScanResult();
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setUpdatingStatus(false);
    }
  }

  async function handleDeblocage() {
    if (!scanResult?.facture || !motifDeblocage.trim()) return;
    setUpdatingStatus(true);
    try {
      await debloquerLivraison(scanResult.facture.id, motifDeblocage);
      notify.success(tr("Livraison débloquée — motif tracé au journal d'audit."));
      setShowDeblocageForm(false);
      setMotifDeblocage('');
      await refreshColis();
      await refreshScanResult();
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setUpdatingStatus(false);
    }
  }

  const peutLirePrix = hasPermission(role, 'colis:read_pricing');
  const peutModifierPrix = hasPermission(role, 'colis:write_pricing');
  const peutPayer = hasPermission(role, 'paiements:write');
  const peutSignalerEcart = hasPermission(role, 'colis:report_weight_discrepancy');
  const peutChangerStatut = hasPermission(role, 'colis:update_status');
  const peutDebloquer = hasPermission(role, 'livraison:deblocage_force');
  const peutMessager = hasPermission(role, 'whatsapp:send');
  // Le backend verrouille le prix dès qu'un paiement existe, quel que soit le statut résultant
  // (PARTIEL, SOLDE, ou TROP_PERCU si le client a payé plus que dû) — seul IMPAYE (aucun
  // paiement) ou l'absence de facture laissent le prix modifiable.
  const prixVerrouille =
    colis.statutPaiement === 'PARTIEL' || colis.statutPaiement === 'SOLDE' || colis.statutPaiement === 'TROP_PERCU';

  const peutVoirDocuments = hasPermission(role, 'factures:read');
  // Corridors Europe, États-Unis, Canada : règlement sur la facture du corridor (acomptes dès la
  // réception, à Guangzhou compris), avec ses propres reçus ; pas de reçu ni de documents Guinée
  const corridorColis = corridorDuColis(colis);
  // Guinée (colis maritimes) : l'Agent Guinée et le caissier encaissent aussi, comme en caisse
  const encaisseurs: string[] =
    corridorColis === 'GN'
      ? [ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_CHINE, ROLE_NAMES.AGENT_GUINEE, ROLE_NAMES.CAISSIER]
      : [ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_CHINE, ROLE_NAMES.AGENT_DESTINATION];
  const peutEncaisserCorridor = !!role && encaisseurs.includes(role);
  const ongletPaiement = corridorColis ? peutEncaisserCorridor : peutPayer;

  const tabs = [
    { key: 'infos', label: tr('Infos') },
    ...(peutModifierPrix ? [{ key: 'prix', label: tr('Prix') }] : []),
    ...(ongletPaiement ? [{ key: 'paiement', label: tr('Paiement') }] : []),
    ...(peutPayer && !corridorColis ? [{ key: 'recu', label: tr('Reçu') }] : []),
    // Écart de poids : pesée Chine → Guinée de l'aérien (un colis maritime est facturé au volume)
    ...(peutSignalerEcart && colis.transport !== 'MARITIME' ? [{ key: 'ecart', label: tr('Écart de poids') }] : []),
    ...(peutChangerStatut ? [{ key: 'statut', label: tr('Statut') }] : []),
    // Documents pour tous : étiquette, facture, reçus, bon de sortie (selon les droits)
    { key: 'documents', label: tr('Documents') },
    ...(peutMessager ? [{ key: 'message', label: tr('Message client') }] : []),
    ...(role && ROLES_MODIFICATION.includes(role) ? [{ key: 'modifier', label: tr('Modifier') }] : []),
    { key: 'historique', label: tr('Historique') },
  ];

  const suivant = prochainStatut(colis.status, colis.corridor);

  return (
    <Modal open={!!colis} onClose={onClose} title={colis.trackingId} maxWidthClassName="max-w-lg">
      <div className="mb-4">
        <p className="font-medium text-night-800 dark:text-slate-100">{colis.client.fullName}</p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {trx(
            '{0} · {1}{2}{3}Reçu le {4}',
            colis.description,
            colis.transport === 'MARITIME' ? `${volume(colis.volumeFactureM3)} m³ · ` : '',
            (colis.nombrePieces ?? 1) > 1 ? tr('{0} pièces ·', colis.nombrePieces) + ' ' : '',
            Number(colis.poidsReelKg) > 0 ? `${colis.poidsReelKg} kg · ` : '',
            new Date(dateReceptionEffective(colis)).toLocaleDateString(LOCALE),
          )}
        </p>
        <div className="flex items-center gap-2 mt-2">
          <Badge tone="slate">{libelleStatutColis(colis.status, colis.corridor, colis.transport)}</Badge>
          {colis.statutPaiement && (
            <Badge tone={STATUT_TONE[colis.statutPaiement]}>{STATUT_PAIEMENT_LABELS[colis.statutPaiement]}</Badge>
          )}
        </div>
      </div>

      <Tabs tabs={tabs} active={tab} onChange={setTab} />

      {tab === 'infos' && (
        <div className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-slate-50 dark:bg-night-700 p-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">{tr('Client')}</p>
              <p className="font-medium text-night-900 dark:text-slate-100">{colis.client.fullName}</p>
              {colis.client.clientCode && (
                <p className="text-xs text-slate-500 dark:text-slate-400">{colis.client.clientCode}</p>
              )}
            </div>
            {colis.transport === 'MARITIME' ? (
              <div className="rounded-lg bg-slate-50 dark:bg-night-700 p-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">{tr('CBM facturé')}</p>
                <p className="font-medium text-night-900 dark:text-slate-100">{volume(colis.volumeFactureM3)} m³</p>
                {colis.volumeM3 && Number(colis.volumeM3) !== Number(colis.volumeFactureM3) && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {trx('CBM du colis : {0} m³ (minimum appliqué)', volume(colis.volumeM3))}
                  </p>
                )}
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {trx(
                    '{0} pièce{1}{2}',
                    colis.nombrePieces ?? 1,
                    (colis.nombrePieces ?? 1) > 1 ? 's' : '',
                    colis.longueurCm && colis.largeurCm && colis.hauteurCm
                      ? ' ' +
                          tr(
                            'de {0} × {1} × {2} cm',
                            Number(colis.longueurCm),
                            Number(colis.largeurCm),
                            Number(colis.hauteurCm),
                          )
                      : '',
                  )}
                </p>
              </div>
            ) : (
              <div className="rounded-lg bg-slate-50 dark:bg-night-700 p-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">{tr('Poids réel')}</p>
                <p className="font-medium text-night-900 dark:text-slate-100">{colis.poidsReelKg} kg</p>
              </div>
            )}
          </div>
          {peutLirePrix && colis.montantEstime !== undefined && (
            <div className="rounded-lg bg-slate-50 dark:bg-night-700 p-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">{tr('Montant estimé')}</p>
              <p className="font-semibold text-night-900 dark:text-slate-100">
                {formatNumber(Number(colis.montantEstime))} {colis.currency}
              </p>
            </div>
          )}
          {colis.lotId ? (
            <a href={cheminLotDuColis(colis)} className="text-sky-600 dark:text-sky-400 hover:underline text-xs">
              {colis.transport === 'MARITIME' ? tr('Voir le conteneur de ce colis →') : tr('Voir le lot de ce colis →')}
            </a>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {colis.transport === 'MARITIME'
                ? tr("Ce colis n'est pas encore mis en conteneur.")
                : tr("Ce colis n'est pas encore assigné à un lot.")}
            </p>
          )}
        </div>
      )}

      {tab === 'prix' && (
        <div className="space-y-4">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {tr('Prix actuel :')}{' '}
            <span className="font-semibold text-night-900 dark:text-slate-100">
              {colis.montantEstime ? formatNumber(Number(colis.montantEstime)) : '—'} {colis.currency}
            </span>
          </p>
          {prixVerrouille ? (
            <p className="text-sm text-amber-600 dark:text-amber-400">
              {tr('Prix verrouillé — un paiement a déjà été enregistré sur ce colis.')}
            </p>
          ) : (
            <>
              <Input
                label={tr('Nouveau montant ({0})', colis.currency ?? 'GNF')}
                type="number"
                min="1"
                value={nouveauPrix}
                error={vPrix.erreurs.nouveauPrix}
                onChange={(e) => {
                  setNouveauPrix(e.target.value);
                  vPrix.effacer('nouveauPrix');
                }}
              />
              <Input
                label={tr("Motif (obligatoire, tracé au journal d'audit)")}
                type="text"
                value={motifPrix}
                error={vPrix.erreurs.motifPrix}
                onChange={(e) => {
                  setMotifPrix(e.target.value);
                  vPrix.effacer('motifPrix');
                }}
                placeholder={tr('Ex : correction erreur de saisie, renégociation client')}
              />
              <Button variant="cargo" fullWidth size="lg" loading={submittingPrix} onClick={handlePrixSubmit}>
                <DollarSign size={16} className="mr-2" />
                {tr('Confirmer la modification')}
              </Button>
            </>
          )}
        </div>
      )}

      {tab === 'paiement' && corridorColis && (
        <ReglementColis key={colis.id} corridor={corridorColis} colisId={colis.id} onPaid={() => onUpdated?.(colis)} />
      )}

      {tab === 'paiement' && !corridorColis && (
        <div className="space-y-4">
          <div className="rounded-lg bg-slate-50 dark:bg-night-700 p-3 text-sm tabular-nums">
            {trx(
              'Dû : {0} · Payé : {1} · Reste : {2}',
              colis.montantDuGnf !== undefined ? formatNumber(Math.round(colis.montantDuGnf)) : '—',
              colis.montantPayeGnf !== undefined ? formatNumber(Math.round(colis.montantPayeGnf)) : '—',
              colis.resteAPayerGnf !== undefined ? formatNumber(Math.round(colis.resteAPayerGnf)) : '—',
            )}
          </div>

          {!colis.lotId ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {tr("Ce colis n'est pas encore assigné à un lot — aucun paiement possible pour le moment.")}
            </p>
          ) : colis.statutPaiement === 'SOLDE' || colis.statutPaiement === 'TROP_PERCU' ? (
            <p className="text-sm text-emerald-600 dark:text-emerald-400">
              {tr("Ce colis est déjà soldé — aucun nouveau paiement n'est nécessaire.")}
            </p>
          ) : (
            <form onSubmit={handlePaiementSubmit} noValidate className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label={tr('Montant')}
                  type="number"
                  inputMode="numeric"
                  min="0.01"
                  step="0.01"
                  required
                  value={montant}
                  error={vPaiement.erreurs.montant}
                  onChange={(e) => {
                    setMontant(e.target.value);
                    vPaiement.effacer('montant');
                  }}
                />
                <Select label={tr('Devise')} value={currency} onChange={(e) => setCurrency(e.target.value)}>
                  <option value="GNF">GNF</option>
                </Select>
              </div>
              {currency !== 'GNF' && (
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
              )}
              {colis.resteAPayerGnf !== undefined &&
                Number(montant) > colis.resteAPayerGnf &&
                colis.resteAPayerGnf > 0 && (
                  <p className="text-xs text-amber-600 dark:text-amber-400">
                    {tr("Le montant saisi dépasse le reste à payer — l'excédent sera enregistré comme trop-perçu.")}
                  </p>
                )}
              <Select
                label={tr('Mode de paiement')}
                value={method}
                onChange={(e) => setMethod(e.target.value as ModePaiement)}
              >
                {Object.entries(MODE_PAIEMENT_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
              <Input
                label={tr('Référence (optionnel)')}
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
              <Input
                label={tr('Date')}
                type="date"
                required
                max={today()}
                value={datePaiement}
                error={vPaiement.erreurs.datePaiement}
                onChange={(e) => {
                  setDatePaiement(e.target.value);
                  vPaiement.effacer('datePaiement');
                }}
              />
              <Input
                label={tr('Commentaire (optionnel)')}
                type="text"
                value={commentaire}
                onChange={(e) => setCommentaire(e.target.value)}
              />
              <Button type="submit" variant="cargo" fullWidth size="lg" loading={submittingPaiement}>
                <CreditCard size={16} className="mr-2" />
                {tr('Enregistrer le paiement')}
              </Button>
            </form>
          )}
        </div>
      )}

      {tab === 'recu' && (
        <div className="space-y-3">
          {loadingHistorique ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">{tr('Chargement…')}</p>
          ) : historique.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {tr(
                'Aucun paiement enregistré pour ce colis — le reçu sera disponible ici après le premier encaissement.',
              )}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-night-700">
              {historique.map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <div>
                    <p className="text-night-800 dark:text-slate-100">
                      {new Date(p.createdAt).toLocaleDateString(LOCALE)} · {MODE_PAIEMENT_LABELS[p.method]}
                    </p>
                    <p className="tabular-nums font-medium text-night-900 dark:text-slate-100">
                      {formatNumber(Number(p.montant))} {p.currency}
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button variant="secondary" size="sm" onClick={() => downloadRecuPaiement(p.id)}>
                      <Receipt size={14} className="mr-1.5" />
                      {tr('Télécharger le reçu')}
                    </Button>
                    <SendToClientButton type="recu" id={p.id} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'ecart' && (
        <div className="space-y-4">
          <div className="rounded-lg bg-slate-50 dark:bg-night-700 p-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">{tr('Poids saisi en Chine (lecture seule)')}</p>
            <p className="font-medium text-night-900 dark:text-slate-100">{colis.poidsReelKg} kg</p>
          </div>
          <div className="flex items-start gap-2">
            <Input
              type="number"
              step="0.01"
              min="0.01"
              placeholder={tr('Poids constaté à Conakry (kg)')}
              aria-label={tr('Poids constaté à Conakry (kg)')}
              value={poidsGuinee}
              error={vEcart.erreurs.poidsGuinee}
              onChange={(e) => {
                setPoidsGuinee(e.target.value);
                vEcart.effacer('poidsGuinee');
              }}
              className="flex-1"
            />
            <Button variant="cargo" loading={signalingWeight} onClick={handleSignalerEcart}>
              <Scale size={16} className="mr-1.5" />
              {tr('Signaler')}
            </Button>
          </div>
        </div>
      )}

      {tab === 'statut' && (
        <div className="space-y-4">
          <div className="rounded-lg bg-slate-50 dark:bg-night-700 p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">{tr('Statut actuel')}</p>
            <p className="font-medium text-night-800 dark:text-slate-100">
              {libelleStatutColis(colis.status, colis.corridor, colis.transport)}
            </p>
          </div>

          {colis.status === 'DISPONIBLE_ENTREPOT' || colis.status === 'LIVRE' ? (
            loadingScan ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">{tr('Chargement…')}</p>
            ) : !scanResult ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {tr("Impossible de vérifier l'état de livraison pour le moment.")}
              </p>
            ) : !scanResult.livraisonAutorisee ? (
              <div className="rounded-lg p-4 text-center bg-red-50 border-2 border-red-400 dark:bg-red-500/10 dark:border-red-500/50">
                <p className="font-bold text-red-700 dark:text-red-300 text-base flex items-center justify-center gap-1.5">
                  <AlertTriangle size={16} />
                  {tr('IMPAYÉ — LIVRAISON BLOQUÉE')}
                </p>
                {scanResult.client.outstandingBalance !== undefined && (
                  <p className="text-sm text-red-600 dark:text-red-400 mt-1">
                    {trx('Solde restant : {0} GNF', formatNumber(Number(scanResult.client.outstandingBalance)))}
                  </p>
                )}
                <div className="flex gap-2 mt-3">
                  {peutMessager && (
                    <RelancerWhatsAppButton
                      mode="serveur"
                      clientId={colis.client.id}
                      size="sm"
                      label={tr('Relancer')}
                    />
                  )}
                  {peutDebloquer && (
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
                      loading={updatingStatus}
                      onClick={handleDeblocage}
                    >
                      {tr('Confirmer le déblocage')}
                    </Button>
                  </div>
                )}
              </div>
            ) : colis.status !== 'LIVRE' ? (
              <div className="rounded-lg p-4 text-center bg-green-50 border border-green-200 dark:bg-emerald-500/10 dark:border-emerald-500/30">
                <p className="font-semibold text-green-700 dark:text-emerald-300">{tr('✅ Livraison autorisée')}</p>
                <Button
                  variant="cargo"
                  fullWidth
                  size="sm"
                  className="mt-3"
                  loading={updatingStatus}
                  onClick={handleMarquerLivre}
                >
                  <Truck size={16} className="mr-2" />
                  {tr('Marquer comme livré')}
                </Button>
              </div>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400 text-center">{tr('Colis livré.')}</p>
            )
          ) : suivant ? (
            <Button
              variant="cargo"
              fullWidth
              size="lg"
              loading={updatingStatus}
              onClick={() => handleAvancerStatut(suivant)}
            >
              <Truck size={16} className="mr-2" />
              {trx('Passer à « {0} »', libelleStatutColis(suivant, colis.corridor, colis.transport))}
            </Button>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {tr('Aucune avancée de statut disponible pour le moment.')}
            </p>
          )}
        </div>
      )}

      {tab === 'documents' && (
        <DocumentsColis
          colis={colis}
          // Facture et reçus : droit « factures » en Guinée, rôles du corridor ailleurs
          peutVoirFactures={corridorColis ? peutEncaisserCorridor : peutVoirDocuments}
          peutBonDeSortie={hasPermission(role, 'entrepot:read')}
        />
      )}

      {tab === 'message' && (
        <div className="space-y-4">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {trx('Envoyer un message de relance sur WhatsApp au client ({0}).', colis.client.fullName)}
          </p>
          <RelancerWhatsAppButton mode="serveur" clientId={colis.client.id} fullWidth size="lg" />
        </div>
      )}

      {tab === 'modifier' &&
        (() => {
          const apresModification = (updated: Colis) => {
            setColisActuel(updated);
            onUpdated?.(updated);
            setVersionModif((v) => v + 1);
            // L'empreinte de la modification est montrée tout de suite
            setTab('historique');
          };
          // Colis maritime : formulaire au m³, sans catégorie ni prix au kilo
          return colis.transport === 'MARITIME' ? (
            <ModifierColisMaritimeForm
              key={`${colis.id}-${versionModif}`}
              colis={colis}
              onUpdated={apresModification}
            />
          ) : (
            <ModifierColisForm key={`${colis.id}-${versionModif}`} colis={colis} onUpdated={apresModification} />
          );
        })()}

      {tab === 'historique' && <HistoriqueColis trackingId={colis.trackingId} version={versionModif} />}
    </Modal>
  );
}
