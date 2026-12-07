import { AppShell } from '@/layout/AppShell';
import { espaceInfo, useEspace } from '@/layout/espaces';
import { PageHeader } from '@/ui';
import { NouveauColisForm } from '../components/NouveauColisForm';

// Réception à l'entrepôt de Guangzhou : le colis part vers le corridor de l'espace ouvert (Guinée sur
// /reception, Europe sur /corridors/eu/reception…).
export default function ReceptionPage() {
  const { espace } = useEspace();
  return (
    <AppShell>
      <div className="max-w-md mx-auto">
        <PageHeader
          title={`Réception — ${espaceInfo(espace).label}`}
          description="Enregistrer un nouveau colis reçu à l'entrepôt de Guangzhou"
        />
        <NouveauColisForm key={espace} destinationFixe={espace} />
      </div>
    </AppShell>
  );
}
