import { tr } from '@/lib/i18n';
import { FormEvent, useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { apiClient, ApiResponse, extractErrorMessage } from '@/lib/apiClient';
import { Button, Input, Modal, notify } from '@/ui';
import { onChangePasswordOpen } from './commandEvents';
import { z } from 'zod';
import { motDePasseSolide, useValidation } from '@/lib/validation';

// Mêmes règles que le serveur (backend auth.schema.ts : changePasswordSchema), plus la confirmation
const schema = z
  .object({
    current: z.string().min(1, tr('Mot de passe actuel requis.')),
    next: motDePasseSolide,
    confirm: z.string(),
  })
  .refine((d) => d.next !== d.current, {
    message: tr("Le nouveau mot de passe doit être différent de l'actuel."),
    path: ['next'],
  })
  .refine((d) => d.confirm === d.next, {
    message: tr('Les deux mots de passe ne correspondent pas.'),
    path: ['confirm'],
  });

const RULES = [
  { label: tr('10 caractères minimum'), test: (v: string) => v.length >= 10 },
  { label: tr('Au moins une lettre'), test: (v: string) => /[A-Za-z]/.test(v) },
  { label: tr('Au moins un chiffre'), test: (v: string) => /\d/.test(v) },
];

// « Changer mon mot de passe » (menu utilisateur). L'ancien mot de passe est exigé ; le serveur
// ferme alors toutes les sessions et renvoie une nouvelle session pour cet appareil.
export function ChangePasswordModal() {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const { erreurs, valider, effacer, setErreurs } = useValidation(schema);

  useEffect(
    () =>
      onChangePasswordOpen(() => {
        setCurrent('');
        setNext('');
        setConfirm('');
        setErreurs({});
        setOpen(true);
      }),
    [setErreurs],
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!valider({ current, next, confirm })) return;
    setSaving(true);
    try {
      const res = await apiClient.post<ApiResponse<{ accessToken: string; refreshToken: string }>>(
        '/auth/password/change',
        { currentPassword: current, newPassword: next },
      );
      // Les anciennes sessions sont fermées côté serveur : on garde la nouvelle
      localStorage.setItem('dsl_access_token', res.data.data!.accessToken);
      localStorage.setItem('dsl_refresh_token', res.data.data!.refreshToken);
      notify.success(tr('Mot de passe modifié. Vos autres appareils sont déconnectés.'));
      setOpen(false);
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => setOpen(false)}
      title={tr('Changer mon mot de passe')}
      maxWidthClassName="max-w-sm"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Input
          label={tr('Mot de passe actuel')}
          type="password"
          autoComplete="current-password"
          value={current}
          error={erreurs.current}
          onChange={(e) => {
            setCurrent(e.target.value);
            effacer('current');
          }}
        />
        <Input
          label={tr('Nouveau mot de passe')}
          type="password"
          autoComplete="new-password"
          value={next}
          error={erreurs.next}
          onChange={(e) => {
            setNext(e.target.value);
            effacer('next');
          }}
        />
        <ul className="space-y-1 text-xs">
          {RULES.map((r) => {
            const ok = r.test(next);
            return (
              <li
                key={r.label}
                className={`flex items-center gap-1.5 ${ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-400'}`}
              >
                {ok ? <Check size={13} /> : <X size={13} />}
                {r.label}
              </li>
            );
          })}
        </ul>
        <Input
          label={tr('Confirmer le nouveau mot de passe')}
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => {
            setConfirm(e.target.value);
            effacer('confirm');
          }}
          error={
            erreurs.confirm ??
            (confirm && confirm !== next ? tr('Les deux mots de passe ne correspondent pas.') : undefined)
          }
        />
        <Button type="submit" fullWidth loading={saving}>
          {tr('Enregistrer le nouveau mot de passe')}
        </Button>
      </form>
    </Modal>
  );
}
