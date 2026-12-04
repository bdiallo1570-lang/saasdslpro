import { useState, useEffect, useMemo, FormEvent } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ClientPicker } from '@/modules/clients/components/ClientPicker';
import { Client } from '@/modules/clients/clients.api';
import { createColis, simulatePrice, Colis, PricingCategory } from '../colis.api';
import { extractErrorMessage } from '@/lib/apiClient';
import { ColisLabel } from './ColisLabel';
import { Card, Button, Input, Textarea, Select, StatCounter, notify } from '@/ui';
import { formatNumber } from '@/lib/format';
import { z } from 'zod';
import { nombrePositif, nombrePositifFacultatif, texteRequis, useValidation } from '@/lib/validation';
import { useAuth } from '@/context/AuthContext';
import { ESPACES, Espace, espaceInfo, espacesDe } from '@/layout/espaces';
import { FlagIcon } from '@/modules/landing/network/FlagIcon';

const DIVISEUR_VOLUMETRIQUE = 6000;

const DIMENSIONS = ['longueurCm', 'largeurCm', 'hauteurCm'] as const;

// Mêmes règles que le serveur (backend colis.schema.ts : createColisSchema et createColis), plus :
// les trois dimensions ou aucune (une dimension isolée était ignorée sans prévenir).
const schemaColis = z
  .object({
    clientId: z.string().min(1, 'Sélectionnez ou créez un client.'),
    description: texteRequis('La description est requise.', 2),
    poidsReelKg: nombrePositif('Le poids réel doit être supérieur à 0.'),
    longueurCm: nombrePositifFacultatif('La longueur doit être supérieure à 0.'),
    largeurCm: nombrePositifFacultatif('La largeur doit être supérieure à 0.'),
    hauteurCm: nombrePositifFacultatif('La hauteur doit être supérieure à 0.'),
    categorie: z.string(),
    prixNegocie: z.string(),
    prixStandard: z.number().nullable(),
    dateReception: z.string(),
  })
  .superRefine((d, ctx) => {
    const manquantes = DIMENSIONS.filter((k) => d[k] === undefined);
    if (manquantes.length > 0 && manquantes.length < 3) {
      ctx.addIssue({ code: 'custom', path: [manquantes[0]], message: 'Renseignez les trois dimensions, ou aucune.' });
    }
    if (d.categorie === 'GROS_VOLUME') {
      const prix = Number(d.prixNegocie.replace(',', '.'));
      if (!(prix > 0)) {
        ctx.addIssue({ code: 'custom', path: ['prixNegocie'], message: 'Indiquez le prix négocié au kilo.' });
      } else if (d.prixStandard && prix > d.prixStandard) {
        ctx.addIssue({
          code: 'custom',
          path: ['prixNegocie'],
          message: 'Le prix négocié ne peut pas dépasser le tarif Standard.',
        });
      }
    }
    if (d.dateReception && new Date(d.dateReception).getTime() > Date.now() + 60_000) {
      ctx.addIssue({
        code: 'custom',
        path: ['dateReception'],
        message: 'La date de réception ne peut pas être dans le futur.',
      });
    }
  });

