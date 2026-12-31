import { Select } from '@/ui';
import { tr } from '@/lib/i18n';

export type LangueClient = 'fr' | 'en';

// Langue dans laquelle partent les factures, reçus, devis et messages WhatsApp de ce client
export function ChampLangue({ value, onChange }: { value: LangueClient; onChange: (l: LangueClient) => void }) {
  return (
    <Select
      label={tr('Langue des documents et messages')}
      value={value}
      onChange={(e) => onChange(e.target.value as LangueClient)}
    >
      <option value="fr">Français</option>
      <option value="en">English</option>
    </Select>
  );
}
