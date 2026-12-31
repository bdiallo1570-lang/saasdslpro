import { LOCALE, tr, trx } from '@/lib/i18n';
import { useEffect, useMemo, useState, FormEvent } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { z } from 'zod';
import { ClientPicker } from '@/modules/clients/components/ClientPicker';
import { Client } from '@/modules/clients/clients.api';
import { createColis, Colis } from '../colis.api';
import { extractErrorMessage } from '@/lib/apiClient';
import { ColisLabel } from './ColisLabel';
import { ImprimerEtiquette } from './ImprimerEtiquette';
import { ProformaColis } from './ProformaColis';
import { ChampsCbm } from './ChampsCbm';
import { ChampTarifM3 } from './ChampTarifM3';
import { dimensionsRemplies, erreurTarifM3, formatCbm, useMesuresCbm } from '../cbm';
import { Card, Button, Input, Textarea, notify } from '@/ui';
import { nombrePositifFacultatif, texteRequis, useValidation } from '@/lib/validation';
import { Espace, espaceInfo } from '@/layout/espaces';
import { ReglementColis } from '@/modules/corridors/ReglementColis';
import { getProfil, getTarifs, CodeFinance } from '@/modules/corridors/corridors.api';
import { FlagIcon } from '@/modules/landing/network/FlagIcon';

// Mêmes règles que le serveur (backend colis.service.ts : createColis, voie maritime). Le CBM et ses
// dimensions sont contrôlés à part (voir ../cbm) ; le poids, facultatif, est noté pour la manutention.
const schemaMaritime = z
  .object({
    clientId: z.string().min(1, tr('Sélectionnez ou créez un client.')),
    description: texteRequis(tr('La description est requise.'), 2),
    poidsReelKg: nombrePositifFacultatif(tr('Le poids doit être supérieur à 0.')),
    dateReception: z.string(),
  })
  .superRefine((d, ctx) => {
    if (d.dateReception && new Date(d.dateReception).getTime() > Date.now() + 60_000) {
      ctx.addIssue({
        code: 'custom',
        path: ['dateReception'],
        message: tr('La date de réception ne peut pas être dans le futur.'),
      });
    }
  });

