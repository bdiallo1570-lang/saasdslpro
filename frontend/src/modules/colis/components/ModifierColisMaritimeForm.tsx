import { useEffect, useMemo, useState } from 'react';
import { Lock } from 'lucide-react';
import { z } from 'zod';
import { ClientPicker } from '@/modules/clients/components/ClientPicker';
import { Client } from '@/modules/clients/clients.api';
import { Colis, ModifierColisInput, modifierColis, dateReceptionEffective } from '../colis.api';
import { getProfil } from '@/modules/corridors/corridors.api';
import { extractErrorMessage } from '@/lib/apiClient';
import { Button, Input, Textarea, notify } from '@/ui';
import { nombrePositif, texteRequis, useValidation } from '@/lib/validation';

const DIMENSIONS = ['longueur', 'largeur', 'hauteur'] as const;

// Mêmes règles que le serveur (backend colis.modification.ts : modifierColisMaritime) : un colis
// maritime reste facturé au m³, ses trois dimensions sont donc obligatoires
const schema = z
  .object({
    description: texteRequis('La description est requise.', 2),
    poids: nombrePositif('Le poids réel doit être supérieur à 0.'),
    longueur: nombrePositif('La longueur est obligatoire (colis facturé au m³).'),
    largeur: nombrePositif('La largeur est obligatoire (colis facturé au m³).'),
    hauteur: nombrePositif('La hauteur est obligatoire (colis facturé au m³).'),
    date: z.string(),
    motif: z.string().trim().min(3, 'Indiquez le motif de la modification (3 caractères minimum).'),
  })
  .superRefine((d, ctx) => {
    if (d.date && new Date(d.date).getTime() > Date.now() + 60_000) {
      ctx.addIssue({ code: 'custom', path: ['date'], message: 'La date de réception ne peut pas être dans le futur.' });
    }
  });

const versChampDate = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const texte = (v: string | number | null | undefined) => (v === null || v === undefined ? '' : String(Number(v)));
const m3 = (v: number) => v.toLocaleString('fr-FR', { maximumFractionDigits: 3 });
const montantTexte = (v: number) => v.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

interface Props {
  colis: Colis;
  onUpdated: (colis: Colis) => void;
}

