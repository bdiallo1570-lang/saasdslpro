import { LOCALE, tr, trx } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Lock } from 'lucide-react';
import { z } from 'zod';
import { ClientPicker } from '@/modules/clients/components/ClientPicker';
import { Client } from '@/modules/clients/clients.api';
import { Colis, ModifierColisInput, modifierColis, dateReceptionEffective } from '../colis.api';
import { ChampsCbm } from './ChampsCbm';
import { ChampTarifM3 } from './ChampTarifM3';
import { erreurTarifM3, formatCbm, useMesuresCbm } from '../cbm';
import { getProfil, getTarifs } from '@/modules/corridors/corridors.api';
import { extractErrorMessage } from '@/lib/apiClient';
import { Button, Input, Textarea, notify } from '@/ui';
import { nombrePositifFacultatif, texteRequis, useValidation } from '@/lib/validation';

// Mêmes règles que le serveur (backend colis.modification.ts : modifierColisMaritime) : un colis
// maritime reste facturé au CBM (contrôlé à part, avec ses dimensions : voir ../cbm)
const schema = z
  .object({
    description: texteRequis(tr('La description est requise.'), 2),
    poids: nombrePositifFacultatif(tr('Le poids réel doit être supérieur à 0.')),
    date: z.string(),
    motif: z.string().trim().min(3, tr('Indiquez le motif de la modification (3 caractères minimum).')),
  })
  .superRefine((d, ctx) => {
    if (d.date && new Date(d.date).getTime() > Date.now() + 60_000) {
      ctx.addIssue({
        code: 'custom',
        path: ['date'],
        message: tr('La date de réception ne peut pas être dans le futur.'),
      });
    }
  });