interface NouveauColisFormProps {
  onCreated?: (colis: Colis) => void;
  // Destination imposée (espaces Europe, États-Unis, Canada : le colis part vers le corridor ouvert)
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
export function NouveauColisForm({ onCreated, destinationFixe }: NouveauColisFormProps) {
  const [client, setClient] = useState<Client | null>(null);
  const [description, setDescription] = useState('');
  const [poidsReelKg, setPoidsReelKg] = useState('');
  const [longueurCm, setLongueurCm] = useState('');
  const [largeurCm, setLargeurCm] = useState('');
  const [hauteurCm, setHauteurCm] = useState('');
  // Destination du colis (Admin et Agent Chine travaillent pour tous les corridors) : elle fixe le
  // tarif et la devise appliqués (Réglages de chaque corridor). Guinée par défaut.
  const { user } = useAuth();
  const destinations = espacesDe(user);
  const [destination, setDestination] = useState<Espace>(destinationFixe ?? 'GN');
  const devise = espaceInfo(destination).devise;
  const [categorie, setCategorie] = useState<PricingCategory>('STANDARD');
  // Prix au kilo négocié (catégorie Gros volume uniquement)
  const [prixNegocie, setPrixNegocie] = useState('');
  const [dateReceptionManuelle, setDateReceptionManuelle] = useState('');

  const [montantEstime, setMontantEstime] = useState<number | null>(null);
  const [loadingEstimate, setLoadingEstimate] = useState(false);
  const [pricePerKg, setPricePerKg] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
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
      notify.success(`Colis enregistré — ${colis.trackingId}`);
      onCreated?.(colis);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  function resetForm() {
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
                <label className="block text-sm font-medium text-night-700 dark:text-slate-300 mb-1.5">Client</label>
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

              {destinationFixe && destinationFixe !== 'GN' && (
                <p className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-night-800 dark:border-night-600 dark:bg-night-800 dark:text-slate-200">
                  <FlagIcon code={destinationFixe} className="h-3.5 w-5" />
                  <span>
                    Destination : <strong>{espaceInfo(destinationFixe).label.replace('Chine → ', '')}</strong>
                    <span className="text-slate-500 dark:text-slate-400">
                      {' '}
                      · tarif et devise ({devise}) du corridor
                    </span>
                  </span>
                </p>
              )}

              {!destinationFixe && destinations.length > 1 && (
                <fieldset>
                  <legend className="block text-sm font-medium text-night-700 dark:text-slate-300 mb-1.5">
                    Destination
                  </legend>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {ESPACES.filter((e) => destinations.includes(e.code)).map((e) => {
                      const choisie = e.code === destination;
                      return (
                        <button
                          key={e.code}
                          type="button"
                          aria-pressed={choisie}
                          onClick={() => {
                            setDestination(e.code);
                            setPrixNegocie('');
                          }}
                          className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors ${
                            choisie
                              ? 'border-cargo-400 bg-cargo-50 font-medium text-night-900 dark:border-cargo-500/60 dark:bg-cargo-500/10 dark:text-slate-100'
                              : 'border-slate-300 text-slate-700 hover:border-slate-400 dark:border-night-600 dark:text-slate-300'
                          }`}
                        >
                          <FlagIcon code={e.code} className="h-3.5 w-5" />
                          {e.label.replace('Chine → ', '')}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Le tarif et la devise ({devise}) sont ceux de la destination.
                  </p>
                </fieldset>
              )}

              <Textarea
                label="Description des marchandises"
                required
                value={description}
                error={erreurs.description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  effacer('description');
                }}
                rows={2}
                placeholder="Ex : 3 cartons vêtements"
              />

              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Poids réel (kg)"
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
                  label="Catégorie"
                  value={categorie}
                  onChange={(e) => {
                    setCategorie(e.target.value as PricingCategory);
                    effacer('prixNegocie');
                  }}
                >
                  <option value="STANDARD">Standard</option>
                  <option value="RISQUE">Sensible / à risque</option>
                  <option value="GROS_VOLUME">Gros volume</option>
                </Select>
              </div>
              {/* Tarif/kg toujours celui en vigueur (jamais codé en dur, règle 3.5 GEMINI.md) —
                  dérivé de la même simulation que le montant estimé affiché plus bas. */}
              {categorie === 'GROS_VOLUME' ? (
                <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="-mt-2">
                  <Input
                    label={`Prix négocié (${devise}/kg)`}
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
                    placeholder={prixStandard ? `Moins de ${formatNumber(prixStandard)}` : 'Prix au kilo'}
                  />
                  <p
                    className={`mt-1.5 text-xs ${
                      reduction !== null && reduction < 0 ? 'text-red-500' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {prixStandard
                      ? `Tarif Standard : ${formatNumber(prixStandard)} ${devise}/kg`
                      : 'Tarif Standard indisponible'}
                    {reduction !== null &&
                      (reduction < 0
                        ? ' · le prix négocié ne peut pas dépasser le tarif Standard'
                        : ` · réduction de ${formatNumber(reduction)} ${devise}/kg (−${Math.round((reduction / prixStandard!) * 100)} %)`)}
                  </p>
                </motion.div>
              ) : (
                pricePerKg && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 -mt-2">
                    Tarif en vigueur : {formatNumber(Number(pricePerKg))} {devise}/kg
                  </p>
                )
              )}

              <div>
                <p className="block text-sm font-medium text-night-700 dark:text-slate-300 mb-1.5">
                  Dimensions (cm) — pour le volume (optionnel)
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <Input
                    type="number"
                    min="0"
                    placeholder="Longueur"
                    aria-label="Longueur (cm)"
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
                    placeholder="Largeur"
                    aria-label="Largeur (cm)"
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
                    placeholder="Hauteur"
                    aria-label="Hauteur (cm)"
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
                    Poids volumétrique : {poidsVolumetrique.toFixed(2)} kg · Poids taxable : {poidsTaxable.toFixed(2)}{' '}
                    kg (facturation au poids réel)
                  </p>
                )}
              </div>

              <div>
                <Input
                  label="Date de réception (optionnel)"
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
                  Laisser vide pour utiliser la date et l'heure actuelles. À renseigner si le colis a été reçu avant sa
                  saisie informatique.
                </p>
              </div>

              <Card
                glow="cargo"
                className="px-4 py-3 flex items-center justify-between bg-cargo-50/60 dark:bg-cargo-500/5 border-cargo-200 dark:border-cargo-500/30"
              >
                <span className="text-sm font-medium text-night-800 dark:text-slate-200">Montant estimé</span>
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
                            : (v) => v.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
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
                {submitting ? 'Enregistrement…' : 'Enregistrer le colis'}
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
            Colis enregistré avec succès — {createdColis.trackingId}
          </div>

          <ColisLabel colis={createdColis} />

          <div className="flex gap-2 print:hidden">
            <Button variant="cargo" fullWidth onClick={() => window.print()}>
              Imprimer l'étiquette
            </Button>
            <Button variant="secondary" fullWidth onClick={resetForm}>
              Nouveau colis
            </Button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
