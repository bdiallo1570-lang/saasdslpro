import { tr } from '@/lib/i18n';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { extractErrorMessage } from '@/lib/apiClient';
import { notify } from '@/ui';
import { Colis, getColisByTrackingId } from '../colis.api';
import { ColisActionsModal } from './ColisActionsModal';

// Numéro de suivi cliquable : ouvre la fiche du colis (paiement, reçus, documents, étiquette,
// statut, message au client, modification, historique) depuis n'importe quel écran où le colis
// apparaît. Le colis est relu à l'ouverture, pour agir toujours sur son état à jour.

interface LienColisProps {
  trackingId: string;
  // Onglet ouvert d'abord (ex. « paiement » depuis une liste d'encaissement)
  onglet?: string;
  // Après une action dans la fiche (liste à recharger)
  onUpdated?: (colis: Colis) => void;
  className?: string;
  children?: React.ReactNode;
}

export function LienColis({ trackingId, onglet, onUpdated, className, children }: LienColisProps) {
  const [colis, setColis] = useState<Colis | null>(null);
  const [chargement, setChargement] = useState(false);

  async function ouvrir(e: React.MouseEvent) {
    e.stopPropagation();
    setChargement(true);
    try {
      setColis(await getColisByTrackingId(trackingId));
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setChargement(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={ouvrir}
        disabled={chargement}
        title={tr('Ouvrir la fiche du colis : paiement, reçus, documents…')}
        className={
          className ??
          'font-medium text-sky-700 underline-offset-2 hover:underline disabled:opacity-60 dark:text-sky-400'
        }
      >
        {children ?? trackingId}
      </button>
      {/* Fenêtre rendue au niveau de la page : le numéro peut se trouver dans un paragraphe, une
          cellule ou une ligne à cocher (un clic dans la fenêtre ne doit pas cocher la ligne) */}
      {colis &&
        createPortal(
          <div onClick={(e) => e.stopPropagation()}>
            <ColisActionsModal
              colis={colis}
              ongletInitial={onglet}
              onClose={() => setColis(null)}
              onUpdated={(c) => {
                setColis(c);
                onUpdated?.(c);
              }}
            />
          </div>,
          document.body,
        )}
    </>
  );
}
