import { tr } from '@/lib/i18n';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer } from 'lucide-react';
import { Button } from '@/ui';
import type { Colis } from '../colis.api';
import { ColisLabel } from './ColisLabel';

// Impression de l'étiquette d'un colis, depuis une page ou une fenêtre : une copie est rendue au niveau
// de la page (sinon la fenêtre la couperait ; voir index.css, @media print), puis retirée une fois la
// boîte d'impression fermée.
export function ImprimerEtiquette({ colis, principal = false }: { colis: Colis; principal?: boolean }) {
  const [impression, setImpression] = useState(false);

  useEffect(() => {
    if (!impression) return;
    const fin = () => setImpression(false);
    window.addEventListener('afterprint', fin);
    const t = setTimeout(() => window.print(), 50);
    return () => {
      clearTimeout(t);
      window.removeEventListener('afterprint', fin);
    };
  }, [impression]);

  return (
    <>
      {principal ? (
        <Button variant="cargo" fullWidth onClick={() => setImpression(true)}>
          {tr("Imprimer l'étiquette")}
        </Button>
      ) : (
        <Button variant="secondary" size="sm" onClick={() => setImpression(true)}>
          <Printer size={14} className="mr-1.5" /> {tr('Imprimer')}
        </Button>
      )}
      {impression &&
        createPortal(
          <div
            aria-hidden="true"
            className="impression-etiquette pointer-events-none fixed left-0 top-0 opacity-0 print:opacity-100"
          >
            <ColisLabel colis={colis} />
          </div>,
          document.body,
        )}
    </>
  );
}