const versChampDate = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const texte = (v: string | number | null | undefined) => (v === null || v === undefined ? '' : String(Number(v)));
const montantTexte = (v: number) => v.toLocaleString(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

interface Props {
  colis: Colis;
  onUpdated: (colis: Colis) => void;
}

// Correction d'un colis maritime (Admin, Agent Chine) : pas de catégorie ni de prix au kilo. Un
// changement de CBM refait le montant (minimum des Réglages compris) au tarif au m³ déjà appliqué,
// ou à un autre tarif accordé au client.
// Dès qu'un acompte est versé ou que la facture du conteneur est émise, le CBM, les dimensions et le
// client sont figés (verrous appliqués aussi côté serveur).
export function ModifierColisMaritimeForm({ colis, onUpdated }: Props) {
  const poidsInitial = Number(colis.poidsReelKg);
  const montantInitial = Number(colis.montantEstime ?? 0);
  const volumeFactureInitial = Number(colis.volumeFactureM3 ?? 0);
  const prixM3 = volumeFactureInitial > 0 ? montantInitial / volumeFactureInitial : 0;
  const tarifApplique = Math.round(prixM3 * 100) / 100;
  const devise = colis.currency ?? 'USD';
  const dateInitiale = versChampDate(dateReceptionEffective(colis));

  const [client, setClient] = useState<Client | null>(colis.client as Client);
  const [description, setDescription] = useState(colis.description);
  const [poids, setPoids] = useState(poidsInitial > 0 ? String(poidsInitial) : '');
  const volumeInitial = Number(colis.volumeM3 ?? colis.volumeFactureM3 ?? 0);
  const cbm = useMesuresCbm({
    cbm: volumeInitial > 0 ? String(volumeInitial) : '',
    longueur: texte(colis.longueurCm),
    largeur: texte(colis.largeurCm),
    hauteur: texte(colis.hauteurCm),
    pieces: String(colis.nombrePieces ?? 1),
  });
  const { longueur, largeur, hauteur, pieces } = cbm.mesures;
  const [date, setDate] = useState(dateInitiale);
  const [motif, setMotif] = useState('');
  const [minimum, setMinimum] = useState<number | null>(null);
  // Autre tarif au m³ accordé au client ; null : tarif déjà appliqué
  const [tarifAccorde, setTarifAccorde] = useState<string | null>(null);
  const [erreurTarif, setErreurTarif] = useState<string | null>(null);
  const [tarifNormal, setTarifNormal] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const { erreurs, valider, effacer } = useValidation(schema);

  const facture = !!(colis as Colis & { corridorFactureId?: string | null }).corridorFactureId;
  const acompte = colis.statutPaiement === 'PARTIEL' || colis.statutPaiement === 'SOLDE';
  const verrouille = facture || acompte;

  // Minimum facturé par colis (Réglages maritimes du corridor), pour l'aperçu du montant
  useEffect(() => {
    if (!colis.corridor) return;
    let actif = true;
    getProfil(colis.corridor)
      .then((p) => actif && setMinimum(p.minimumM3))
      .catch(() => actif && setMinimum(null));
    getTarifs(colis.corridor)
      .then((t) => actif && setTarifNormal(t.maritimeM3))
      .catch(() => actif && setTarifNormal(null));
    return () => {
      actif = false;
    };
  }, [colis.corridor]);

  const changements = useMemo(() => {
    const c: Omit<ModifierColisInput, 'motif'> = {};
    // Dimension vidée = effacée (null) : le CBM reste celui qui est saisi
    const dim = (v: string) => (v.trim() === '' ? null : Number(v));
    const avant = (v: string | number | null | undefined) => (v == null ? null : Number(v));
    if (client && client.id !== colis.client.id) c.clientId = client.id;
    if (description.trim() !== colis.description) c.description = description.trim();
    if (Number(poids) !== poidsInitial) c.poidsReelKg = Number(poids);
    if (dim(longueur) !== avant(colis.longueurCm)) c.longueurCm = dim(longueur);
    if (dim(largeur) !== avant(colis.largeurCm)) c.largeurCm = dim(largeur);
    if (dim(hauteur) !== avant(colis.hauteurCm)) c.hauteurCm = dim(hauteur);
    if (Number(pieces) !== (colis.nombrePieces ?? 1)) c.nombrePieces = Number(pieces);
    // Toujours envoyé avec une mesure modifiée : sinon le serveur recalculerait le CBM à la place
    if (
      Number(cbm.mesures.cbm) !== volumeInitial ||
      [c.longueurCm, c.largeurCm, c.hauteurCm, c.nombrePieces].some((v) => v !== undefined)
    ) {
      c.volumeM3 = Number(cbm.mesures.cbm);
    }
    if (tarifAccorde && Number(tarifAccorde) !== tarifApplique) c.tarifM3 = Number(tarifAccorde);
    if (date && date !== dateInitiale) c.dateReception = new Date(date).toISOString();
    return c;
  }, [
    client,
    description,
    poids,
    longueur,
    largeur,
    hauteur,
    pieces,
    cbm.mesures.cbm,
    volumeInitial,
    tarifAccorde,
    tarifApplique,
    date,
    colis,
    poidsInitial,
    dateInitiale,
  ]);
  const aDesChangements = Object.keys(changements).length > 0;

  // Aperçu : même calcul que le serveur (volume, minimum, tarif au m³ déjà appliqué)
  const volume = Number(cbm.mesures.cbm) || 0;
  const cbmChange = volume !== volumeInitial;
  const volumeFacture = Math.max(volume, minimum ?? 0);
  const tarifChange = changements.tarifM3 !== undefined;
  const montantApercu =
    Math.round((cbmChange ? volumeFacture : volumeFactureInitial) * (changements.tarifM3 ?? prixM3) * 100) / 100;

  async function enregistrer() {
    if (!aDesChangements) return;
    const ok = valider({ description, poids, date, motif });
    const refusTarif = erreurTarifM3(tarifAccorde, tarifNormal);
    setErreurTarif(refusTarif);
    if (!cbm.valider() || !ok || refusTarif) return;
    setSaving(true);
    try {
      const updated = await modifierColis(colis.trackingId, { ...changements, motif: motif.trim() });
      notify.success(tr('Modification enregistrée dans l’historique du colis.'));
      setMotif('');
      onUpdated(updated);
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const verrou = (
    <span className="inline-flex items-center gap-1 text-[11px] font-normal text-slate-400">
      <Lock size={11} /> verrouillé
    </span>
  );
  return (
    <div className="space-y-4">
      {verrouille && (
        <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
          {facture
            ? tr(
                'La facture du conteneur est émise : le CBM, le tarif, les dimensions et le client ne changent plus (corrigez la facture si besoin).',
              )
            : tr('Un acompte a déjà été versé : le CBM, le tarif, les dimensions et le client ne changent plus.')}
        </p>
      )}

      <div>
        <p className="mb-1.5 flex items-center justify-between text-sm font-medium text-night-700 dark:text-slate-300">
          {trx('Client {0}', verrouille && verrou)}
        </p>
        {verrouille ? (
          <p className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-500 dark:border-night-600 dark:text-slate-400">
            {colis.client.fullName} ({colis.client.clientCode})
          </p>
        ) : (
          <ClientPicker selectedClient={client} onSelect={setClient} />
        )}
      </div>

      <Textarea
        label={tr('Description')}
        rows={2}
        value={description}
        error={erreurs.description}
        onChange={(e) => {
          setDescription(e.target.value);
          effacer('description');
        }}
      />

      <Input
        label={tr('Poids réel (kg) (optionnel)')}
        hint={tr('Noté pour la manutention : il n’entre pas dans le prix d’un colis maritime.')}
        type="number"
        step="0.01"
        min="0.01"
        value={poids}
        error={erreurs.poids}
        onChange={(e) => {
          setPoids(e.target.value);
          effacer('poids');
        }}
      />

      <div>
        {verrouille && <p className="mb-1.5 flex justify-end">{verrou}</p>}
        <ChampsCbm mesures={cbm.mesures} erreurs={cbm.erreurs} changer={cbm.changer} disabled={verrouille} />
      </div>

      <ChampTarifM3
        valeur={tarifAccorde}
        changer={(v) => {
          setTarifAccorde(v);
          setErreurTarif(null);
        }}
        tarifDeBase={tarifApplique}
        libelleDeBase={tr('Tarif appliqué')}
        tarifNormal={tarifNormal}
        devise={devise}
        erreur={erreurTarif}
        disabled={verrouille}
      />

      <Input
        label={tr('Date de réception')}
        type="datetime-local"
        value={date}
        error={erreurs.date}
        onChange={(e) => {
          setDate(e.target.value);
          effacer('date');
        }}
      />

      {!verrouille && (cbmChange || tarifChange) && volume > 0 && (
        <p className="rounded-lg bg-cargo-500/10 px-3 py-2 text-sm text-night-800 dark:text-slate-200">
          {trx(
            '{0}Montant : {1} →',
            cbmChange &&
              tr(
                'CBM facturé : {0} → {1} m³{2} ·',
                formatCbm(volumeFactureInitial),
                formatCbm(volumeFacture),
                minimum && volume < minimum ? ' ' + tr('(minimum de {0} m³)', formatCbm(minimum)) : '',
              ) + ' ',
            montantTexte(montantInitial),
          )}{' '}
          <span className="font-semibold">
            {montantTexte(montantApercu)} {devise}
          </span>
        </p>
      )}

      <Input
        label={tr('Motif de la modification (obligatoire)')}
        value={motif}
        error={erreurs.motif}
        onChange={(e) => {
          setMotif(e.target.value);
          effacer('motif');
        }}
        placeholder={tr('Ex : erreur de mesure, mauvais client sélectionné')}
      />

      <Button variant="cargo" fullWidth loading={saving} disabled={!aDesChangements} onClick={enregistrer}>
        {aDesChangements ? tr('Enregistrer la modification') : tr('Aucune modification')}
      </Button>
    </div>
  );
}
