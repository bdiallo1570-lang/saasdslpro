import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Button, Input, Modal, Textarea, notify } from '@/ui';
import { extractErrorMessage } from '@/lib/apiClient';
import { telephoneFacultatif, texteRequis, useValidation } from '@/lib/validation';
import { CodeFinance, createClientCorridor } from './corridors.api';

// Enregistrement d'un client depuis l'espace d'un corridor. Le client rejoint le fichier commun
// (même code DSL-… que la Guinée) ; les champs sont ceux utiles aux documents de ce corridor :
// WhatsApp au format international et adresse (obligatoire sur une facture en Europe).
const schema = z.object({
  fullName: texteRequis('Le nom complet est requis.', 2),
  phoneWhatsapp: telephoneFacultatif,
  phoneCn: telephoneFacultatif,
});

const EXEMPLES: Record<CodeFinance, string> = {
  GN: '+224 620 00 00 00',
  EU: '+33 6 12 34 56 78 ou +32 470 12 34 56',
  US: '+1 212 555 0123',
  CA: '+1 514 555 0123',
};

interface NouveauClientModalProps {
  open: boolean;
  corridor: CodeFinance;
  onClose: () => void;
  onCreated: (client: { id: string; code: string; nom: string }) => void;
}

export function NouveauClientModal({ open, corridor, onClose, onCreated }: NouveauClientModalProps) {
  const [fullName, setFullName] = useState('');
  const [phoneWhatsapp, setPhoneWhatsapp] = useState('');
  const [phoneCn, setPhoneCn] = useState('');
  const [address, setAddress] = useState('');
  const [saving, setSaving] = useState(false);
  const v = useValidation(schema);

  useEffect(() => {
    if (!open) return;
    setFullName('');
    setPhoneWhatsapp('');
    setPhoneCn('');
    setAddress('');
    v.setErreurs({});
    // eslint-disable-next-line react-hooks/exhaustive-deps -- réinitialisation à l'ouverture uniquement
  }, [open]);

  async function enregistrer() {
    if (!v.valider({ fullName, phoneWhatsapp, phoneCn })) return;
    setSaving(true);
    try {
      const client = await createClientCorridor(corridor, {
        fullName: fullName.trim(),
        phoneWhatsapp: phoneWhatsapp.trim() || undefined,
        phoneCn: phoneCn.trim() || undefined,
        address: address.trim() || undefined,
      });
      notify.success(`Client ${client.nom} enregistré (${client.code}).`);
      onCreated(client);
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Nouveau client">
      <div className="space-y-4">
        <Input
          label="Nom complet (ou raison sociale)"
          value={fullName}
          error={v.erreurs.fullName}
          onChange={(e) => {
            setFullName(e.target.value);
            v.effacer('fullName');
          }}
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            label="WhatsApp (facultatif)"
            inputMode="tel"
            placeholder={EXEMPLES[corridor]}
            hint="Avec l’indicatif du pays : sert à envoyer les documents."
            value={phoneWhatsapp}
            error={v.erreurs.phoneWhatsapp}
            onChange={(e) => {
              setPhoneWhatsapp(e.target.value);
              v.effacer('phoneWhatsapp');
            }}
          />
          <Input
            label="Téléphone en Chine (facultatif)"
            inputMode="tel"
            placeholder="+86 138 0000 0000"
            value={phoneCn}
            error={v.erreurs.phoneCn}
            onChange={(e) => {
              setPhoneCn(e.target.value);
              v.effacer('phoneCn');
            }}
          />
        </div>
        <Textarea
          label="Adresse (imprimée sur les factures)"
          rows={2}
          placeholder="N°, rue, code postal, ville, pays"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
        />
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Le client reçoit un code DSL-… et rejoint le fichier client commun : il peut aussi être servi sur les autres
          corridors.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button loading={saving} onClick={enregistrer}>
            Enregistrer le client
          </Button>
        </div>
      </div>
    </Modal>
  );
}
