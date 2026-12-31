import { tr } from '@/lib/i18n';
import { useState } from 'react';
import { Eye } from 'lucide-react';
import { Button, notify } from '@/ui';
import { apiClient, extractErrorMessage } from '@/lib/apiClient';
import type { Colis } from '../colis.api';
import { SendToClientButton } from '@/modules/documents/SendToClientButton';

// Facture proforma du client d'un colis, dès la réception : tous ses colis de la même voie pas encore
// facturés, avec un seul total. À consulter (puis imprimer ou enregistrer) ou à envoyer sur WhatsApp.
export function ProformaColis({ colis }: { colis: Pick<Colis, 'trackingId' | 'corridor' | 'transport'> }) {
  // Destination du colis, parfois différente de l'espace ouvert (réception à Guangzhou)
  const corridor = colis.corridor ?? 'GN';
  const voie = colis.transport ?? 'AERIEN';
  const [enCours, setEnCours] = useState(false);

  async function voir() {
    // Onglet ouvert pendant le clic, sinon le navigateur le bloquerait après l'attente du réseau
    const onglet = window.open('', '_blank');
    setEnCours(true);
    try {
      const res = await apiClient.get(`/colis/${colis.trackingId}/proforma/pdf`, {
        responseType: 'blob',
        headers: { 'X-Corridor': corridor, 'X-Transport': voie },
      });
      const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      if (onglet) onglet.location.href = url;
      else window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 10 * 60 * 1000);
    } catch (err) {
      onglet?.close();
      notify.error(extractErrorMessage(err));
    } finally {
      setEnCours(false);
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" size="sm" loading={enCours} onClick={voir}>
        <Eye size={14} className="mr-1.5" /> {tr('Voir la proforma')}
      </Button>
      <SendToClientButton type="pcolis" id={colis.trackingId} corridor={corridor} voie={voie} />
    </div>
  );
}
