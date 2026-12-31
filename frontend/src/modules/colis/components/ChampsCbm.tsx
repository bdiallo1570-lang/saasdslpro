import { tr, trx } from '@/lib/i18n';
import { Calculator } from 'lucide-react';
import { Input } from '@/ui';
import { cbmDesDimensions, ErreursCbm, formatCbm, MesuresCbm } from '../cbm';

interface ChampsCbmProps {
  mesures: MesuresCbm;
  erreurs: ErreursCbm;
  changer: (cle: keyof MesuresCbm, valeur: string) => void;
  disabled?: boolean;
}

// Volume d'un colis maritime : le CBM d'abord, puis l'aide facultative qui le calcule
// (longueur × largeur × hauteur × nombre de pièces de mêmes dimensions)
export function ChampsCbm({ mesures, erreurs, changer, disabled }: ChampsCbmProps) {
  const calcule = cbmDesDimensions(mesures);
  const parPiece = cbmDesDimensions({ ...mesures, pieces: '1' });
  const pieces = Number(mesures.pieces);
  const different = calcule !== null && Number(mesures.cbm) !== calcule;

  const nombre = (cle: 'longueur' | 'largeur' | 'hauteur' | 'pieces', label: string) => (
    <Input
      label={label}
      type="number"
      min={cle === 'pieces' ? '1' : '0.1'}
      step={cle === 'pieces' ? '1' : '0.1'}
      inputMode={cle === 'pieces' ? 'numeric' : 'decimal'}
      value={mesures[cle]}
      onChange={(e) => changer(cle, e.target.value)}
    />
  );

  return (
    <fieldset disabled={disabled} className="space-y-3 disabled:opacity-60">
      <Input
        label="CBM (m³)"
        hint={tr('C’est le volume qui fixe le prix.')}
        type="number"
        min="0.0001"
        step="0.0001"
        inputMode="decimal"
        required
        placeholder={tr('Ex : 1.25')}
        value={mesures.cbm}
        error={erreurs.cbm}
        onChange={(e) => changer('cbm', e.target.value)}
      />

      <div className="rounded-xl border border-dashed border-slate-300 p-3 dark:border-night-600">
        <p className="mb-2 flex items-center gap-2 text-sm font-medium text-night-700 dark:text-slate-300">
          <Calculator size={15} className="shrink-0 text-slate-400" aria-hidden="true" />
          <span>
            {tr('Calculer le CBM')}{' '}
            <span className="font-normal text-slate-500 dark:text-slate-400">{tr('(facultatif)')}</span>
          </span>
        </p>
        <div className="grid grid-cols-2 gap-2">
          {nombre('longueur', tr('Longueur (cm)'))}
          {nombre('largeur', tr('Largeur (cm)'))}
          {nombre('hauteur', tr('Hauteur (cm)'))}
          {nombre('pieces', tr('Nb de pièces'))}
        </div>
        {erreurs.dimensions || erreurs.pieces ? (
          <p role="alert" className="mt-2 text-xs text-red-600 dark:text-red-400">
            {erreurs.dimensions ?? tr('Nombre de pièces : {0}', erreurs.pieces)}
          </p>
        ) : calcule !== null ? (
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            {pieces > 1 && parPiece !== null && <>{trx('{0} pièces × {1} m³ =', pieces, formatCbm(parPiece))} </>}
            <strong className="tabular-nums text-night-900 dark:text-slate-100">{formatCbm(calcule)} m³</strong>
            {different && (
              <button
                type="button"
                onClick={() => changer('cbm', String(calcule))}
                className="ml-2 text-xs font-medium text-sky-700 underline underline-offset-2 dark:text-sky-400"
              >
                {tr('Utiliser ce CBM')}
              </button>
            )}
          </p>
        ) : (
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {tr('Dimensions d’une pièce ; toutes les pièces comptées ont les mêmes.')}
          </p>
        )}
      </div>
    </fieldset>
  );
}
