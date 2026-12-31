import { tr } from '@/lib/i18n';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { KeyRound, Mail, Phone, Plus, UserCog } from 'lucide-react';
import { z } from 'zod';
import { AppShell } from '@/layout/AppShell';
import { Badge, Button, Card, Input, Modal, PageHeader, Select, notify } from '@/ui';
import { extractErrorMessage } from '@/lib/apiClient';
import { useAuth } from '@/context/AuthContext';
import { ROLE_NAMES } from '@/lib/roles';
import { motDePasseSolide, texteRequis, useValidation } from '@/lib/validation';
import { ESPACES, Espace } from '@/layout/espaces';
import { creerMembre, listEquipe, MembreEquipe, modifierMembre } from '../equipe.api';

// Équipe (Admin) : comptes des agents et caissiers, et corridors où chacun travaille. Un agent
// destination rattaché à l'Europe ne voit que l'espace Europe ; l'Agent Guinée reste en Guinée ;
// l'Admin et l'Agent Chine voient tous les corridors.

const ROLES: { nom: string; aide: string }[] = [
  {
    nom: ROLE_NAMES.AGENT_DESTINATION,
    aide: tr('Sur place dans un ou plusieurs corridors : arrivée, livraison, encaissement.'),
  },
  { nom: ROLE_NAMES.CAISSIER, aide: tr('Encaissements et caisse des corridors choisis (Guinée si aucun).') },
  { nom: ROLE_NAMES.AGENT_CHINE, aide: tr('Réception des colis à Guangzhou, pour toutes les destinations.') },
  { nom: ROLE_NAMES.AGENT_GUINEE, aide: tr('Entrepôt de Madina, caisse et livraisons en Guinée.') },
  { nom: ROLE_NAMES.ADMIN, aide: tr('Accès complet à tous les corridors et aux réglages.') },
];

const AVEC_RATTACHEMENT = new Set<string>([ROLE_NAMES.AGENT_DESTINATION, ROLE_NAMES.CAISSIER]);

const nomCorridor = (c: Espace) => ESPACES.find((e) => e.code === c)?.label.replace('Chine → ', '') ?? c;

export default function EquipePage() {
  const { user } = useAuth();
  const [membres, setMembres] = useState<MembreEquipe[] | null>(null);
  const [creation, setCreation] = useState(false);
  const [edition, setEdition] = useState<MembreEquipe | null>(null);

  const charger = useCallback(() => {
    listEquipe()
      .then(setMembres)
      .catch((err) => notify.error(extractErrorMessage(err)));
  }, []);
  useEffect(() => charger(), [charger]);

  return (
    <AppShell>
      <PageHeader
        title={tr('Équipe')}
        description={tr(
          'Comptes de l’équipe et corridors où chacun travaille. Un agent ne voit que les corridors auxquels il est rattaché.',
        )}
        actions={
          <Button variant="cargo" onClick={() => setCreation(true)}>
            <Plus size={16} /> {tr('Nouveau membre')}
          </Button>
        }
      />

      {!membres ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-2xl bg-slate-100 dark:bg-night-800" />
          ))}
        </div>
      ) : (
        <Card className="divide-y divide-slate-100 p-0 dark:divide-night-700">
          {membres.map((m) => (
            <div key={m.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-medium text-night-900 dark:text-slate-100">
                  {m.fullName}
                  {m.id === user?.id && <span className="text-xs font-normal text-slate-500">{tr('(vous)')}</span>}
                  {!m.isActive && <Badge tone="red">{tr('Désactivé')}</Badge>}
                </p>
                <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <Phone size={12} /> {m.phoneNumber}
                  </span>
                  {m.email && (
                    <span className="inline-flex items-center gap-1">
                      <Mail size={12} /> {m.email}
                    </span>
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                <Badge tone={m.role === ROLE_NAMES.AGENT_DESTINATION ? 'cargo' : 'slate'}>{tr(m.role)}</Badge>
                {m.corridorsEffectifs.length === 4 ? (
                  <Badge tone="sky">{tr('Tous les corridors')}</Badge>
                ) : m.corridorsEffectifs.length === 0 ? (
                  <Badge tone="amber">{tr('Aucun corridor')}</Badge>
                ) : (
                  m.corridorsEffectifs.map((c) => (
                    <Badge key={c} tone="sky">
                      {nomCorridor(c)}
                    </Badge>
                  ))
                )}
                <Button variant="secondary" size="sm" onClick={() => setEdition(m)}>
                  <UserCog size={14} /> {tr('Modifier')}
                </Button>
              </div>
            </div>
          ))}
        </Card>
      )}

      <NouveauMembreModal
        open={creation}
        onClose={() => setCreation(false)}
        onCree={(m) => {
          setCreation(false);
          notify.success(tr('Compte de {0} créé.', m.fullName));
          charger();
        }}
      />
      {edition && (
        <ModifierMembreModal
          membre={edition}
          estMoi={edition.id === user?.id}
          onClose={() => setEdition(null)}
          onModifie={(m) => {
            setEdition(null);
            notify.success(tr('Compte de {0} mis à jour.', m.fullName));
            charger();
          }}
        />
      )}
    </AppShell>
  );
}

