import { LOCALE, tr, trx } from '@/lib/i18n';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { motion } from 'framer-motion';
import Fuse from 'fuse.js';
import { listColis, Colis, dateReceptionEffective } from '../colis.api';
import { ModifierPrixModal } from '../components/ModifierPrixModal';
import { ColisActionsModal } from '../components/ColisActionsModal';
import { LienColis } from '../components/LienColis';
import { grouperParMois, cleMois } from '../colisParMois';
import { MoisSelect, EnteteMois } from '../components/MoisSections';
import { libelleStatutColis } from '@/modules/landing/trackingLabels';
import { useAuth } from '@/context/AuthContext';
import { ROLE_NAMES } from '@/lib/roles';
import { AppShell } from '@/layout/AppShell';
import { PageHeader, Card, Badge, Input, Button } from '@/ui';
import { formatNumber } from '@/lib/format';
import { espaceInfo, useEspace } from '@/layout/espaces';

const STATUS_TONE: Record<string, 'sky' | 'cargo' | 'green' | 'amber' | 'red' | 'slate'> = {
  ENREGISTRE: 'slate',
  ASSIGNE_LOT: 'sky',
  ENVOLE: 'sky',
  ARRIVE: 'cargo',
  EN_DEDOUANEMENT: 'amber',
  DISPONIBLE_ENTREPOT: 'cargo',
  EN_LIVRAISON: 'sky',
  LIVRE: 'green',
};

const listContainer = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.04 } },
};
const listItem = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: { duration: 0.25, ease: 'easeOut' } },
};

const CAN_EDIT_PRICE_ROLES: string[] = [ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_CHINE];