const argent = (v: number) => v.toLocaleString(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Réception d'un colis maritime à Guangzhou (onglet Maritime de l'espace) : CBM saisi, ou calculé des
// dimensions × nombre de pièces ; CBM facturé au moins égal au minimum des Réglages, prix = CBM facturé × tarif
// maritime du corridor, dans la devise de ses documents (Guinée : USD). Le serveur refait le calcul.
export function NouveauColisMaritimeForm({ destination }: { destination: Espace }) {
  const [client, setClient] = useState<Client | null>(null);
  const [description, setDescription] = useState('');
  const [poidsReelKg, setPoidsReelKg] = useState('');
  const cbm = useMesuresCbm();
  // Tarif au m³ accordé au client ; null : tarif normal des Réglages
  const [tarifAccorde, setTarifAccorde] = useState<string | null>(null);
  const [erreurTarif, setErreurTarif] = useState<string | null>(null);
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

  const volume = Number(cbm.mesures.cbm) > 0 ? Number(cbm.mesures.cbm) : 0;
  const volumeFacture = volume > 0 ? Math.max(volume, config?.minimum ?? 0) : 0;
  const tarif = tarifAccorde === null ? (config?.tarif ?? 0) : Number(tarifAccorde);
  const montant =
    config?.tarif && tarif > 0 && volumeFacture > 0 ? Math.round(volumeFacture * tarif * 100) / 100 : null;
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
      dateReception,
    });
    const cbmOk = cbm.valider();
    const refusTarif = erreurTarifM3(tarifAccorde, config?.tarif ?? null);
    setErreurTarif(refusTarif);
    if (!ok || !cbmOk || refusTarif || !client) return;
    const { longueur, largeur, hauteur, pieces } = cbm.mesures;
    setSubmitting(true);
    try {
      const colis = await createColis(
        {
          clientId: client.id,
          description,
          poidsReelKg: poidsReelKg.trim() ? Number(poidsReelKg) : undefined,
          volumeM3: volume,
          nombrePieces: Number(pieces),
          tarifM3: tarifAccorde === null ? undefined : Number(tarifAccorde),
          ...(dimensionsRemplies(cbm.mesures) === 3
            ? { longueurCm: Number(longueur), largeurCm: Number(largeur), hauteurCm: Number(hauteur) }
            : {}),
          categorieTarif: 'MARITIME',
          dateReception: dateReception || undefined,
        },
        destination,
      );
      setCree(colis);
      notify.success(tr('Colis maritime enregistré — {0}', colis.trackingId));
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
    cbm.reinitialiser();
    setTarifAccorde(null);
    setErreurTarif(null);
    setDateReception('');
    setErreurs({});
  }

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
                <label className="mb-1.5 block text-sm font-medium text-night-700 dark:text-slate-300">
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

              <p className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-night-800 dark:border-night-600 dark:bg-night-800 dark:text-slate-200">
                <FlagIcon code={destination} className="h-3.5 w-5" />
                <span>
                  {tr('Destination :')} <strong>{espaceInfo(destination).label.replace('Chine → ', '')}</strong>
                  <span className="text-slate-500 dark:text-slate-400"> {tr('· par bateau, facturé au m³')}</span>
                </span>
              </p>

              <Textarea
                label={tr('Description des marchandises')}
                required
                rows={2}
                value={description}
                error={erreurs.description}
                placeholder={tr('Ex : 2 cartons pièces détachées')}
                onChange={(e) => {
                  setDescription(e.target.value);
                  effacer('description');
                }}
              />

              <ChampsCbm mesures={cbm.mesures} erreurs={cbm.erreurs} changer={cbm.changer} />

              <ChampTarifM3
                valeur={tarifAccorde}
                changer={(v) => {
                  setTarifAccorde(v);
                  setErreurTarif(null);
                }}
                tarifDeBase={config?.tarif ?? null}
                libelleDeBase={tr('Tarif normal')}
                tarifNormal={config?.tarif ?? null}
                devise={devise}
                erreur={erreurTarif}
              />

              <Input
                label={tr('Poids (kg) (optionnel)')}
                type="number"
                min="0.01"
                step="0.01"
                inputMode="decimal"
                value={poidsReelKg}
                error={erreurs.poidsReelKg}
                onChange={(e) => {
                  setPoidsReelKg(e.target.value);
                  effacer('poidsReelKg');
                }}
              />

              <Input
                label={tr('Date de réception (optionnel)')}
                type="datetime-local"
                max={maxDate}
                value={dateReception}
                error={erreurs.dateReception}
                onChange={(e) => {
                  setDateReception(e.target.value);
                  effacer('dateReception');
                }}
              />

              {/* Calcul en direct : CBM, minimum appliqué, montant */}
              <Card className="space-y-1.5 border-cargo-200 bg-cargo-50/60 px-4 py-3 dark:border-cargo-500/30 dark:bg-cargo-500/5">
                <div className="flex items-baseline justify-between text-sm">
                  <span className="text-slate-600 dark:text-slate-300">{tr('CBM facturé')}</span>
                  <span className="tabular-nums text-night-900 dark:text-slate-100">
                    {volumeFacture > 0 ? `${formatCbm(volumeFacture)} m³` : '—'}
                  </span>
                </div>
                {volume > 0 && config?.minimum && volume < config.minimum && (
                  <p className="text-xs text-amber-700 dark:text-amber-400">
                    {trx('Minimum facturé : {0} m³ (CBM du colis : {1})', formatCbm(config.minimum), formatCbm(volume))}
                  </p>
                )}
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-medium text-night-800 dark:text-slate-200">{tr('Montant estimé')}</span>
                  <span className="text-2xl font-bold tabular-nums text-cargo-600 dark:text-cargo-400">
                    {montant !== null ? `${argent(montant)} ${devise}` : '—'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {config === null
                    ? tr('Chargement du tarif…')
                    : config.tarif
                      ? tarifAccorde === null
                        ? tr('Tarif maritime : {0} {1}/m³', argent(config.tarif), devise)
                        : tarif > 0
                          ? tr('Tarif accordé : {0} {1}/m³ (normal : {2})', argent(tarif), devise, argent(config.tarif))
                          : tr('Indiquez le tarif accordé.')
                      : tr('Aucun tarif maritime : à renseigner dans les Réglages.')}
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
                {submitting ? tr('Enregistrement…') : tr('Enregistrer le colis maritime')}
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
            {trx(
              'Colis maritime enregistré — {0} · {1} m³ facturés',
              cree.trackingId,
              formatCbm(Number(cree.volumeFactureM3 ?? 0)),
            )}
          </div>
          <ColisLabel colis={cree} />
          <div className="flex gap-2 print:hidden">
            <ImprimerEtiquette colis={cree} principal />
            <Button variant="secondary" fullWidth onClick={nouveau}>
              {tr('Nouveau colis')}
            </Button>
          </div>
          <div className="flex justify-center print:hidden">
            <ProformaColis colis={cree} />
          </div>
          {/* Le client peut payer dès le dépôt : acompte déduit de la facture émise à l'arrivée du conteneur */}
          <div className="print:hidden">
            {acompteOuvert ? (
              <Card className="p-4">
                <p className="mb-3 text-sm font-semibold text-night-900 dark:text-white">{tr('Acompte du client')}</p>
                <ReglementColis corridor={code} colisId={cree.id} />
              </Card>
            ) : (
              <Button variant="secondary" fullWidth onClick={() => setAcompteOuvert(true)}>
                {tr('Encaisser un acompte')}
              </Button>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
