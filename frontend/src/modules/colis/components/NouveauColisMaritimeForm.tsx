import { useEffect, useMemo, useState, FormEvent } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { z } from 'zod';
import { ClientPicker } from '@/modules/clients/components/ClientPicker';
import { Client } from '@/modules/clients/clients.api';
import { createColis, Colis } from '../colis.api';
import { extractErrorMessage } from '@/lib/apiClient';
import { ColisLabel } from './ColisLabel';
import { Card, Button, Input, Textarea, notify } from '@/ui';
import { nombrePositif, texteRequis, useValidation } from '@/lib/validation';
import { Espace, espaceInfo } from '@/layout/espaces';
import { ReglementColis } from '@/modules/corridors/ReglementColis';
import { getProfil, getTarifs, CodeFinance } from '@/modules/corridors/corridors.api';
import { FlagIcon } from '@/modules/landing/network/FlagIcon';

// Mêmes règles que le serveur (backend colis.service.ts : createColis, voie maritime) : les trois
// dimensions sont obligatoires, le colis étant facturé au m³ ; le poids reste noté (manutention).
const schemaMaritime = z
  .object({
    clientId: z.string().min(1, 'Sélectionnez ou créez un client.'),
    description: texteRequis('La description est requise.', 2),
    poidsReelKg: nombrePositif('Le poids doit être supérieur à 0.'),
    longueurCm: nombrePositif('La longueur est requise.'),
    largeurCm: nombrePositif('La largeur est requise.'),
    hauteurCm: nombrePositif('La hauteur est requise.'),
    dateReception: z.string(),
  })
  .superRefine((d, ctx) => {
    if (d.dateReception && new Date(d.dateReception).getTime() > Date.now() + 60_000) {
      ctx.addIssue({
        code: 'custom',
        path: ['dateReception'],
        message: 'La date de réception ne peut pas être dans le futur.',
      });
    }
  });

