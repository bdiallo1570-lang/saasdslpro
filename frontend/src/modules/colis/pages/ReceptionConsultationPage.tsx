import { useState, useEffect, useCallback, useMemo } from 'react';
import { motion } from 'framer-motion';
import Fuse from 'fuse.js';
import { listColis, Colis, dateReceptionEffective } from '../colis.api';
import { ModifierPrixModal } from '../components/ModifierPrixModal';
import { ColisActionsModal } from '../components/ColisActionsModal';
import { grouperParMois, cleMois } from '../colisParMois';
import { MoisSelect, EnteteMois } from '../components/MoisSections';
import { libelleStatutColis } from '@/modules/landing/trackingLabels';
import { useAuth } from '@/context/AuthContext';
import { ROLE_NAMES } from '@/lib/roles';
import { AppShell } from '@/layout/AppShell';
import { PageHeader, Card, Badge, Input, Button } from '@/ui';
import { formatNumber } from '@/lib/format';
import { imposerCorridor } from '@/lib/apiClient';
import { ESPACES, Espace, espaceInfo, espacesDe, useEspace } from '@/layout/espaces';
import { FlagIcon } from '@/modules/landing/network/FlagIcon';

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

// Liste de tous les colis enregistrés, avec recherche fuzzy. Pour Admin/Agent Chine, permet de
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
  // Espace Guinée, Admin et Agent Chine : colis de toutes les destinations, filtrables par
  // destination. Espace d'un autre corridor (/corridors/eu/colis…) : les colis de ce corridor seulement.
  const { espace } = useEspace();
  const enCorridor = espace !== 'GN';
  const tous = !enCorridor && espacesDe(user).length === ESPACES.length;
  const [destination, setDestination] = useState<Espace | ''>('');

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setColis(await listColis(undefined, { tous }));
    } finally {
      setLoading(false);
    }
  }, [tous]);

  // Les fenêtres d'action travaillent dans le corridor du colis ouvert (la liste mélange les
  // destinations) ; retour à l'espace de la page à la fermeture
  const ouvrir = (c: Colis, action: 'modifier' | 'prix') => {
    imposerCorridor(c.corridor ?? 'GN');
    if (action === 'modifier') setColisOuvert(c);
    else setEditingColis(c);
  };
  const fermer = () => {
    imposerCorridor(null);
    setColisOuvert(null);
    setEditingColis(null);
  };
  useEffect(() => () => imposerCorridor(null), []);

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
      .filter((c) => !destination || (c.corridor ?? 'GN') === destination)
      .sort((a, b) => new Date(dateReceptionEffective(b)).getTime() - new Date(dateReceptionEffective(a)).getTime());
  }, [query, fuse, colis, mois, destination]);

  // Options du sélecteur : tous les mois où au moins un colis a été reçu
  const tousLesMois = useMemo(() => grouperParMois(colis), [colis]);
  const groupes = useMemo(() => grouperParMois(filteredColis), [filteredColis]);

  return (
    <AppShell>
      <PageHeader
        title={enCorridor ? `Colis enregistrés — ${espaceInfo(espace).label}` : 'Colis enregistrés'}
        description={
          canEditPrice
            ? `Vue d'ensemble ${enCorridor ? 'des colis du corridor' : 'de tous les colis'} — le prix reste modifiable tant qu'aucun paiement n'a été enregistré.`
            : `Vue d'ensemble ${enCorridor ? 'des colis du corridor' : 'de tous les colis enregistrés'} (lecture seule).`
        }
      />

      <Card className="overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-night-700 space-y-3">
          <h2 className="font-medium text-night-800 dark:text-slate-100">Colis ({filteredColis.length})</h2>
          <div className="grid gap-3 sm:grid-cols-[1fr_15rem]">
            <Input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher par N° de suivi, Nom client, ou Téléphone..."
            />
            <MoisSelect mois={tousLesMois} value={mois} onChange={setMois} />
          </div>
          {tous && (
            <div role="group" aria-label="Filtrer par destination" className="flex flex-wrap gap-2">
              {[{ code: '' as const, label: 'Toutes les destinations' }, ...ESPACES].map((e) => {
                const actif = destination === e.code;
                return (
                  <button
                    key={e.code || 'toutes'}
                    type="button"
                    aria-pressed={actif}
                    onClick={() => setDestination(e.code)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      actif
                        ? 'border-cargo-400 bg-cargo-50 text-night-900 dark:border-cargo-500/60 dark:bg-cargo-500/10 dark:text-slate-100'
                        : 'border-slate-300 text-slate-600 hover:border-slate-400 dark:border-night-600 dark:text-slate-300'
                    }`}
                  >
                    {e.code && <FlagIcon code={e.code} className="h-3 w-4" />}
                    {e.label.replace('Chine → ', '')}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {loading ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 px-5 py-6">Chargement…</p>
        ) : filteredColis.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 px-5 py-6">
            {query.trim() || mois
              ? 'Aucun colis ne correspond à cette recherche.'
              : 'Aucun colis enregistré pour le moment.'}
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
                          {c.trackingId} · {c.client.fullName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {c.description} · {c.poidsReelKg} kg · Reçu le{' '}
                          {new Date(dateReceptionEffective(c)).toLocaleString('fr-FR', {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                      </div>
                      {tous && (
                        <span
                          className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300"
                          title={`Destination : ${ESPACES.find((e) => e.code === (c.corridor ?? 'GN'))?.label}`}
                        >
                          <FlagIcon code={c.corridor ?? 'GN'} className="h-3 w-4" />
                          {ESPACES.find((e) => e.code === (c.corridor ?? 'GN'))?.label.replace('Chine → ', '')}
                        </span>
                      )}
                      <Badge tone={STATUS_TONE[c.status] ?? 'slate'}>{libelleStatutColis(c.status, c.corridor)}</Badge>
                      {c.montantEstime !== undefined && (
                        <p className="font-semibold text-night-900 dark:text-slate-100 whitespace-nowrap">
                          {formatNumber(Number(c.montantEstime))} {c.currency}
                        </p>
                      )}
                      {canEditPrice && (
                        <Button variant="secondary" size="sm" onClick={() => ouvrir(c, 'modifier')}>
                          Modifier
                        </Button>
                      )}
                      {canEditPrice && c.statutPaiement !== 'PARTIEL' && c.statutPaiement !== 'SOLDE' && (
                        <Button variant="secondary" size="sm" onClick={() => ouvrir(c, 'prix')}>
                          Modifier le prix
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
