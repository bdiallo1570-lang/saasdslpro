import { tr, trx } from '@/lib/i18n';
import { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { apiClient, ApiResponse } from '@/lib/apiClient';
import { getLot, Lot, cheminLot, libelleStatutLot } from '../lots.api';
import { getRentabiliteLot, RentabiliteLot } from '../rentabilite.api';
import { Colis } from '@/modules/colis/colis.api';
import { listAlertes, Alerte } from '@/modules/alertes/alertes.api';
import { useAuth } from '@/context/AuthContext';
import { AppShell } from '@/layout/AppShell';
import { espaceInfo, useEspace } from '@/layout/espaces';
import { Badge, PageHeader, Tabs, TabItem } from '@/ui';
import { VueEnsembleTab } from '../components/tabs/VueEnsembleTab';
import { ColisTab } from '../components/tabs/ColisTab';
import { DepensesTab } from '../components/tabs/DepensesTab';
import { PaiementsTab } from '../components/tabs/PaiementsTab';
import { RentabiliteTab } from '../components/tabs/RentabiliteTab';
import { AlertesTab } from '../components/tabs/AlertesTab';

const STATUS_TONE: Record<Lot['status'], 'sky' | 'cargo' | 'amber' | 'green' | 'slate'> = {
  EN_RECEPTION: 'slate',
  FERME: 'slate',
  ENVOLE: 'sky',
  ARRIVE: 'sky',
  EN_DEDOUANEMENT: 'amber',
  EN_ENTREPOT: 'cargo',
  CLOTURE: 'green',
};

export default function LotDetailPage() {
  const { user } = useAuth();
  const { id } = useParams<{ id: string }>();
  const [lot, setLot] = useState<Lot | null>(null);
  const [unassignedColis, setUnassignedColis] = useState<Colis[]>([]);
  const [rentabilite, setRentabilite] = useState<RentabiliteLot | null>(null);
  const [rentabiliteLoading, setRentabiliteLoading] = useState(true);
  const [alertesCritiques, setAlertesCritiques] = useState<Alerte[]>([]);
  const [activeTab, setActiveTab] = useState('vue-ensemble');

  const { espace, voie } = useEspace();
  // Conteneur (onglet Maritime) : ses colis se règlent par la facture maritime émise à son arrivée, et
  // ses dépenses comptent dans « Dépenses et rentabilité » de la voie (pas de finance par conteneur)
  const maritime = voie === 'MARITIME';
  // Finance du lot : Admin et agent de la destination (Agent Guinée à Madina, Agent destination
  // ailleurs). Hors Guinée, dépenses et rentabilité sont dans la devise du corridor ; les paiements
  // passent par les factures du corridor (pas d'onglet « Paiements clients » ni d'alertes Madina).
  const enGuinee = espace === 'GN';
  const devise = espaceInfo(espace).devise;
  const canSeeFinance =
    !maritime &&
    (user?.role === 'Admin' || (enGuinee ? user?.role === 'Agent Guinée' : user?.role === 'Agent destination'));

  const refresh = useCallback(async () => {
    if (!id) return;
    const lotData = await getLot(id);
    setLot(lotData);

    const res = await apiClient.get<ApiResponse<Colis[]>>('/colis', {
      params: { status: 'ENREGISTRE' },
    });
    setUnassignedColis(res.data.data ?? []);

    if (canSeeFinance) {
      setRentabiliteLoading(true);
      try {
        const [rent, alertes] = await Promise.all([
          getRentabiliteLot(id),
          enGuinee ? listAlertes({ lotId: id, niveau: 'CRITIQUE' }) : Promise.resolve([]),
        ]);
        setRentabilite(rent);
        setAlertesCritiques(alertes);
      } finally {
        setRentabiliteLoading(false);
      }
    } else {
      setRentabiliteLoading(false);
    }
  }, [id, canSeeFinance, enGuinee]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  if (!lot || !id) {
    return (
      <AppShell>
        <div className="flex items-center justify-center py-24 text-slate-500 dark:text-slate-400">
          {tr('Chargement…')}
        </div>
      </AppShell>
    );
  }

  const tabs: TabItem[] = [
    { key: 'vue-ensemble', label: tr("Vue d'ensemble") },
    { key: 'colis', label: tr('Colis') },
    ...(canSeeFinance
      ? [
          { key: 'depenses', label: tr('Dépenses') },
          ...(enGuinee ? [{ key: 'paiements', label: tr('Paiements clients') }] : []),
          { key: 'rentabilite', label: tr('Rentabilité') },
          ...(enGuinee ? [{ key: 'alertes', label: tr('Alertes'), badge: alertesCritiques.length }] : []),
        ]
      : []),
  ];

  return (
    <AppShell>
      <div className="mb-2">
        <Link to={cheminLot(espace, voie)} className="text-xs text-sky-600 dark:text-sky-400 hover:underline">
          {maritime ? tr('← Retour aux conteneurs') : tr('← Retour aux lots')}
        </Link>
      </div>
      <PageHeader
        title={lot.lotNumber}
        description={
          maritime
            ? [lot.numeroConteneur, lot.navire, lot.numeroBl && `BL ${lot.numeroBl}`].filter(Boolean).join(' · ')
            : undefined
        }
        actions={<Badge tone={STATUS_TONE[lot.status]}>{libelleStatutLot(lot.status, espace, lot.transport)}</Badge>}
      />

      {canSeeFinance && alertesCritiques.length > 0 && (
        <div className="rounded-xl border border-red-300 bg-red-50 dark:bg-red-500/10 dark:border-red-500/30 px-4 py-3 flex items-center gap-3 mb-6">
          <AlertTriangle size={20} className="text-red-600 dark:text-red-400 shrink-0" />
          <p className="text-sm text-red-700 dark:text-red-300 font-medium">
            {trx(
              '{0} alerte{1} critique{2} sur ce lot —',
              alertesCritiques.length,
              alertesCritiques.length > 1 ? 's' : '',
              alertesCritiques.length > 1 ? 's' : '',
            )}{' '}
            <button onClick={() => setActiveTab('alertes')} className="underline">
              {tr('voir le détail')}
            </button>
          </p>
        </div>
      )}

      <Tabs tabs={tabs} active={activeTab} onChange={setActiveTab} />

      {activeTab === 'vue-ensemble' && (
        <VueEnsembleTab
          lot={lot}
          rentabilite={rentabilite}
          rentabiliteLoading={rentabiliteLoading}
          unassignedColis={unassignedColis}
          onRefresh={refresh}
        />
      )}
      {activeTab === 'colis' && <ColisTab colis={lot.colis ?? []} />}
      {activeTab === 'depenses' && canSeeFinance && (
        <DepensesTab lotId={id} lotNumber={lot.lotNumber} devise={devise} />
      )}
      {activeTab === 'paiements' && canSeeFinance && <PaiementsTab lotId={id} lotColis={lot.colis ?? []} />}
      {activeTab === 'rentabilite' && canSeeFinance && <RentabiliteTab lotId={id} lotNumber={lot.lotNumber} />}
      {activeTab === 'alertes' && canSeeFinance && <AlertesTab lotId={id} />}
    </AppShell>
  );
}
