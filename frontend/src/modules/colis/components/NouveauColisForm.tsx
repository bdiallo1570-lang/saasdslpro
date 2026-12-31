import { LOCALE, tr, trx } from '@/lib/i18n';
import { useState, useEffect, useMemo, FormEvent } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ClientPicker } from '@/modules/clients/components/ClientPicker';
import { Client } from '@/modules/clients/clients.api';
import { createColis, simulatePrice, Colis, PricingCategory } from '../colis.api';
import { extractErrorMessage } from '@/lib/apiClient';
import { ColisLabel } from './ColisLabel';
import { ImprimerEtiquette } from './ImprimerEtiquette';
import { ProformaColis } from './ProformaColis';
import { Card, Button, Input, Textarea, Select, StatCounter, notify } from '@/ui';
import { formatNumber } from '@/lib/format';
import { z } from 'zod';
import { nombrePositif, nombrePositifFacultatif, texteRequis, useValidation } from '@/lib/validation';
import { Espace, espaceInfo } from '@/layout/espaces';
import { ReglementColis } from '@/modules/corridors/ReglementColis';
import type { CorridorCode } from '@/modules/corridors/corridors.api';
import { FlagIcon } from '@/modules/landing/network/FlagIcon';

const DIVISEUR_VOLUMETRIQUE = 6000;

const DIMENSIONS = ['longueurCm', 'largeurCm', 'hauteurCm'] as const;

// Mêmes règles que le serveur (backend colis.schema.ts : createColisSchema et createColis), plus :
// les trois dimensions ou aucune (une dimension isolée était ignorée sans prévenir).
const schemaColis = z
  .object({
    clientId: z.string().min(1, tr('Sélectionnez ou créez un client.')),
    description: texteRequis(tr('La description est requise.'), 2),
    poidsReelKg: nombrePositif(tr('Le poids réel doit être supérieur à 0.')),
    longueurCm: nombrePositifFacultatif(tr('La longueur doit être supérieure à 0.')),
    largeurCm: nombrePositifFacultatif(tr('La largeur doit être supérieure à 0.')),
    hauteurCm: nombrePositifFacultatif(tr('La hauteur doit être supérieure à 0.')),
    categorie: z.string(),
    prixNegocie: z.string(),
    prixStandard: z.number().nullable(),
    dateReception: z.string(),
  })
  .superRefine((d, ctx) => {
    const manquantes = DIMENSIONS.filter((k) => d[k] === undefined);
    if (manquantes.length > 0 && manquantes.length < 3) {
      ctx.addIssue({
        code: 'custom',
        path: [manquantes[0]],
        message: tr('Renseignez les trois dimensions, ou aucune.'),
      });
    }
    if (d.categorie === 'GROS_VOLUME') {
      const prix = Number(d.prixNegocie.replace(',', '.'));
      if (!(prix > 0)) {
        ctx.addIssue({ code: 'custom', path: ['prixNegocie'], message: tr('Indiquez le prix négocié au kilo.') });
      } else if (d.prixStandard && prix > d.prixStandard) {
        ctx.addIssue({
          code: 'custom',
          path: ['prixNegocie'],
          message: tr('Le prix négocié ne peut pas dépasser le tarif Standard.'),
        });
      }
    }
    if (d.dateReception && new Date(d.dateReception).getTime() > Date.now() + 60_000) {
      ctx.addIssue({
        code: 'custom',
        path: ['dateReception'],
        message: tr('La date de réception ne peut pas être dans le futur.'),
      });
    }
  });

interface NouveauColisFormProps {
  // Corridor de l'espace ouvert : le colis part vers ce corridor (Guinée par défaut)
  destinationFixe?: Espace;
}

