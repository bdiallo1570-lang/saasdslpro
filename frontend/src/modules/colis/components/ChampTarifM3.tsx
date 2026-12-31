import { LOCALE, tr, trx } from '@/lib/i18n';
import { Input, Select } from '@/ui';
import { montant2 as argent } from '../cbm';

interface Props {
  // null : tarif de base ; sinon le tarif réduit en cours de saisie
  valeur: string | null;
  changer: (valeur: string | null) => void;
  // Tarif du choix par défaut (tarif des Réglages à la réception, tarif déjà appliqué en modification)
  tarifDeBase: number | null;
  libelleDeBase: string;
  // Tarif des Réglages : un tarif accordé ne peut pas le dépasser
  tarifNormal: number | null;
  devise: string;
  erreur?: string | null;
  disabled?: boolean;
}

// Tarif au m³ d'un colis maritime : le tarif normal, ou un tarif réduit accordé à un client
export function ChampTarifM3(p: Props) {
  const reduction = p.valeur && p.tarifNormal ? p.tarifNormal - Number(p.valeur) : 0;
  return (
    <fieldset disabled={p.disabled} className="space-y-3 disabled:opacity-60">
      <Select
        label={tr('Tarif du CBM')}
        value={p.valeur === null ? 'base' : 'autre'}
        onChange={(e) => p.changer(e.target.value === 'autre' ? '' : null)}
      >
        <option value="base">
          {p.libelleDeBase}
          {p.tarifDeBase ? ` : ${argent(p.tarifDeBase)} ${p.devise}/m³` : ''}
        </option>
        <option value="autre">{tr('Autre tarif (client avec réduction)')}</option>
      </Select>
      {p.valeur !== null && (
        <div>
          <Input
            label={tr('Tarif accordé ({0}/m³)', p.devise)}
            type="number"
            min="0.01"
            step="0.01"
            inputMode="decimal"
            required
            value={p.valeur}
            error={p.erreur ?? undefined}
            onChange={(e) => p.changer(e.target.value)}
          />
          {p.tarifNormal !== null && !p.erreur && (
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              {trx(
                'Tarif normal : {0} {1}/m³{2}',
                argent(p.tarifNormal),
                p.devise,
                reduction > 0 &&
                  ' ' +
                    tr(
                      '· réduction de {0} {1}/m³ (−{2} %)',
                      argent(reduction),
                      p.devise,
                      ((reduction / p.tarifNormal) * 100).toLocaleString(LOCALE, { maximumFractionDigits: 1 }),
                    ),
              )}
            </p>
          )}
        </div>
      )}
    </fieldset>
  );
}
