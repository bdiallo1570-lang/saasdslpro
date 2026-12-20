import { useState, useEffect, MouseEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { FileDown } from 'lucide-react';
import { listLots, createLot, Lot, LotStatus, cheminLot, libelleStatutLot } from '../lots.api';
import { downloadBilanPdf } from '../rentabilite.api';
import { hasPermission } from '@/lib/permissions';
import { useAuth } from '@/context/AuthContext';
import { AppShell } from '@/layout/AppShell';
import { useEspace } from '@/layout/espaces';
import { Card, Button, Badge, Input, PageHeader, SkeletonRow } from '@/ui';

const STATUS_TONE: Record<LotStatus, 'sky' | 'cargo' | 'amber' | 'green' | 'slate'> = {
  EN_RECEPTION: 'slate',
  FERME: 'slate',
  ENVOLE: 'sky',
  ARRIVE: 'sky',
  EN_DEDOUANEMENT: 'amber',
  EN_ENTREPOT: 'cargo',
  CLOTURE: 'green',
};

export default function LotsListPage() {
  const navigate = useNavigate();
  // Espace ouvert : mêmes écrans pour chaque corridor (/lots en Guinée, /corridors/eu/lots en Europe) ;
  // dans l'onglet Maritime, les lots sont des conteneurs groupés (/corridors/gn/maritime/conteneurs…)
  const { espace, voie } = useEspace();
  const maritime = voie === 'MARITIME';
  const { user } = useAuth();
  // Bilan de rentabilité (GNF) : aérien de la Guinée seulement (le maritime a sa rentabilité par période)
  const peutVoirRapport = hasPermission(user?.role, 'finance:read_margins') && espace === 'GN' && !maritime;
  const [lots, setLots] = useState<Lot[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [flightNumber, setFlightNumber] = useState('');
  const [numeroConteneur, setNumeroConteneur] = useState('');
  const [navire, setNavire] = useState('');
  const [exportingId, setExportingId] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    try {
      setLots(await listLots());
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
  }, [espace, voie]);

  async function handleCreateLot() {
    setCreating(true);
    try {
      const lot = await createLot(
        maritime
          ? { numeroConteneur: numeroConteneur.trim() || undefined, navire: navire.trim() || undefined }
          : { flightNumber: flightNumber || undefined },
      );
      setFlightNumber('');
      setNumeroConteneur('');
      setNavire('');
      await refresh();
      navigate(cheminLot(espace, voie, lot.id));
    } finally {
      setCreating(false);
    }
  }

  async function handleExportRapport(e: MouseEvent, lot: Lot) {
    e.stopPropagation();
    setExportingId(lot.id);
    try {
      await downloadBilanPdf(lot.id, lot.lotNumber);
    } finally {
      setExportingId(null);
    }
  }

  return (
    <AppShell>
      <PageHeader
        title={maritime ? 'Conteneurs groupés' : 'Gestion des lots / Manifeste aérien'}
        description={
          maritime ? 'Un conteneur regroupe les colis maritimes de plusieurs clients, de Guangzhou au port.' : undefined
        }
      />

      <Card className="p-5 mb-6">
        <div className="flex flex-col sm:flex-row sm:items-end gap-3">
          {maritime ? (
            <>
              <div className="flex-1">
                <Input
                  label="Nouveau conteneur — n° (optionnel)"
                  type="text"
                  value={numeroConteneur}
                  onChange={(e) => setNumeroConteneur(e.target.value.toUpperCase())}
                  placeholder="Ex : MSCU1234567"
                />
              </div>
              <div className="flex-1">
                <Input
                  label="Navire (optionnel)"
                  type="text"
                  value={navire}
                  onChange={(e) => setNavire(e.target.value)}
                  placeholder="Ex : MSC Aurora"
                />
              </div>
            </>
          ) : (
            <div className="flex-1">
              <Input
                label="Nouveau lot — numéro de vol (optionnel)"
                type="text"
                value={flightNumber}
                onChange={(e) => setFlightNumber(e.target.value)}
                placeholder="Ex : CZ6043"
              />
            </div>
          )}
          <Button variant="cargo" loading={creating} onClick={handleCreateLot}>
            {maritime ? '+ Créer un conteneur' : '+ Créer un lot'}
          </Button>
        </div>
      </Card>

      {loading ? (
        <Card className="divide-y divide-slate-100 dark:divide-night-700 overflow-hidden">
          <SkeletonRow columns={3} />
          <SkeletonRow columns={3} />
          <SkeletonRow columns={3} />
        </Card>
      ) : lots.length === 0 ? (
        <p className="text-slate-400 text-sm">
          {maritime ? 'Aucun conteneur pour le moment.' : 'Aucun lot pour le moment.'}
        </p>
      ) : (
        <motion.div
          className="space-y-3"
          initial="hidden"
          animate="visible"
          variants={{
            hidden: {},
            visible: { transition: { staggerChildren: 0.05 } },
          }}
        >
          {lots.map((lot) => (
            <motion.div
              key={lot.id}
              variants={{
                hidden: { opacity: 0, y: 8 },
                visible: { opacity: 1, y: 0 },
              }}
            >
              <Card
                interactive
                onClick={() => navigate(cheminLot(espace, voie, lot.id))}
                className="px-5 py-4 flex items-center justify-between"
              >
                <div>
                  <p className="font-medium text-night-800 dark:text-slate-100">{lot.lotNumber}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {maritime
                      ? [lot.numeroConteneur ?? 'Conteneur à renseigner', lot.navire].filter(Boolean).join(' · ')
                      : lot.flightNumber
                        ? `Vol ${lot.flightNumber}`
                        : 'Vol non assigné'}{' '}
                    · {lot._count?.colis ?? 0} colis
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {peutVoirRapport && (
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={exportingId === lot.id}
                      onClick={(e) => handleExportRapport(e, lot)}
                    >
                      <FileDown size={14} className="mr-1.5" />
                      Rapport
                    </Button>
                  )}
                  <Badge tone={STATUS_TONE[lot.status]}>{libelleStatutLot(lot.status, espace, lot.transport)}</Badge>
                </div>
              </Card>
            </motion.div>
          ))}
        </motion.div>
      )}
    </AppShell>
  );
}
