import { AppShell } from '@/layout/AppShell';
import { espaceInfo, useEspace } from '@/layout/espaces';
import { PageHeader } from '@/ui';
import { NouveauColisForm } from '../components/NouveauColisForm';
import { NouveauColisMaritimeForm } from '../components/NouveauColisMaritimeForm';

// Réception à l'entrepôt de Guangzhou : le colis part vers le corridor de l'espace ouvert (Guinée sur
// /reception, Europe sur /corridors/eu/reception…), par avion au kilo ou, dans l'onglet Maritime
// (/corridors/gn/maritime/reception…), par bateau au m³.
export default function ReceptionPage() {
  const { espace, voie } = useEspace();
  const maritime = voie === 'MARITIME';
  return (
    <AppShell>
      <div className="max-w-md mx-auto">
        <PageHeader
          title={`${maritime ? 'Réception maritime' : 'Réception'} — ${espaceInfo(espace).label}`}
          description={
            maritime
              ? 'Enregistrer un colis qui part par bateau : dimensions et volume facturé au m³'
              : "Enregistrer un nouveau colis reçu à l'entrepôt de Guangzhou"
          }
        />
        {maritime ? (
          <NouveauColisMaritimeForm key={espace} destination={espace} />
        ) : (
          <NouveauColisForm key={espace} destinationFixe={espace} />
        )}
      </div>
    </AppShell>
  );
}
