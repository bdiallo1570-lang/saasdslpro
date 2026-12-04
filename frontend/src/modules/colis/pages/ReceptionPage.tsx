import { AppShell } from '@/layout/AppShell';
import { espaceInfo, useEspace } from '@/layout/espaces';
import { PageHeader } from '@/ui';
import { NouveauColisForm } from '../components/NouveauColisForm';

// Réception à l'entrepôt de Guangzhou. Dans l'espace Guinée, l'agent choisit la destination ; dans
// les espaces Europe, États-Unis et Canada (/corridors/eu/reception…), elle est celle du corridor.
export default function ReceptionPage() {
  const { espace } = useEspace();
  const enCorridor = espace !== 'GN';
  return (
    <AppShell>
      <div className="max-w-md mx-auto">
        <PageHeader
          title={enCorridor ? `Réception — ${espaceInfo(espace).label}` : 'Réception — Chine'}
          description="Enregistrer un nouveau colis reçu à l'entrepôt de Guangzhou"
        />
        <NouveauColisForm key={espace} destinationFixe={enCorridor ? espace : undefined} />
      </div>
    </AppShell>
  );
}