// Liste des colis enregistrés du corridor ouvert, avec recherche fuzzy. Pour Admin/Agent Chine, permet de
// corriger le prix d'un colis tant qu'aucun paiement n'a été enregistré (verrouillé par le
// backend au-delà, 409) — l'enregistrement initial du colis reste sur ReceptionPage.
export default function ReceptionConsultationPage() {
  const { user } = useAuth();
  const [colis, setColis] = useState<Colis[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  // Mois affiché (« AAAA-MM »), vide = tous les mois
  const [mois, setMois] = useState('');
  const [editingColis, setEditingColis] = useState<Colis | null>(null);
  // Colis ouvert dans le panneau d'actions (onglet « Modifier », historique)
  const [colisOuvert, setColisOuvert] = useState<Colis | null>(null);

  const canEditPrice = !!user && CAN_EDIT_PRICE_ROLES.includes(user.role);
  // Colis du corridor de l'espace ouvert seulement (Guinée sur /reception/consultation, Europe sur
  // /corridors/eu/colis…) : la requête porte le corridor de l'adresse (voir lib/apiClient.ts)
  const { espace, voie } = useEspace();
  const maritime = voie === 'MARITIME';

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setColis(await listColis());
    } finally {
      setLoading(false);
    }
    // Nouveau chargement à chaque changement d'espace
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [espace, voie]);

  const ouvrir = (c: Colis, action: 'modifier' | 'prix') => {
    if (action === 'modifier') setColisOuvert(c);
    else setEditingColis(c);
  };
  const fermer = () => {
    setColisOuvert(null);
    setEditingColis(null);
  };

  useEffect(() => {
    refresh();
  }, [refresh]);

  const fuse = useMemo(
    () =>
      new Fuse(colis, {
        keys: ['trackingId', 'client.fullName', 'client.phoneGn', 'client.phoneWhatsapp'],
        threshold: 0.35,
        ignoreLocation: true,
      }),
    [colis],
  );

  // Le score de pertinence Fuse casserait l'ordre chronologique lors d'une recherche —
  // on retrie systématiquement par date d'enregistrement décroissante (le plus récent en premier).
  const filteredColis = useMemo(() => {
    const base = query.trim() ? fuse.search(query.trim()).map((r) => r.item) : colis;
    return base
      .filter((c) => !mois || cleMois(dateReceptionEffective(c)) === mois)
      .sort((a, b) => new Date(dateReceptionEffective(b)).getTime() - new Date(dateReceptionEffective(a)).getTime());
  }, [query, fuse, colis, mois]);

  // Options du sélecteur : tous les mois où au moins un colis a été reçu
  const tousLesMois = useMemo(() => grouperParMois(colis), [colis]);
  const groupes = useMemo(() => grouperParMois(filteredColis), [filteredColis]);

  return (
    <AppShell>
      <PageHeader
        title={`${maritime ? tr('Colis maritimes') : tr('Colis enregistrés')} — ${espaceInfo(espace).label}`}
        description={
          canEditPrice
            ? tr(
                "Colis de ce corridor uniquement — le prix reste modifiable tant qu'aucun paiement n'a été enregistré.",
              )
            : tr('Colis de ce corridor uniquement (lecture seule).')
        }
      />

      <Card className="overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-night-700 space-y-3">
          <h2 className="font-medium text-night-800 dark:text-slate-100">{trx('Colis ({0})', filteredColis.length)}</h2>
          <div className="grid gap-3 sm:grid-cols-[1fr_15rem]">
            <Input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tr('Rechercher par N° de suivi, Nom client, ou Téléphone...')}
            />
            <MoisSelect mois={tousLesMois} value={mois} onChange={setMois} />
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 px-5 py-6">{tr('Chargement…')}</p>
        ) : filteredColis.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 px-5 py-6">
            {query.trim() || mois
              ? tr('Aucun colis ne correspond à cette recherche.')
              : tr('Aucun colis enregistré pour le moment.')}
          </p>
        ) : (
          <motion.div
            key={mois}
            variants={listContainer}
            initial="hidden"
            animate="show"
            className="max-h-[32rem] overflow-y-auto"
          >
            {groupes.map((g) => (
              <section key={g.cle}>
                <EnteteMois groupe={g} />
                <div className="divide-y divide-slate-100 dark:divide-night-700">
                  {g.colis.map((c) => (
                    <motion.div
                      key={c.id}
                      variants={listItem}
                      className="px-5 py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-4 gap-y-2"
                    >
                      <div className="flex-1 min-w-0 basis-full sm:basis-auto">
                        <p className="font-medium text-night-800 dark:text-slate-100 truncate">
                          <LienColis trackingId={c.trackingId} onUpdated={() => refresh()} /> · {c.client.fullName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {trx(
                            '{0} · {1} · Reçu le {2}',
                            c.description,
                            c.transport === 'MARITIME'
                              ? `${Number(c.volumeFactureM3 ?? 0).toLocaleString(LOCALE, { maximumFractionDigits: 3 })} m³${(c.nombrePieces ?? 1) > 1 ? ' ' + tr('· {0} pièces', c.nombrePieces) : ''}`
                              : `${c.poidsReelKg} kg`,
                            new Date(dateReceptionEffective(c)).toLocaleString(LOCALE, {
                              day: '2-digit',
                              month: '2-digit',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            }),
                          )}
                        </p>
                      </div>
                      <Badge tone={STATUS_TONE[c.status] ?? 'slate'}>
                        {libelleStatutColis(c.status, c.corridor, c.transport)}
                      </Badge>
                      {c.montantEstime !== undefined && (
                        <p className="font-semibold text-night-900 dark:text-slate-100 whitespace-nowrap">
                          {formatNumber(Number(c.montantEstime))} {c.currency}
                        </p>
                      )}
                      {canEditPrice && (
                        <Button variant="secondary" size="sm" onClick={() => ouvrir(c, 'modifier')}>
                          {tr('Modifier')}
                        </Button>
                      )}
                      {canEditPrice && c.statutPaiement !== 'PARTIEL' && c.statutPaiement !== 'SOLDE' && (
                        <Button variant="secondary" size="sm" onClick={() => ouvrir(c, 'prix')}>
                          {tr('Modifier le prix')}
                        </Button>
                      )}
                    </motion.div>
                  ))}
                </div>
              </section>
            ))}
          </motion.div>
        )}
      </Card>

      <ColisActionsModal
        colis={colisOuvert}
        ongletInitial="modifier"
        onClose={fermer}
        onUpdated={(updated) => {
          setColis((prev) => prev.map((c) => (c.id === updated.id ? { ...c, ...updated } : c)));
        }}
      />

      <ModifierPrixModal
        colis={editingColis}
        onClose={fermer}
        onUpdated={(updated) => {
          setColis((prev) => prev.map((c) => (c.id === updated.id ? { ...c, ...updated } : c)));
        }}
      />
    </AppShell>
  );
}
