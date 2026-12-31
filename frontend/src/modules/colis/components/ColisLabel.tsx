import { tr, trx } from '@/lib/i18n';
import { QRCodeSVG } from 'qrcode.react';
import { Colis } from '../colis.api';
import { formatCbm } from '../cbm';

interface ColisLabelProps {
  colis: Colis;
}

// Destination imprimée selon le corridor du colis (Guinée par défaut)
const DESTINATION: Record<string, string> = {
  GN: 'Conakry',
  EU: tr('Europe'),
  US: tr('États-Unis'),
  CA: tr('Canada'),
};

// Étiquette imprimable au format standard fret 100x150mm (voir @media print ci-dessous).
// IMPORTANT : le contenu de `.colis-label` doit rester blanc/print-safe en toutes circonstances
// (pas de classes dark:) — c'est une étiquette physique, pas un panneau themé. Le conteneur
// englobant ci-dessous n'est qu'une présentation à l'écran (ombre/cadre) et n'affecte pas l'impression.
export function ColisLabel({ colis }: ColisLabelProps) {
  return (
    <div className="print:shadow-none print:rounded-none print:p-0 rounded-2xl shadow-card dark:shadow-card-dark p-3 bg-slate-100 dark:bg-night-700 flex justify-center">
      <div className="colis-label bg-white text-black border-2 border-black p-4 w-[100mm] h-[150mm] flex flex-col justify-between mx-auto">
        <div className="text-center border-b-2 border-black pb-2">
          <p className="font-bold text-lg tracking-wide">DSL AIR CARGO</p>
          <p className="text-xs">Guangzhou → {DESTINATION[colis.corridor ?? 'GN']}</p>
        </div>

        <div className="flex justify-center py-3">
          <QRCodeSVG value={colis.trackingId} size={140} />
        </div>

        <div className="text-center">
          <p className="text-xl font-bold tracking-widest">{colis.trackingId}</p>
        </div>

        <div className="text-sm space-y-1 border-t-2 border-black pt-2">
          <p>
            <span className="font-semibold">{tr('Client :')}</span> {colis.client.fullName}
          </p>
          {(colis.client.phoneWhatsapp || colis.client.phoneGn) && (
            <p>
              <span className="font-semibold">{tr('Téléphone :')}</span>{' '}
              {colis.client.phoneWhatsapp || colis.client.phoneGn}
            </p>
          )}
          <p>
            <span className="font-semibold">{tr('Code :')}</span> {colis.client.clientCode}
          </p>
          {Number(colis.poidsReelKg) > 0 && (
            <p>
              <span className="font-semibold">{tr('Poids réel :')}</span> {colis.poidsReelKg} kg
            </p>
          )}
          {colis.transport === 'MARITIME' && (
            <p>
              <span className="font-semibold">{tr('CBM :')}</span>{' '}
              {trx(
                '{0} m³ · {1} pièce{2}',
                formatCbm(Number(colis.volumeM3 ?? 0)),
                colis.nombrePieces ?? 1,
                (colis.nombrePieces ?? 1) > 1 ? 's' : '',
              )}
            </p>
          )}
          <p>
            <span className="font-semibold">{tr('Catégorie :')}</span>{' '}
            {colis.categorieTarif === 'STANDARD'
              ? tr('Standard')
              : colis.categorieTarif === 'RISQUE'
                ? tr('À risque')
                : colis.categorieTarif === 'GROS_VOLUME'
                  ? tr('Gros volume')
                  : colis.categorieTarif === 'MARITIME'
                    ? tr('Maritime')
                    : tr('Personnalisé')}
          </p>
          <p className="truncate">
            <span className="font-semibold">{tr('Description :')}</span> {colis.description}
          </p>
        </div>
      </div>
    </div>
  );
}
