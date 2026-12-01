import { useEffect, useState } from 'react';
import { CheckCircle2, Download, Eye } from 'lucide-react';
import { Button, Input, Modal, Select, Textarea, notify } from '@/ui';
import { extractErrorMessage } from '@/lib/apiClient';
import { SendToClientButton } from '@/modules/documents/SendToClientButton';
import {
  annulerFacture,
  CorridorCode,
  encaisser,
  FactureCorridor,
  Methode,
  METHODE_LABELS,
  montant,
  Paiement,
  telechargerPdf,
  voirPdf,
} from './corridors.api';

const nombre = (v: string) => Number(v.replace(',', '.').replace(/\s/g, ''));
// Date du jour au format AAAA-MM-JJ, en heure locale (toISOString décalerait la date le soir)
const aujourdhui = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

interface ModalFactureProps {
  corridor: CorridorCode;
  facture: FactureCorridor | null;
  onClose: () => void;
  onSaved: () => void;
}

// Encaissement d'une facture de corridor : donne un reçu numéroté (REC-EU-…), proposé aussitôt au
// téléchargement et à l'envoi au client. Le montant ne peut pas dépasser le reste à payer (pas de
// trop-perçu sur ces corridors).
export function EncaissementModal({ corridor, facture, onClose, onSaved }: ModalFactureProps) {
  const [valeur, setValeur] = useState('');
  const [methode, setMethode] = useState<Methode>('VIREMENT');
  const [reference, setReference] = useState('');
  const [date, setDate] = useState(aujourdhui());
  const [commentaire, setCommentaire] = useState('');
  const [erreur, setErreur] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  // Reçu créé par ce paiement : la fenêtre affiche alors la confirmation et les actions du reçu
  const [recu, setRecu] = useState<Paiement | null>(null);
  const [telechargement, setTelechargement] = useState(false);

  useEffect(() => {
    if (!facture) return;
    setRecu(null);
    setValeur(String(facture.reste).replace('.', ','));
    setMethode('VIREMENT');
    setReference('');
    setDate(aujourdhui());
    setCommentaire('');
    setErreur(undefined);
  }, [facture]);

  if (!facture) return null;

  async function valider() {
    const m = nombre(valeur);
    if (!(m > 0)) return setErreur('Le montant doit être supérieur à 0.');
    if (m > facture!.reste + 0.001) {
      return setErreur(`Pas plus que le reste à payer (${montant(facture!.reste, facture!.devise)}).`);
    }
    setSaving(true);
    try {
      const p = await encaisser(corridor, facture!.id, {
        montant: m,
        methode,
        reference: reference.trim() || undefined,
        datePaiement: `${date}T12:00:00`,
        commentaire: commentaire.trim() || undefined,
      });
      setRecu(p);
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function voirRecu() {
    if (!recu) return;
    try {
      await voirPdf(corridor, `paiements/${recu.id}/pdf`);
    } catch (err) {
      notify.error(extractErrorMessage(err));
    }
  }

  async function telechargerRecu() {
    if (!recu) return;
    setTelechargement(true);
    try {
      await telechargerPdf(corridor, `paiements/${recu.id}/pdf`, `recu-${recu.numero}.pdf`);
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setTelechargement(false);
    }
  }

  // Après le paiement : la liste est rechargée en fermant (onSaved), quel que soit le bouton
  if (recu) {
    const reste = Math.max(0, Math.round((facture.reste - recu.montant) * 100) / 100);
    return (
      <Modal open onClose={onSaved} title="Paiement enregistré">
        <div className="space-y-5 text-center">
          <CheckCircle2 size={40} className="mx-auto text-emerald-500" />
          <div>
            <p className="text-sm text-slate-500 dark:text-slate-400">Reçu</p>
            <p className="text-xl font-semibold text-night-900 dark:text-white">{recu.numero}</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-night-900 dark:text-white">
              {montant(recu.montant, recu.devise)}
            </p>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              {facture.client.nom} · facture {facture.numero} ·{' '}
              {reste > 0 ? `reste ${montant(reste, recu.devise)}` : 'facture soldée'}
            </p>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Button variant="secondary" onClick={voirRecu}>
              <Eye size={15} className="mr-1.5" /> Voir le reçu
            </Button>
            <Button variant="secondary" loading={telechargement} onClick={telechargerRecu}>
              <Download size={15} className="mr-1.5" /> Télécharger le reçu
            </Button>
          </div>
          <div className="flex flex-col items-stretch justify-center gap-2 sm:flex-row sm:items-center">
            <SendToClientButton type="crecu" corridor={corridor} id={recu.id} label="Envoyer le reçu au client" />
            <Button onClick={onSaved}>Terminer</Button>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal open onClose={onClose} title={`Encaisser ${facture.numero}`}>
      <div className="space-y-4">
        <div className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-night-800">
          <p className="text-slate-600 dark:text-slate-300">
            {facture.client.nom} · total {montant(facture.totalTtc, facture.devise)}
          </p>
          <p className="mt-0.5 font-semibold text-night-900 dark:text-white">
            Reste à payer : {montant(facture.reste, facture.devise)}
          </p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            label={`Montant reçu (${facture.devise})`}
            inputMode="decimal"
            value={valeur}
            error={erreur}
            onChange={(e) => {
              setValeur(e.target.value);
              setErreur(undefined);
            }}
          />
          <Select label="Moyen de paiement" value={methode} onChange={(e) => setMethode(e.target.value as Methode)}>
            {(Object.keys(METHODE_LABELS) as Methode[]).map((k) => (
              <option key={k} value={k}>
                {METHODE_LABELS[k]}
              </option>
            ))}
          </Select>
          <Input
            label="Référence (facultatif)"
            placeholder="N° de virement, de chèque…"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
          />
          <Input
            label="Date du paiement"
            type="date"
            value={date}
            max={aujourdhui()}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
        <Textarea
          label="Commentaire (facultatif, imprimé sur le reçu)"
          rows={2}
          value={commentaire}
          onChange={(e) => setCommentaire(e.target.value)}
        />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button loading={saving} onClick={valider}>
            Enregistrer le paiement
          </Button>
        </div>
      </div>
    </Modal>
  );
}

// Annulation d'une facture (sans paiement) : motif obligatoire, la facture et son numéro restent
export function AnnulationModal({ corridor, facture, onClose, onSaved }: ModalFactureProps) {
  const [motif, setMotif] = useState('');
  const [erreur, setErreur] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setMotif('');
    setErreur(undefined);
  }, [facture]);

  if (!facture) return null;

  async function valider() {
    if (motif.trim().length < 5) return setErreur('Indiquez le motif de l’annulation (5 caractères au moins).');
    setSaving(true);
    try {
      await annulerFacture(corridor, facture!.id, motif.trim());
      notify.success(`Facture ${facture!.numero} annulée.`);
      onSaved();
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={`Annuler ${facture.numero}`}>
      <div className="space-y-4">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          La facture reste dans l’historique avec la mention « Annulée » et son numéro n’est jamais réutilisé. Si elle
          venait d’un devis, ce devis pourra être facturé à nouveau.
        </p>
        <Textarea
          label="Motif de l’annulation"
          rows={3}
          value={motif}
          error={erreur}
          onChange={(e) => {
            setMotif(e.target.value);
            setErreur(undefined);
          }}
        />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Retour
          </Button>
          <Button variant="danger" loading={saving} onClick={valider}>
            Annuler la facture
          </Button>
        </div>
      </div>
    </Modal>
  );
}