// Correction d'un colis maritime (Admin, Agent Chine) : pas de catégorie ni de prix au kilo. Un
// changement de dimensions recalcule le volume facturé (minimum des Réglages compris) au tarif au
// m³ déjà appliqué. Dès qu'un acompte est versé ou que la facture du conteneur est émise, les
// dimensions et le client sont figés (verrous appliqués aussi côté serveur).
export function ModifierColisMaritimeForm({ colis, onUpdated }: Props) {
  const poidsInitial = Number(colis.poidsReelKg);
  const montantInitial = Number(colis.montantEstime ?? 0);
  const volumeFactureInitial = Number(colis.volumeFactureM3 ?? 0);
  const prixM3 = volumeFactureInitial > 0 ? montantInitial / volumeFactureInitial : 0;
  const devise = colis.currency ?? 'USD';
  const dateInitiale = versChampDate(dateReceptionEffective(colis));

  const [client, setClient] = useState<Client | null>(colis.client as Client);
  const [description, setDescription] = useState(colis.description);
  const [poids, setPoids] = useState(String(poidsInitial));
  const [longueur, setLongueur] = useState(texte(colis.longueurCm));
  const [largeur, setLargeur] = useState(texte(colis.largeurCm));
  const [hauteur, setHauteur] = useState(texte(colis.hauteurCm));
  const [date, setDate] = useState(dateInitiale);
  const [motif, setMotif] = useState('');
  const [minimum, setMinimum] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const { erreurs, valider, effacer } = useValidation(schema);
  const erreurDimensions = erreurs.longueur ?? erreurs.largeur ?? erreurs.hauteur;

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
    return () => {
      actif = false;
    };
  }, [colis.corridor]);

  const changements = useMemo(() => {
    const c: Omit<ModifierColisInput, 'motif'> = {};
    const dim = (v: string, avant: string | number | null | undefined) =>
      v.trim() !== '' && Number(v) !== (avant == null ? null : Number(avant));
    if (client && client.id !== colis.client.id) c.clientId = client.id;
    if (description.trim() !== colis.description) c.description = description.trim();
    if (Number(poids) !== poidsInitial) c.poidsReelKg = Number(poids);
    if (dim(longueur, colis.longueurCm)) c.longueurCm = Number(longueur);
    if (dim(largeur, colis.largeurCm)) c.largeurCm = Number(largeur);
    if (dim(hauteur, colis.hauteurCm)) c.hauteurCm = Number(hauteur);
    if (date && date !== dateInitiale) c.dateReception = new Date(date).toISOString();
    return c;
  }, [client, description, poids, longueur, largeur, hauteur, date, colis, poidsInitial, dateInitiale]);
  const aDesChangements = Object.keys(changements).length > 0;

  // Aperçu : même calcul que le serveur (volume, minimum, tarif au m³ déjà appliqué)
  const dimensionsChangent =
    changements.longueurCm !== undefined || changements.largeurCm !== undefined || changements.hauteurCm !== undefined;
  const volume = Math.round(((Number(longueur) || 0) * (Number(largeur) || 0) * (Number(hauteur) || 0)) / 100) / 10_000;
  const volumeFacture = Math.max(volume, minimum ?? 0);
  const montantApercu = Math.round(volumeFacture * prixM3 * 100) / 100;

  async function enregistrer() {
    if (!aDesChangements) return;
    if (!valider({ description, poids, longueur, largeur, hauteur, date, motif })) return;
    setSaving(true);
    try {
      const updated = await modifierColis(colis.trackingId, { ...changements, motif: motif.trim() });
      notify.success('Modification enregistrée dans l’historique du colis.');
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
  const dimension = (
    cle: (typeof DIMENSIONS)[number],
    libelle: string,
    valeur: string,
    changer: (v: string) => void,
  ) => (
    <Input
      type="number"
      min="0"
      placeholder={libelle}
      aria-label={`${libelle} (cm)`}
      aria-invalid={erreurs[cle] ? true : undefined}
      className={erreurs[cle] ? 'border-red-400' : ''}
      value={valeur}
      onChange={(e) => {
        changer(e.target.value);
        effacer(...DIMENSIONS);
      }}
    />
  );

  return (
    <div className="space-y-4">
      {verrouille && (
        <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
          {facture
            ? 'La facture du conteneur est émise : les dimensions et le client ne changent plus (corrigez la facture si besoin).'
            : 'Un acompte a déjà été versé : les dimensions et le client ne changent plus.'}
        </p>
      )}

      <div>
        <p className="mb-1.5 flex items-center justify-between text-sm font-medium text-night-700 dark:text-slate-300">
          Client {verrouille && verrou}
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
        label="Description"
        rows={2}
        value={description}
        error={erreurs.description}
        onChange={(e) => {
          setDescription(e.target.value);
          effacer('description');
        }}
      />

      <Input
        label="Poids réel (kg)"
        hint="Noté pour la manutention : il n’entre pas dans le prix d’un colis maritime."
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

      <fieldset disabled={verrouille} className="disabled:opacity-60">
        <p className="mb-1.5 flex items-center justify-between text-sm font-medium text-night-700 dark:text-slate-300">
          Dimensions (cm) {verrouille && verrou}
        </p>
        <div className="grid grid-cols-3 gap-2">
          {dimension('longueur', 'Longueur', longueur, setLongueur)}
          {dimension('largeur', 'Largeur', largeur, setLargeur)}
          {dimension('hauteur', 'Hauteur', hauteur, setHauteur)}
        </div>
        {erreurDimensions && (
          <p role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">
            {erreurDimensions}
          </p>
        )}
      </fieldset>

      <Input
        label="Date de réception"
        type="datetime-local"
        value={date}
        error={erreurs.date}
        onChange={(e) => {
          setDate(e.target.value);
          effacer('date');
        }}
      />

      {!verrouille && dimensionsChangent && volume > 0 && (
        <p className="rounded-lg bg-cargo-500/10 px-3 py-2 text-sm text-night-800 dark:text-slate-200">
          Volume facturé : {m3(volumeFactureInitial)} → {m3(volumeFacture)} m³
          {minimum && volume < minimum ? ` (minimum de ${m3(minimum)} m³)` : ''} · Montant :{' '}
          {montantTexte(montantInitial)} →{' '}
          <span className="font-semibold">
            {montantTexte(montantApercu)} {devise}
          </span>
        </p>
      )}

      <Input
        label="Motif de la modification (obligatoire)"
        value={motif}
        error={erreurs.motif}
        onChange={(e) => {
          setMotif(e.target.value);
          effacer('motif');
        }}
        placeholder="Ex : erreur de mesure, mauvais client sélectionné"
      />

      <Button variant="cargo" fullWidth loading={saving} disabled={!aDesChangements} onClick={enregistrer}>
        {aDesChangements ? 'Enregistrer la modification' : 'Aucune modification'}
      </Button>
    </div>
  );
}