const m3 = (v: number) => v.toLocaleString('fr-FR', { maximumFractionDigits: 3 });
const argent = (v: number) => v.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Réception d'un colis maritime à Guangzhou (onglet Maritime de l'espace) : volume calculé des
// dimensions, volume facturé au moins égal au minimum des Réglages, prix = volume facturé × tarif
// maritime du corridor, dans la devise de ses documents (Guinée : USD). Le serveur refait le calcul.
export function NouveauColisMaritimeForm({ destination, onCreated }: { destination: Espace; onCreated?: () => void }) {
  const [client, setClient] = useState<Client | null>(null);
  const [description, setDescription] = useState('');
  const [poidsReelKg, setPoidsReelKg] = useState('');
  const [longueurCm, setLongueurCm] = useState('');
  const [largeurCm, setLargeurCm] = useState('');
  const [hauteurCm, setHauteurCm] = useState('');
  const [dateReception, setDateReception] = useState('');
  const [config, setConfig] = useState<{ tarif: number | null; minimum: number | null; devise: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cree, setCree] = useState<Colis | null>(null);
  const [acompteOuvert, setAcompteOuvert] = useState(false);
  const { erreurs, valider, effacer, setErreurs } = useValidation(schemaMaritime);
  const code = destination as CodeFinance;

  // Tarif maritime et minimum du corridor (jamais codés en dur : Réglages de l'Admin)
  useEffect(() => {
    let actif = true;
    Promise.all([getTarifs(code), getProfil(code)])
      .then(([t, p]) => actif && setConfig({ tarif: t.maritimeM3, minimum: p.minimumM3, devise: p.devise }))
      .catch((err) => actif && setError(extractErrorMessage(err)));
    return () => {
      actif = false;
    };
  }, [code]);

  const volume = useMemo(() => {
    const [l, w, h] = [longueurCm, largeurCm, hauteurCm].map(Number);
    return l > 0 && w > 0 && h > 0 ? Math.round(((l * w * h) / 1_000_000) * 10_000) / 10_000 : 0;
  }, [longueurCm, largeurCm, hauteurCm]);
  const volumeFacture = volume > 0 ? Math.max(volume, config?.minimum ?? 0) : 0;
  const montant = config?.tarif && volumeFacture > 0 ? Math.round(volumeFacture * config.tarif * 100) / 100 : null;
  const devise = config?.devise ?? '';

  const maxDate = useMemo(() => {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  }, []);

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
      dateReception,
    });
    if (!ok || !client) return;
    setSubmitting(true);
    try {
      const colis = await createColis(
        {
          clientId: client.id,
          description,
          poidsReelKg: Number(poidsReelKg),
          longueurCm: Number(longueurCm),
          largeurCm: Number(largeurCm),
          hauteurCm: Number(hauteurCm),
          categorieTarif: 'MARITIME',
          dateReception: dateReception || undefined,
        },
        destination,
      );
      setCree(colis);
      notify.success(`Colis maritime enregistré — ${colis.trackingId}`);
      onCreated?.();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  function nouveau() {
    setCree(null);
    setAcompteOuvert(false);
    setClient(null);
    setDescription('');
    setPoidsReelKg('');
    setLongueurCm('');
    setLargeurCm('');
    setHauteurCm('');
    setDateReception('');
    setErreurs({});
  }

  const dimension = (
    cle: 'longueurCm' | 'largeurCm' | 'hauteurCm',
    label: string,
    valeur: string,
    set: (v: string) => void,
  ) => (
    <Input
      label={label}
      type="number"
      min="1"
      step="0.1"
      inputMode="decimal"
      required
      value={valeur}
      error={erreurs[cle]}
      onChange={(e) => {
        set(e.target.value);
        effacer(cle);
      }}
    />
  );

  return (
    <AnimatePresence mode="wait">
      {!cree ? (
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
                <label className="mb-1.5 block text-sm font-medium text-night-700 dark:text-slate-300">Client</label>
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

              <p className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-night-800 dark:border-night-600 dark:bg-night-800 dark:text-slate-200">
                <FlagIcon code={destination} className="h-3.5 w-5" />
                <span>
                  Destination : <strong>{espaceInfo(destination).label.replace('Chine → ', '')}</strong>
                  <span className="text-slate-500 dark:text-slate-400"> · par bateau, facturé au m³</span>
                </span>
              </p>

              <Textarea
                label="Description des marchandises"
                required
                rows={2}
                value={description}
                error={erreurs.description}
                placeholder="Ex : 2 cartons pièces détachées"
                onChange={(e) => {
                  setDescription(e.target.value);
                  effacer('description');
                }}
              />

              <div>
                <p className="mb-1.5 text-sm font-medium text-night-700 dark:text-slate-300">Dimensions (cm)</p>
                <div className="grid grid-cols-3 gap-2">
                  {dimension('longueurCm', 'Longueur', longueurCm, setLongueurCm)}
                  {dimension('largeurCm', 'Largeur', largeurCm, setLargeurCm)}
                  {dimension('hauteurCm', 'Hauteur', hauteurCm, setHauteurCm)}
                </div>
              </div>

              <Input
                label="Poids (kg)"
                type="number"
                min="0.01"
                step="0.01"
                inputMode="decimal"
                required
                value={poidsReelKg}
                error={erreurs.poidsReelKg}
                onChange={(e) => {
                  setPoidsReelKg(e.target.value);
                  effacer('poidsReelKg');
                }}
              />

              <Input
                label="Date de réception (optionnel)"
                type="datetime-local"
                max={maxDate}
                value={dateReception}
                error={erreurs.dateReception}
                onChange={(e) => {
                  setDateReception(e.target.value);
                  effacer('dateReception');
                }}
              />

              {/* Calcul en direct : volume, minimum appliqué, montant */}
              <Card className="space-y-1.5 border-cargo-200 bg-cargo-50/60 px-4 py-3 dark:border-cargo-500/30 dark:bg-cargo-500/5">
                <div className="flex items-baseline justify-between text-sm">
                  <span className="text-slate-600 dark:text-slate-300">Volume</span>
                  <span className="tabular-nums text-night-900 dark:text-slate-100">
                    {volume > 0 ? `${m3(volume)} m³` : '—'}
                  </span>
                </div>
                {volume > 0 && config?.minimum && volume < config.minimum && (
                  <p className="text-xs text-amber-700 dark:text-amber-400">
                    Minimum facturé : {m3(config.minimum)} m³
                  </p>
                )}
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-medium text-night-800 dark:text-slate-200">Montant estimé</span>
                  <span className="text-2xl font-bold tabular-nums text-cargo-600 dark:text-cargo-400">
                    {montant !== null ? `${argent(montant)} ${devise}` : '—'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {config === null
                    ? 'Chargement du tarif…'
                    : config.tarif
                      ? `Tarif maritime : ${argent(config.tarif)} ${devise}/m³`
                      : 'Aucun tarif maritime : à renseigner dans les Réglages.'}
                </p>
              </Card>

              {error && (
                <p
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
                >
                  {error}
                </p>
              )}

              <Button type="submit" variant="cargo" size="lg" loading={submitting} fullWidth>
                {submitting ? 'Enregistrement…' : 'Enregistrer le colis maritime'}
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
          <div className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-center text-sm text-green-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
            Colis maritime enregistré — {cree.trackingId} · {m3(Number(cree.volumeFactureM3 ?? 0))} m³ facturés
          </div>
          <ColisLabel colis={cree} />
          <div className="flex gap-2 print:hidden">
            <Button variant="cargo" fullWidth onClick={() => window.print()}>
              Imprimer l'étiquette
            </Button>
            <Button variant="secondary" fullWidth onClick={nouveau}>
              Nouveau colis
            </Button>
          </div>
          {/* Le client peut payer dès le dépôt : acompte déduit de la facture émise à l'arrivée du conteneur */}
          <div className="print:hidden">
            {acompteOuvert ? (
              <Card className="p-4">
                <p className="mb-3 text-sm font-semibold text-night-900 dark:text-white">Acompte du client</p>
                <ReglementColis corridor={code} colisId={cree.id} />
              </Card>
            ) : (
              <Button variant="secondary" fullWidth onClick={() => setAcompteOuvert(true)}>
                Encaisser un acompte
              </Button>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