// Cases à cocher des corridors (pour l'Agent destination et le Caissier)
function ChoixCorridors({
  valeur,
  onChange,
  erreur,
  sansGuinee = false,
}: {
  valeur: Espace[];
  onChange: (v: Espace[]) => void;
  erreur?: string;
  // Agent destination : la Guinée a son propre rôle (Agent Guinée)
  sansGuinee?: boolean;
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-night-700 dark:text-slate-300">{tr('Corridors')}</legend>
      <div className="grid grid-cols-2 gap-2">
        {ESPACES.filter((e) => !sansGuinee || e.code !== 'GN').map((e) => {
          const coche = valeur.includes(e.code);
          return (
            <label
              key={e.code}
              className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors ${
                coche
                  ? 'border-cargo-400 bg-cargo-50 text-night-900 dark:border-cargo-500/60 dark:bg-cargo-500/10 dark:text-slate-100'
                  : 'border-slate-300 text-slate-700 dark:border-night-600 dark:text-slate-300'
              }`}
            >
              <input
                type="checkbox"
                className="accent-cargo-500"
                checked={coche}
                onChange={() => onChange(coche ? valeur.filter((c) => c !== e.code) : [...valeur, e.code])}
              />
              {nomCorridor(e.code)}
            </label>
          );
        })}
      </div>
      {erreur && (
        <p role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">
          {erreur}
        </p>
      )}
    </fieldset>
  );
}

const schemaCreation = z
  .object({
    fullName: texteRequis(tr('Indiquez le nom complet.'), 2),
    phoneNumber: texteRequis(tr('Indiquez le numéro de téléphone.'), 6),
    email: z.union([z.literal(''), z.string().trim().email(tr('Adresse email invalide.'))]),
    roleName: z.string(),
    corridors: z.array(z.string()),
    motDePasse: motDePasseSolide,
  })
  .refine((v) => v.roleName !== ROLE_NAMES.AGENT_DESTINATION || v.corridors.some((c) => c !== 'GN'), {
    message: tr('Choisissez au moins un corridor hors Guinée pour cet agent.'),
    path: ['corridors'],
  });

function NouveauMembreModal({
  open,
  onClose,
  onCree,
}: {
  open: boolean;
  onClose: () => void;
  onCree: (m: MembreEquipe) => void;
}) {
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [roleName, setRoleName] = useState<string>(ROLE_NAMES.AGENT_DESTINATION);
  const [corridors, setCorridors] = useState<Espace[]>([]);
  const [motDePasse, setMotDePasse] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const v = useValidation(schemaCreation);

  useEffect(() => {
    if (!open) return;
    setFullName('');
    setPhoneNumber('');
    setEmail('');
    setRoleName(ROLE_NAMES.AGENT_DESTINATION);
    setCorridors([]);
    setMotDePasse('');
    v.setErreurs({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    if (!v.valider({ fullName, phoneNumber, email, roleName, corridors, motDePasse })) return;
    setEnvoi(true);
    try {
      onCree(
        await creerMembre({
          fullName: fullName.trim(),
          phoneNumber: phoneNumber.trim(),
          email: email.trim() || undefined,
          roleName,
          corridors: AVEC_RATTACHEMENT.has(roleName)
            ? corridors.filter((c) => roleName !== ROLE_NAMES.AGENT_DESTINATION || c !== 'GN')
            : [],
          motDePasse,
        }),
      );
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setEnvoi(false);
    }
  }

  const aide = ROLES.find((r) => r.nom === roleName)?.aide;

  return (
    <Modal open={open} onClose={onClose} title={tr('Nouveau membre de l’équipe')}>
      <form onSubmit={envoyer} noValidate className="space-y-4">
        <Input
          label={tr('Nom complet')}
          value={fullName}
          error={v.erreurs.fullName}
          onChange={(e) => {
            setFullName(e.target.value);
            v.effacer('fullName');
          }}
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label={tr('Téléphone (identifiant de connexion)')}
            inputMode="tel"
            placeholder="+32 470 12 34 56"
            value={phoneNumber}
            error={v.erreurs.phoneNumber}
            onChange={(e) => {
              setPhoneNumber(e.target.value);
              v.effacer('phoneNumber');
            }}
          />
          <Input
            label={tr('Email (facultatif)')}
            type="email"
            value={email}
            error={v.erreurs.email}
            onChange={(e) => {
              setEmail(e.target.value);
              v.effacer('email');
            }}
          />
        </div>
        <Select label={tr('Rôle')} value={roleName} hint={aide} onChange={(e) => setRoleName(e.target.value)}>
          {ROLES.map((r) => (
            <option key={r.nom} value={r.nom}>
              {r.nom}
            </option>
          ))}
        </Select>
        {AVEC_RATTACHEMENT.has(roleName) && (
          <ChoixCorridors
            sansGuinee={roleName === ROLE_NAMES.AGENT_DESTINATION}
            valeur={corridors}
            onChange={(c) => {
              setCorridors(c);
              v.effacer('corridors');
            }}
            erreur={v.erreurs.corridors}
          />
        )}
        <Input
          label={tr('Mot de passe provisoire')}
          type="text"
          autoComplete="off"
          hint={tr(
            '10 caractères au moins, avec une lettre et un chiffre. Transmettez-le à la personne : elle pourra le changer.',
          )}
          value={motDePasse}
          error={v.erreurs.motDePasse}
          onChange={(e) => {
            setMotDePasse(e.target.value);
            v.effacer('motDePasse');
          }}
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {tr('Annuler')}
          </Button>
          <Button type="submit" variant="cargo" loading={envoi}>
            {tr('Créer le compte')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function ModifierMembreModal({
  membre,
  estMoi,
  onClose,
  onModifie,
}: {
  membre: MembreEquipe;
  estMoi: boolean;
  onClose: () => void;
  onModifie: (m: MembreEquipe) => void;
}) {
  const [roleName, setRoleName] = useState(membre.role);
  const [corridors, setCorridors] = useState<Espace[]>(membre.corridors);
  const [isActive, setIsActive] = useState(membre.isActive);
  const [motDePasse, setMotDePasse] = useState('');
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  const [envoi, setEnvoi] = useState(false);

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    const nouvelles: Record<string, string> = {};
    if (roleName === ROLE_NAMES.AGENT_DESTINATION && !corridors.some((c) => c !== 'GN')) {
      nouvelles.corridors = tr('Choisissez au moins un corridor hors Guinée pour cet agent.');
    }
    if (motDePasse) {
      const r = motDePasseSolide.safeParse(motDePasse);
      if (!r.success) nouvelles.motDePasse = r.error.issues[0].message;
    }
    setErreurs(nouvelles);
    if (Object.keys(nouvelles).length) return;
    setEnvoi(true);
    try {
      onModifie(
        await modifierMembre(membre.id, {
          ...(roleName !== membre.role ? { roleName } : {}),
          corridors: AVEC_RATTACHEMENT.has(roleName)
            ? corridors.filter((c) => roleName !== ROLE_NAMES.AGENT_DESTINATION || c !== 'GN')
            : [],
          ...(isActive !== membre.isActive ? { isActive } : {}),
          ...(motDePasse ? { motDePasse } : {}),
        }),
      );
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={tr('Modifier : {0}', membre.fullName)}>
      <form onSubmit={envoyer} noValidate className="space-y-4">
        <Select
          label={tr('Rôle')}
          value={roleName}
          disabled={estMoi}
          hint={
            estMoi ? tr('Vous ne pouvez pas changer votre propre rôle.') : ROLES.find((r) => r.nom === roleName)?.aide
          }
          onChange={(e) => setRoleName(e.target.value)}
        >
          {ROLES.map((r) => (
            <option key={r.nom} value={r.nom}>
              {r.nom}
            </option>
          ))}
        </Select>
        {AVEC_RATTACHEMENT.has(roleName) && (
          <ChoixCorridors
            valeur={corridors}
            onChange={setCorridors}
            erreur={erreurs.corridors}
            sansGuinee={roleName === ROLE_NAMES.AGENT_DESTINATION}
          />
        )}
        <label className="flex items-center gap-3 text-sm text-night-800 dark:text-slate-200">
          <input
            type="checkbox"
            className="accent-cargo-500"
            checked={isActive}
            disabled={estMoi}
            onChange={(e) => setIsActive(e.target.checked)}
          />
          {tr('Compte actif (décocher empêche la connexion et ferme les sessions ouvertes)')}
        </label>
        <Input
          label={tr('Nouveau mot de passe (facultatif)')}
          type="text"
          autoComplete="off"
          hint={tr('Laissez vide pour garder le mot de passe actuel.')}
          value={motDePasse}
          error={erreurs.motDePasse}
          onChange={(e) => setMotDePasse(e.target.value)}
        />
        <p className="flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400">
          <KeyRound size={13} className="mt-0.5 shrink-0" />
          {tr(
            'Un changement de rôle, une désactivation ou un nouveau mot de passe déconnecte la personne de ses appareils.',
          )}
        </p>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {tr('Annuler')}
          </Button>
          <Button type="submit" variant="cargo" loading={envoi}>
            {tr('Enregistrer')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
