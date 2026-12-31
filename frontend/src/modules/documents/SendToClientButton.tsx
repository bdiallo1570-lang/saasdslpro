import { messageDocument } from './messagesClient';
import { tr } from '@/lib/i18n';
import { useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { Button, notify } from '@/ui';
import { extractErrorMessage } from '@/lib/apiClient';
import { copyToClipboard } from '@/lib/clipboard';
import {
  CorridorCodeDoc,
  CorridorDocumentType,
  DocumentType,
  ProformaColisType,
  getClientLink,
  publicPageUrl,
  whatsappUrl,
} from './documents.api';

interface SendToClientButtonProps {
  type: DocumentType | CorridorDocumentType | ProformaColisType;
  id: string;
  // Documents des corridors Europe, États-Unis et Canada uniquement
  corridor?: CorridorCodeDoc;
  // Proforma des colis reçus uniquement
  voie?: 'AERIEN' | 'MARITIME';
  // « link » : petit lien texte (listes compactes) ; par défaut un bouton
  appearance?: 'button' | 'link';
  // Libellé du bouton (« Envoyer au client » par défaut)
  label?: string;
}

// Envoie au client, sur WhatsApp, un lien personnel pour télécharger sa facture ou son reçu.
// Sans numéro enregistré, le lien est copié pour être transmis autrement.
export function SendToClientButton({
  type,
  id,
  corridor,
  voie,
  appearance = 'button',
  label,
}: SendToClientButtonProps) {
  const [loading, setLoading] = useState(false);

  async function handleClick() {
    // Onglet ouvert tout de suite (geste de l'utilisateur), sinon le navigateur bloquerait
    // l'ouverture de WhatsApp après l'attente du réseau.
    const tab = window.open('', '_blank');
    setLoading(true);
    try {
      const { token, summary } = await getClientLink(type, id, corridor, voie);
      const url = publicPageUrl(token);
      if (summary.clientTelephone && tab) {
        tab.location.href = whatsappUrl(summary.clientTelephone, messageDocument(summary, url));
      } else {
        tab?.close();
        const copied = await copyToClipboard(url);
        notify[copied ? 'success' : 'error'](
          copied
            ? tr("Ce client n'a pas de numéro enregistré : lien copié, à lui transmettre.")
            : tr('Lien du document : {0}', url),
        );
      }
    } catch (err) {
      tab?.close();
      notify.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  if (appearance === 'link') {
    return (
      <button
        type="button"
        onClick={handleClick}
        disabled={loading}
        className="inline-flex items-center gap-1 text-emerald-600 hover:underline disabled:opacity-50 dark:text-emerald-400"
      >
        <MessageCircle size={12} />
        {label ?? tr('Envoyer')}
      </button>
    );
  }

  return (
    <Button variant="secondary" size="sm" loading={loading} onClick={handleClick}>
      <MessageCircle size={14} className="mr-1.5 text-emerald-500" />
      {label ?? tr('Envoyer au client')}
    </Button>
  );
}