// L'Agent Chine fixe le prix à la réception : le montant estimé est calculé automatiquement
// (poids × tarif en vigueur) et affiché en direct pendant la saisie. Il peut être corrigé après
// coup tant qu'aucun paiement n'est enregistré (voir ModifierPrixModal), toute modification
// étant tracée dans le journal d'audit. La catégorie "Personnalisé" (tarif négocié manuellement)
// reste réservée à l'Admin, contrôlée aussi côté backend (createColisHandler). La catégorie
// "Gros volume" permet à l'agent de saisir le prix au kilo négocié avec un gros client ; il ne
// peut pas dépasser le tarif Standard (contrôlé aussi côté backend, createColis).
// Extrait de ReceptionPage pour être réutilisable dans le modal du FAB global.
export function NouveauColisForm({ destinationFixe }: NouveauColisFormProps) {
  const [client, setClient] = useState<Client | null>(null);
  const [description, setDescription] = useState('');
  const [poidsReelKg, setPoidsReelKg] = useState('');
  const [longueurCm, setLongueurCm] = useState('');
  const [largeurCm, setLargeurCm] = useState('');
  const [hauteurCm, setHauteurCm] = useState('');
  // Destination du colis : le corridor de l'espace ouvert (un colis enregistré dans l'espace Europe
  // part vers l'Europe) ; elle fixe le tarif et la devise appliqués (Réglages de chaque corridor)
  const destination: Espace = destinationFixe ?? 'GN';
  const devise = espaceInfo(destination).devise;
  const [categorie, setCategorie] = useState<Exclude<PricingCategory, 'MARITIME'>>('STANDARD');
  // Prix au kilo négocié (catégorie Gros volume uniquement)
  const [prixNegocie, setPrixNegocie] = useState('');
  const [dateReceptionManuelle, setDateReceptionManuelle] = useState('');

  const [montantEstime, setMontantEstime] = useState<number | null>(null);
  const [loadingEstimate, setLoadingEstimate] = useState(false);
  const [pricePerKg, setPricePerKg] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  // Acompte encaissé juste après l'enregistrement (corridors hors Guinée)
  const [acompteOuvert, setAcompteOuvert] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdColis, setCreatedColis] = useState<Colis | null>(null);
  const { erreurs, valider, effacer, setErreurs } = useValidation(schemaColis);
  const erreurDimensions = erreurs.longueurCm ?? erreurs.largeurCm ?? erreurs.hauteurCm;

  const poidsVolumetrique =
    longueurCm && largeurCm && hauteurCm
      ? (Number(longueurCm) * Number(largeurCm) * Number(hauteurCm)) / DIVISEUR_VOLUMETRIQUE
      : 0;
  const poidsTaxable = Math.max(Number(poidsReelKg) || 0, poidsVolumetrique);

  const maxDateReception = useMemo(() => {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  }, []);

  // Tarif/kg en vigueur, affiché dès le choix de catégorie (indépendant du poids saisi) —
  // jamais codé en dur (règle 3.5 GEMINI.md), toujours dérivé du tarif actif réel.
  // En Gros volume, on affiche le tarif Standard comme référence de la réduction accordée
  useEffect(() => {
    if (categorie === 'PERSONNALISE') {
      setPricePerKg(null);
      return;
    }
    simulatePrice(categorie === 'GROS_VOLUME' ? 'STANDARD' : categorie, 1, destination)
      .then((result) => setPricePerKg(result.pricePerKg))
      .catch(() => setPricePerKg(null));
  }, [categorie, destination]);

  useEffect(() => {
    if (categorie === 'GROS_VOLUME') {
      // Prix saisi : le montant se calcule directement (même formule que le serveur)
      const poids = Number(poidsReelKg);
      const prix = Number(prixNegocie);
      setMontantEstime(poids > 0 && prix > 0 ? poids * prix : null);
      return;
    }
    if (!poidsReelKg || Number(poidsReelKg) <= 0 || categorie === 'PERSONNALISE') {
      setMontantEstime(null);
      return;
    }
    const timer = setTimeout(async () => {
      setLoadingEstimate(true);
      try {
        const result = await simulatePrice(categorie, Number(poidsReelKg), destination);
        setMontantEstime(result.totalEstime);
      } catch {
        setMontantEstime(null);
      } finally {
        setLoadingEstimate(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [poidsReelKg, categorie, prixNegocie, destination]);

  const prixStandard = pricePerKg ? Number(pricePerKg) : null;
  const prixNegocieNum = Number(prixNegocie);
  const reduction =
    categorie === 'GROS_VOLUME' && prixStandard && prixNegocieNum > 0 ? prixStandard - prixNegocieNum : null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const ok = valider({
      clientId: client?.id ?? '',
      description,
      poidsReelKg,
      longueurCm,
      largeurCm,
      hauteurCm,
      categorie,
      prixNegocie,
      prixStandard,
      dateReception: dateReceptionManuelle,
    });
    if (!ok || !client) return;
    setSubmitting(true);
    try {
      const colis = await createColis(
        {
          clientId: client.id,
          description,
          poidsReelKg: Number(poidsReelKg),
          longueurCm: longueurCm ? Number(longueurCm) : undefined,
          largeurCm: largeurCm ? Number(largeurCm) : undefined,
          hauteurCm: hauteurCm ? Number(hauteurCm) : undefined,
          categorieTarif: categorie,
          tarifManuelParKg: categorie === 'GROS_VOLUME' ? prixNegocieNum : undefined,
          dateReception: dateReceptionManuelle || undefined,
        },
        destination,
      );
      setCreatedColis(colis);
      notify.success(tr('Colis enregistré — {0}', colis.trackingId));
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  function resetForm() {
    setAcompteOuvert(false);
    setCreatedColis(null);
    setClient(null);
    setDescription('');
    setPoidsReelKg('');
    setLongueurCm('');
    setLargeurCm('');
    setHauteurCm('');
    setCategorie('STANDARD');
    setPrixNegocie('');
    setDateReceptionManuelle('');
    setErreurs({});
  }

  return (
    <AnimatePresence mode="wait">
      {!createdColis ? (
        <motion.div
          key="form"
          initial={{ opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -12 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
        >
          <Card className="p-4 sm:p-5">
            <form onSubmit={handleSubmit} noValidate className="space-y-5">
              <div className="relative z-20">
                <label className="block text-sm font-medium text-night-700 dark:text-slate-300 mb-1.5">
                  {tr('Client')}
                </label>
                <ClientPicker
                  selectedClient={client}
                  erreur={erreurs.clientId}
                  onSelect={(c) => {
                    setClient(c);
                    effacer('clientId');
                  }}
                />
                {erreurs.clientId && (
                  <p role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">
                    {erreurs.clientId}
                  </p>
                )}
              </div>

              {/* Destination : le corridor de l'espace ouvert */}
              <p className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-night-800 dark:border-night-600 dark:bg-night-800 dark:text-slate-200">
                <FlagIcon code={destination} className="h-3.5 w-5" />
                <span>
                  {tr('Destination :')} <strong>{espaceInfo(destination).label.replace('Chine → ', '')}</strong>
                  <span className="text-slate-500 dark:text-slate-400">
                    {' '}
                    {trx('· tarif et devise ({0}) du corridor', devise)}
                  </span>
                </span>
              </p>

              <Textarea
                label={tr('Description des marchandises')}
                required
                value={description}
                error={erreurs.description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  effacer('description');
                }}
                rows={2}
                placeholder={tr('Ex : 3 cartons vêtements')}
              />

              <div className="grid grid-cols-2 gap-3">
                <Input
                  label={tr('Poids réel (kg)')}
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={poidsReelKg}
                  error={erreurs.poidsReelKg}
                  onChange={(e) => {
                    setPoidsReelKg(e.target.value);
                    effacer('poidsReelKg');
                  }}
                />
                <Select
                  label={tr('Catégorie')}
                  value={categorie}
                  onChange={(e) => {
                    setCategorie(e.target.value as Exclude<PricingCategory, 'MARITIME'>);
                    effacer('prixNegocie');
                  }}
                >
                  <option value="STANDARD">{tr('Standard')}</option>
                  <option value="RISQUE">{tr('Sensible / à risque')}</option>
                  <option value="GROS_VOLUME">{tr('Gros volume')}</option>
                </Select>
              </div>
              {/* Tarif/kg toujours celui en vigueur (jamais codé en dur, règle 3.5 GEMINI.md) —
                  dérivé de la même simulation que le montant estimé affiché plus bas. */}
              {categorie === 'GROS_VOLUME' ? (
                <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="-mt-2">
                  <Input
                    label={tr('Prix négocié ({0}/kg)', devise)}
                    type="number"
                    min={devise === 'GNF' ? '1' : '0.01'}
                    max={prixStandard ?? undefined}
                    step={devise === 'GNF' ? '1' : '0.01'}
                    required
                    value={prixNegocie}
                    error={erreurs.prixNegocie}
                    onChange={(e) => {
                      setPrixNegocie(e.target.value);
                      effacer('prixNegocie');
                    }}
                    placeholder={prixStandard ? tr('Moins de {0}', formatNumber(prixStandard)) : tr('Prix au kilo')}
                  />
                  <p
                    className={`mt-1.5 text-xs ${
                      reduction !== null && reduction < 0 ? 'text-red-500' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {prixStandard
                      ? tr('Tarif Standard : {0} {1}/kg', formatNumber(prixStandard), devise)
                      : tr('Tarif Standard indisponible')}
                    {reduction !== null &&
                      (reduction < 0
                        ? ' ' + tr('· le prix négocié ne peut pas dépasser le tarif Standard')
                        : ' ' +
                          tr(
                            '· réduction de {0} {1}/kg (−{2} %)',
                            formatNumber(reduction),
                            devise,
                            Math.round((reduction / prixStandard!) * 100),
                          ))}
                  </p>
                </motion.div>
              ) : (
                pricePerKg && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 -mt-2">
                    {trx('Tarif en vigueur : {0} {1}/kg', formatNumber(Number(pricePerKg)), devise)}
                  </p>
                )
              )}

              <div>
                <p className="block text-sm font-medium text-night-700 dark:text-slate-300 mb-1.5">
                  {tr('Dimensions (cm) — pour le volume (optionnel)')}
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <Input
                    type="number"
                    min="0"
                    placeholder={tr('Longueur')}
                    aria-label={tr('Longueur (cm)')}
                    aria-invalid={erreurDimensions ? true : undefined}
                    className={erreurDimensions ? 'border-red-400' : ''}
                    value={longueurCm}
                    onChange={(e) => {
                      setLongueurCm(e.target.value);
                      effacer(...DIMENSIONS);
                    }}
                  />
                  <Input
                    type="number"
                    min="0"
                    placeholder={tr('Largeur')}
                    aria-label={tr('Largeur (cm)')}
                    aria-invalid={erreurDimensions ? true : undefined}
                    className={erreurDimensions ? 'border-red-400' : ''}
                    value={largeurCm}
                    onChange={(e) => {
                      setLargeurCm(e.target.value);
                      effacer(...DIMENSIONS);
                    }}
                  />
                  <Input
                    type="number"
                    min="0"
                    placeholder={tr('Hauteur')}
                    aria-label={tr('Hauteur (cm)')}
                    aria-invalid={erreurDimensions ? true : undefined}
                    className={erreurDimensions ? 'border-red-400' : ''}
                    value={hauteurCm}
                    onChange={(e) => {
                      setHauteurCm(e.target.value);
                      effacer(...DIMENSIONS);
                    }}
                  />
                </div>
                {erreurDimensions && (
                  <p role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">
                    {erreurDimensions}
                  </p>
                )}
                {poidsVolumetrique > 0 && (
                  <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
                    {trx(
                      'Poids volumétrique : {0} kg · Poids taxable : {1} kg (facturation au poids réel)',
                      poidsVolumetrique.toFixed(2),
                      poidsTaxable.toFixed(2),
                    )}
                  </p>
                )}
              </div>

              <div>
                <Input
                  label={tr('Date de réception (optionnel)')}
                  type="datetime-local"
                  max={maxDateReception}
                  value={dateReceptionManuelle}
                  error={erreurs.dateReception}
                  onChange={(e) => {
                    setDateReceptionManuelle(e.target.value);
                    effacer('dateReception');
                  }}
                />
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  {tr(
                    "Laisser vide pour utiliser la date et l'heure actuelles. À renseigner si le colis a été reçu avant sa saisie informatique.",
                  )}
                </p>
              </div>

              <Card
                glow="cargo"
                className="px-4 py-3 flex items-center justify-between bg-cargo-50/60 dark:bg-cargo-500/5 border-cargo-200 dark:border-cargo-500/30"
              >
                <span className="text-sm font-medium text-night-800 dark:text-slate-200">{tr('Montant estimé')}</span>
                <span className="text-2xl font-bold text-cargo-600 dark:text-cargo-400">
                  {loadingEstimate ? (
                    '…'
                  ) : montantEstime !== null ? (
                    <>
                      <StatCounter
                        value={montantEstime}
                        duration={0.5}
                        formatter={
                          devise === 'GNF'
                            ? undefined
                            : (v) => v.toLocaleString(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                        }
                      />{' '}
                      {devise}
                    </>
                  ) : (
                    '—'
                  )}
                </span>
              </Card>

              <AnimatePresence>
                {error && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 dark:text-red-300 dark:bg-red-500/10 dark:border-red-500/30"
                  >
                    {error}
                  </motion.div>
                )}
              </AnimatePresence>

              <Button type="submit" variant="cargo" size="lg" loading={submitting} fullWidth>
                {submitting ? tr('Enregistrement…') : tr('Enregistrer le colis')}
              </Button>
            </form>
          </Card>
        </motion.div>
      ) : (
        <motion.div
          key="success"
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 12 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className="space-y-4"
        >
          <div className="text-sm text-green-700 bg-green-50 border border-green-200 rounded-lg px-3 py-2 text-center dark:text-emerald-300 dark:bg-emerald-500/10 dark:border-emerald-500/30">
            {trx('Colis enregistré avec succès — {0}', createdColis.trackingId)}
          </div>

          <ColisLabel colis={createdColis} />

          <div className="flex gap-2 print:hidden">
            <ImprimerEtiquette colis={createdColis} principal />
            <Button variant="secondary" fullWidth onClick={resetForm}>
              {tr('Nouveau colis')}
            </Button>
          </div>

          <div className="flex justify-center print:hidden">
            <ProformaColis colis={createdColis} />
          </div>
          {/* Corridors Europe, États-Unis, Canada : le client peut payer dès le dépôt (acompte déduit
              de la facture émise à l'arrivée du lot) */}
          {destination !== 'GN' && (
            <div className="print:hidden">
              {acompteOuvert ? (
                <Card className="p-4">
                  <p className="mb-3 text-sm font-semibold text-night-900 dark:text-white">{tr('Acompte du client')}</p>
                  <ReglementColis corridor={destination as CorridorCode} colisId={createdColis.id} />
                </Card>
              ) : (
                <Button variant="secondary" fullWidth onClick={() => setAcompteOuvert(true)}>
                  {tr('Encaisser un acompte')}
                </Button>
              )}
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
