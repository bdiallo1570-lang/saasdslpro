import { useCallback, useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Ban,
  Download,
  Eye,
  FilePlus2,
  FileText,
  HandCoins,
  MessageCircle,
  Pencil,
  Receipt,
  Search,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { AppShell } from '@/layout/AppShell';
import { Badge, Button, Card, Input, PageHeader, Select, notify } from '@/ui';
import { extractErrorMessage } from '@/lib/apiClient';
import { useAuth } from '@/context/AuthContext';
import { ROLE_NAMES } from '@/lib/roles';
import { accueilCorridorsDuCompte, espacesDe } from '@/layout/espaces';
import { itemsDeLEspace } from '@/layout/navConfig';
import { SendToClientButton } from '@/modules/documents/SendToClientButton';
import { DocumentEditor } from '../DocumentEditor';
import { AnnulationModal, EncaissementModal } from '../CorridorModals';
import { ReglagesPanel } from '../ReglagesPanel';
import { HistoriqueFacture } from '../HistoriqueFacture';
import { BilanPanel } from '../BilanPanel';
import { ClientsPanel } from '../ClientsPanel';
import { NouveauClientModal } from '../NouveauClientModal';
import { RentabiliteMaritimePanel } from '../RentabiliteMaritime';
import {
  CORRIDORS_FINANCE,
  CodeFinance,
  DEVIS_STATUS_LABELS,
  DevisCorridor,
  DevisStatus,
  deleteDevis,
  Encours,
  FACTURE_STATUT_LABELS,
  FactureCorridor,
  FactureStatut,
  getEncours,
  getJournal,
  getProfil,
  getTarifs,
  Journal,
  listDevis,
  listFactures,
  METHODE_LABELS,
  Methode,
  montant,
  Profil,
  setDevisStatus,
  Tarifs,
  telechargerPdf,
  Transport,
  voirPdf,
  relancerFacture,
} from '../corridors.api';
import { LienColis } from '@/modules/colis/components/LienColis';

// Documents financiers des corridors, en deux sections :
// - Finance aérienne (/corridors/:code/:page) : Europe, États-Unis, Canada, au kilo ;
// - Finance maritime (/corridors/:code/maritime/:page) : les quatre corridors, au m³ (la Guinée y
//   facture en USD, dédouanement compris).
// Chaque page est une entrée du menu de l'espace (layout/navConfig.ts), qui dit aussi quels rôles
// la voient. Rien ici ne touche la caisse de Madina, les soldes GNF ni les créances Guinée.

type Onglet = 'bilan' | 'clients' | 'devis' | 'factures' | 'recus' | 'encours' | 'depenses' | 'reglages';
const ONGLETS: Onglet[] = ['bilan', 'clients', 'devis', 'factures', 'recus', 'encours', 'depenses', 'reglages'];

const TITRES: Record<Transport, Record<Onglet, string>> = {
  AERIEN: {
    bilan: 'Bilan financier',
    clients: 'Clients',
    devis: 'Devis et proformas',
    factures: 'Factures',
    recus: 'Reçus et encaissements',
    encours: 'Encours clients',
    depenses: 'Dépenses',
    reglages: 'Réglages',
  },
  MARITIME: {
    bilan: 'Bilan maritime',
    clients: 'Clients',
    devis: 'Devis maritimes',
    factures: 'Factures maritimes',
    recus: 'Reçus maritimes',
    encours: 'Encours maritimes',
    depenses: 'Dépenses et rentabilité',
    reglages: 'Réglages maritimes',
  },
};

const TON_DEVIS: Record<DevisStatus, 'slate' | 'sky' | 'green' | 'red'> = {
  BROUILLON: 'slate',
  ENVOYE: 'sky',
  ACCEPTE: 'green',
  REFUSE: 'red',
};
const TON_FACTURE: Record<FactureStatut, 'red' | 'amber' | 'green' | 'slate'> = {
  IMPAYEE: 'red',
  PARTIELLE: 'amber',
  PAYEE: 'green',
  ANNULEE: 'slate',
};
const dateCourte = (d: string) =>
  new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
// Date au format AAAA-MM-JJ, en heure locale (toISOString décalerait la date le soir)
const jourLocal = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Chargement d'une liste, relancé quand `cle` change (corridor, recherche, filtre)
function useChargement<T>(fn: () => Promise<T>, cle: string) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const charger = useCallback(async () => {
    setLoading(true);
    try {
      setData(await fn());
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `fn` ne dépend que de ce que résume `cle`
  }, [cle]);
  useEffect(() => {
    const t = setTimeout(charger, 200);
    return () => clearTimeout(t);
  }, [charger]);
  return { data, loading, charger };
}

export default function CorridorsPage({ voie = 'AERIEN' }: { voie?: Transport }) {
  const { user } = useAuth();
  const estAdmin = user?.role === ROLE_NAMES.ADMIN;
  const navigate = useNavigate();
  const params = useParams();
  const maritime = voie === 'MARITIME';
  const code = params.code?.toLowerCase();
  // La Guinée n'a ici que sa section maritime (son aérien a ses propres écrans, en GNF)
  const codesPermis = maritime ? ['gn', 'eu', 'us', 'ca'] : ['eu', 'us', 'ca'];
  const corridor: CodeFinance = code === 'us' ? 'US' : code === 'ca' ? 'CA' : code === 'gn' && maritime ? 'GN' : 'EU';
  const prefixe = `/corridors/${corridor.toLowerCase()}${maritime ? '/maritime' : ''}`;
  const page = params.page as Onglet | undefined;
  // Pages de la section que le menu propose à ce rôle (ex. Réglages : Admin seulement)
  const menu = itemsDeLEspace(user?.role, corridor, voie);
  const pagesPermises = ONGLETS.filter((o) => menu.some((i) => i.to === `${prefixe}/${o}`));
  // Corridor non permis au compte (ex. agent rattaché à l'Europe qui tape /corridors/us) : retour à son
  // propre corridor. Adresse inconnue ou page non permise au rôle : première page de la section.
  const permis = espacesDe(user).includes(corridor);
  const adresseValide = !!code && codesPermis.includes(code) && permis && !!page && pagesPermises.includes(page);
  const onglet: Onglet = adresseValide ? page! : 'devis';
  const titres = TITRES[voie];

  const [profil, setProfil] = useState<Profil | null>(null);
  const [tarifs, setTarifs] = useState<Tarifs | null>(null);
  const chargerConfig = useCallback(async () => {
    try {
      const [p, t] = await Promise.all([getProfil(corridor), getTarifs(corridor)]);
      setProfil(p);
      setTarifs(t);
    } catch (err) {
      notify.error(extractErrorMessage(err));
    }
  }, [corridor]);
  useEffect(() => {
    setProfil(null);
    // Adresse non permise : redirection ci-dessous, sans interroger un corridor refusé par le serveur
    if (adresseValide) chargerConfig();
  }, [chargerConfig, adresseValide]);

  const info = CORRIDORS_FINANCE.find((x) => x.code === corridor)!;
  const devise = profil?.devise ?? info.devise;
  const sansTarif =
    tarifs && (maritime ? !tarifs.maritimeM3 : !tarifs.standardKg && !tarifs.sensibleKg && !tarifs.maritimeM3);
  // Les tarifs maritimes de la Guinée se règlent dans sa section maritime ; ailleurs, dans « Réglages »
  const cheminReglages = corridor === 'GN' ? `${prefixe}/reglages` : `/corridors/${corridor.toLowerCase()}/reglages`;

  // Éditeur : devis (création / modification) ou facture (directe / depuis un devis)
  const [editeur, setEditeur] = useState<{
    mode: 'devis' | 'facture' | 'modification';
    devis: DevisCorridor | null;
    facture?: FactureCorridor;
  } | null>(null);
  const [aEncaisser, setAEncaisser] = useState<FactureCorridor | null>(null);
  const [aAnnuler, setAAnnuler] = useState<FactureCorridor | null>(null);
  const [rafraichir, setRafraichir] = useState(0);
  const [nouveauClient, setNouveauClient] = useState(false);
  const apresEnregistrement = () => {
    setEditeur(null);
    setAEncaisser(null);
    setAAnnuler(null);
    setRafraichir((n) => n + 1);
  };

  if (!adresseValide) {
    return (
      <Navigate
        to={permis && pagesPermises.length ? `${prefixe}/${pagesPermises[0]}` : accueilCorridorsDuCompte(user)}
        replace
      />
    );
  }

  return (
    <AppShell>
      <PageHeader
        title={titres[onglet]}
        description={
          maritime
            ? `${info.label} · voie maritime · ${devise}. Documents au m³ de ce corridor uniquement, séparés de l’aérien.`
            : `${info.label} · ${devise}. Documents de ce corridor uniquement, séparés de la Guinée et des autres corridors.`
        }
        actions={
          onglet === 'clients' ? (
            <Button onClick={() => setNouveauClient(true)}>
              <UserPlus size={16} className="mr-1.5" /> Nouveau client
            </Button>
          ) : onglet === 'devis' || onglet === 'factures' ? (
            <Button
              onClick={() => setEditeur({ mode: onglet === 'devis' ? 'devis' : 'facture', devis: null })}
              disabled={!profil}
            >
              <FilePlus2 size={16} className="mr-1.5" />
              {onglet === 'devis' ? 'Nouveau devis' : 'Nouvelle facture'}
            </Button>
          ) : undefined
        }
      />

      {sansTarif && (onglet === 'devis' || onglet === 'factures') && (
        <p className="mb-5 flex items-start gap-2 rounded-xl bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-200">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <span>
            {maritime
              ? 'Aucun tarif maritime (au m³) n’est encore saisi pour ce corridor : seules les lignes libres peuvent être chiffrées.'
              : 'Aucun tarif n’est encore saisi pour ce corridor : seules les lignes libres et Gros volume peuvent être chiffrées.'}{' '}
            {estAdmin ? (
              <button type="button" className="font-semibold underline" onClick={() => navigate(cheminReglages)}>
                Saisir les tarifs
              </button>
            ) : (
              'Demandez à l’Admin de les saisir.'
            )}
          </span>
        </p>
      )}

      {onglet === 'bilan' && <BilanPanel key={voie} corridor={corridor} transport={voie} />}
      {onglet === 'clients' && corridor !== 'GN' && (
        <ClientsPanel corridor={corridor} devise={devise} version={rafraichir} />
      )}
      {onglet === 'devis' && (
        <ListeDevis
          key={`${corridor}-${voie}-${rafraichir}`}
          corridor={corridor}
          transport={voie}
          onModifier={(d) => setEditeur({ mode: 'devis', devis: d })}
          onFacturer={(d) => setEditeur({ mode: 'facture', devis: d })}
        />
      )}
      {onglet === 'factures' && (
        <ListeFactures
          key={`${corridor}-${voie}-${rafraichir}`}
          corridor={corridor}
          transport={voie}
          onEncaisser={setAEncaisser}
          onModifier={(f) => setEditeur({ mode: 'modification', devis: null, facture: f })}
          onAnnuler={setAAnnuler}
        />
      )}
      {onglet === 'recus' && (
        <JournalEncaissements
          key={`${corridor}-${voie}-${rafraichir}`}
          corridor={corridor}
          transport={voie}
          devise={devise}
        />
      )}
      {onglet === 'encours' && (
        <EncoursClients
          key={`${corridor}-${voie}-${rafraichir}`}
          corridor={corridor}
          transport={voie}
          devise={devise}
        />
      )}
      {onglet === 'depenses' && maritime && (
        <RentabiliteMaritimePanel key={corridor} corridor={corridor} devise={devise} peutSupprimer={estAdmin} />
      )}
      {onglet === 'reglages' && estAdmin && profil && (
        <ReglagesPanel corridor={corridor} profil={profil} tarifs={tarifs} onChange={chargerConfig} />
      )}

      <NouveauClientModal
        open={nouveauClient}
        corridor={corridor}
        onClose={() => setNouveauClient(false)}
        onCreated={() => {
          setNouveauClient(false);
          setRafraichir((n) => n + 1);
        }}
      />
      {profil && (
        <DocumentEditor
          open={editeur !== null}
          mode={editeur?.mode ?? 'devis'}
          corridor={corridor}
          transport={voie}
          devise={devise}
          tauxTva={profil.tauxTva}
          libelleTaxe={profil.libelleTaxe}
          tarifs={tarifs}
          devis={editeur?.devis ?? null}
          facture={editeur?.facture ?? null}
          onClose={() => setEditeur(null)}
          onSaved={apresEnregistrement}
        />
      )}
      <EncaissementModal
        corridor={corridor}
        facture={aEncaisser}
        onClose={() => setAEncaisser(null)}
        onSaved={apresEnregistrement}
      />
      <AnnulationModal
        corridor={corridor}
        facture={aAnnuler}
        onClose={() => setAAnnuler(null)}
        onSaved={apresEnregistrement}
      />
    </AppShell>
  );
}

// ─── Listes ─────────────────────────────────────────────────────────────────

interface RechercheProps {
  q: string;
  setQ: (v: string) => void;
  filtres: { key: string; label: string }[];
  filtre: string;
  setFiltre: (v: string) => void;
}

function Recherche({ q, setQ, filtres, filtre, setFiltre }: RechercheProps) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
      <div className="relative flex-1">
        <Search
          size={16}
          className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-slate-400"
        />
        <Input
          className="pl-9"
          aria-label="Rechercher"
          placeholder="Rechercher un numéro ou un client…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {filtres.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFiltre(f.key)}
            className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
              filtre === f.key
                ? 'bg-cargo-500 text-ink-950'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-night-700 dark:text-slate-300 dark:hover:bg-night-600'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Vide({ texte, sous }: { texte: string; sous: string }) {
  return (
    <Card className="p-10 text-center">
      <FileText size={32} className="mx-auto text-slate-400" />
      <p className="mt-3 font-medium text-night-900 dark:text-slate-100">{texte}</p>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{sous}</p>
    </Card>
  );
}

function Squelette() {
  return (
    <div className="space-y-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-24 animate-pulse rounded-2xl bg-slate-100 dark:bg-night-800" />
      ))}
    </div>
  );
}

interface ListeDevisProps {
  corridor: CodeFinance;
  transport: Transport;
  onModifier: (d: DevisCorridor) => void;
  onFacturer: (d: DevisCorridor) => void;
}

function ListeDevis({ corridor, transport, onModifier, onFacturer }: ListeDevisProps) {
  const [q, setQ] = useState('');
  const [statut, setStatut] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const { data, loading, charger } = useChargement(
    () => listDevis(corridor, { q: q || undefined, statut: statut || undefined, transport }),
    `${corridor}|${transport}|${q}|${statut}`,
  );

  async function action(id: string, fn: () => Promise<unknown>, ok?: string, recharger = true) {
    setBusy(id);
    try {
      await fn();
      if (ok) notify.success(ok);
      if (recharger) await charger();
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  const devis = data ?? [];
  return (
    <>
      <Recherche
        q={q}
        setQ={setQ}
        filtre={statut}
        setFiltre={setStatut}
        filtres={[
          { key: '', label: 'Tous' },
          { key: 'BROUILLON', label: 'Brouillons' },
          { key: 'ENVOYE', label: 'Envoyés' },
          { key: 'ACCEPTE', label: 'Acceptés' },
          { key: 'REFUSE', label: 'Refusés' },
          { key: 'EXPIRE', label: 'Expirés' },
        ]}
      />
      {loading && devis.length === 0 ? (
        <Squelette />
      ) : devis.length === 0 ? (
        <Vide
          texte={`Aucun devis ${statut ? 'dans ce filtre' : 'pour le moment'}`}
          sous="Créez un devis pour chiffrer un envoi, puis transformez-le en facture une fois accepté."
        />
      ) : (
        <div className="space-y-3">
          {devis.map((d, i) => {
            const modifiable = !d.facture && (d.status === 'BROUILLON' || d.status === 'ENVOYE');
            return (
              <motion.div
                key={d.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(i * 0.03, 0.3) }}
              >
                <Card className="p-4">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-night-900 dark:text-slate-100">{d.numero}</p>
                        <Badge tone={d.expire ? 'red' : TON_DEVIS[d.status]}>
                          {d.expire ? 'Expiré' : DEVIS_STATUS_LABELS[d.status]}
                        </Badge>
                        {d.facture && <Badge tone="cargo">Facturé · {d.facture.numero}</Badge>}
                      </div>
                      <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
                        {d.client.nom} <span className="text-slate-500 dark:text-slate-400">· {d.client.code}</span>
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {d.lignes.length} ligne{d.lignes.length > 1 ? 's' : ''} · émis le {dateCourte(d.createdAt)} ·
                        valable jusqu’au {dateCourte(d.validUntil)}
                      </p>
                    </div>
                    <div className="lg:text-right">
                      <p className="text-xl font-bold tabular-nums text-night-900 dark:text-white">
                        {montant(d.totalTtc, d.devise)}
                      </p>
                      {d.tauxTva > 0 && (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          dont taxes {montant(d.montantTva, d.devise)}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-night-700">
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={busy === `${d.id}-d`}
                      onClick={() =>
                        action(
                          `${d.id}-d`,
                          () => telechargerPdf(corridor, `devis/${d.id}/pdf`, `devis-${d.numero}.pdf`),
                          undefined,
                          false,
                        )
                      }
                    >
                      <Download size={14} className="mr-1.5" /> Devis
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={busy === `${d.id}-p`}
                      onClick={() =>
                        action(
                          `${d.id}-p`,
                          () =>
                            telechargerPdf(
                              corridor,
                              `devis/${d.id}/pdf?variante=proforma`,
                              `proforma-${d.numeroProforma}.pdf`,
                            ),
                          undefined,
                          false,
                        )
                      }
                    >
                      <Download size={14} className="mr-1.5" /> Proforma
                    </Button>
                    <SendToClientButton type="cdevis" corridor={corridor} id={d.id} label="Envoyer le devis" />
                    <SendToClientButton type="cproforma" corridor={corridor} id={d.id} label="Envoyer la proforma" />
                    {!d.facture && d.status !== 'REFUSE' && (
                      <Button size="sm" onClick={() => onFacturer(d)}>
                        <Receipt size={14} className="mr-1.5" /> Facturer
                      </Button>
                    )}
                    <div className="ml-auto flex items-center gap-2">
                      {!d.facture && (
                        <Select
                          aria-label="Statut du devis"
                          className="!py-1.5 text-xs"
                          value={d.status}
                          disabled={busy === d.id}
                          onChange={(e) =>
                            action(
                              d.id,
                              () => setDevisStatus(corridor, d.id, e.target.value as DevisStatus),
                              'Statut mis à jour.',
                            )
                          }
                        >
                          {(Object.keys(DEVIS_STATUS_LABELS) as DevisStatus[]).map((s) => (
                            <option key={s} value={s}>
                              {DEVIS_STATUS_LABELS[s]}
                            </option>
                          ))}
                        </Select>
                      )}
                      {modifiable && (
                        <Button variant="ghost" size="sm" aria-label="Modifier" onClick={() => onModifier(d)}>
                          <Pencil size={14} />
                        </Button>
                      )}
                      {d.status === 'BROUILLON' && !d.facture && (
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label="Supprimer"
                          onClick={() =>
                            window.confirm(`Supprimer le brouillon ${d.numero} ?`) &&
                            action(d.id, () => deleteDevis(corridor, d.id), 'Brouillon supprimé.')
                          }
                        >
                          <Trash2 size={14} className="text-red-500" />
                        </Button>
                      )}
                    </div>
                  </div>
                </Card>
              </motion.div>
            );
          })}
        </div>
      )}
    </>
  );
}

interface ListeFacturesProps {
  corridor: CodeFinance;
  transport: Transport;
  onEncaisser: (f: FactureCorridor) => void;
  onAnnuler: (f: FactureCorridor) => void;
  onModifier: (f: FactureCorridor) => void;
}

function ListeFactures({ corridor, transport, onEncaisser, onAnnuler, onModifier }: ListeFacturesProps) {
  const [q, setQ] = useState('');
  const [statut, setStatut] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const { data, loading } = useChargement(
    () => listFactures(corridor, { q: q || undefined, statut: statut || undefined, transport }),
    `${corridor}|${transport}|${q}|${statut}`,
  );

  async function pdf(id: string, chemin: string, nom: string) {
    setBusy(id);
    try {
      await telechargerPdf(corridor, chemin, nom);
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  const factures = data ?? [];
  return (
    <>
      <Recherche
        q={q}
        setQ={setQ}
        filtre={statut}
        setFiltre={setStatut}
        filtres={[
          { key: '', label: 'Toutes' },
          { key: 'A_ENCAISSER', label: 'À encaisser' },
          { key: 'PAYEE', label: 'Payées' },
          { key: 'ANNULEE', label: 'Annulées' },
        ]}
      />
      {loading && factures.length === 0 ? (
        <Squelette />
      ) : factures.length === 0 ? (
        <Vide
          texte={`Aucune facture ${statut ? 'dans ce filtre' : 'pour le moment'}`}
          sous="Facturez un devis accepté, ou créez une facture directement."
        />
      ) : (
        <div className="space-y-3">
          {factures.map((f, i) => (
            <motion.div
              key={f.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(i * 0.03, 0.3) }}
            >
              <Card className={`p-4 ${f.status === 'ANNULEE' ? 'opacity-70' : ''}`}>
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-night-900 dark:text-slate-100">{f.numero}</p>
                      <Badge tone={TON_FACTURE[f.status]}>{FACTURE_STATUT_LABELS[f.status]}</Badge>
                      {f.devis && (
                        <span className="text-xs text-slate-500 dark:text-slate-400">depuis {f.devis.numero}</span>
                      )}
                    </div>
                    <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
                      {f.client.nom} <span className="text-slate-500 dark:text-slate-400">· {f.client.code}</span>
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Émise le {dateCourte(f.createdAt)}
                      {f.dateEcheance ? ` · échéance ${dateCourte(f.dateEcheance)}` : ''}
                      {f.status === 'ANNULEE' && f.motifAnnulation ? ` · motif : ${f.motifAnnulation}` : ''}
                    </p>
                    {/* Colis de la facture (lot) : chaque numéro ouvre la fiche du colis */}
                    {f.colis && f.colis.length > 0 && (
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        Colis :
                        {f.colis.map((c) => (
                          <LienColis key={c.id} trackingId={c.trackingId} />
                        ))}
                      </p>
                    )}
                  </div>
                  <div className="lg:text-right">
                    <p className="text-xl font-bold tabular-nums text-night-900 dark:text-white">
                      {montant(f.totalTtc, f.devise)}
                    </p>
                    {f.status !== 'ANNULEE' && f.status !== 'PAYEE' && (
                      <p className="text-xs font-medium text-red-600 dark:text-red-400">
                        Reste {montant(f.reste, f.devise)}
                      </p>
                    )}
                  </div>
                </div>

                {f.paiements.length > 0 && (
                  <div className="mt-3 space-y-1 rounded-xl bg-slate-50 p-3 text-xs dark:bg-night-800">
                    {f.paiements.map((p) => (
                      <div key={p.id} className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-slate-600 dark:text-slate-300">
                          {p.numero} · {dateCourte(p.datePaiement)} · {METHODE_LABELS[p.methode]}
                          {p.reference ? ` · ${p.reference}` : ''}
                        </span>
                        <span className="flex items-center gap-3">
                          <span className="font-semibold tabular-nums text-night-900 dark:text-white">
                            {montant(p.montant, p.devise)}
                          </span>
                          <button
                            type="button"
                            aria-label={`Voir le reçu ${p.numero}`}
                            className="inline-flex items-center gap-1 py-1 text-slate-600 hover:underline dark:text-slate-300"
                            onClick={() =>
                              voirPdf(corridor, `paiements/${p.id}/pdf`).catch((e) =>
                                notify.error(extractErrorMessage(e)),
                              )
                            }
                          >
                            <Eye size={12} /> Voir
                          </button>
                          <button
                            type="button"
                            aria-label={`Télécharger le reçu ${p.numero}`}
                            className="inline-flex items-center gap-1 py-1 text-slate-600 hover:underline dark:text-slate-300"
                            onClick={() => pdf(p.id, `paiements/${p.id}/pdf`, `recu-${p.numero}.pdf`)}
                          >
                            <Download size={12} /> Télécharger
                          </button>
                          <SendToClientButton
                            type="crecu"
                            corridor={corridor}
                            id={p.id}
                            appearance="link"
                            label="Envoyer"
                          />
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <HistoriqueFacture modifications={f.modifications} devise={f.devise} />

                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-night-700">
                  {/* Voir : ouvre la facture dans un nouvel onglet, sans la télécharger */}
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={`Voir la facture ${f.numero}`}
                    onClick={() =>
                      voirPdf(corridor, `factures/${f.id}/pdf`).catch((e) => notify.error(extractErrorMessage(e)))
                    }
                  >
                    <Eye size={14} className="mr-1.5" /> Voir la facture
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={busy === f.id}
                    onClick={() => pdf(f.id, `factures/${f.id}/pdf`, `facture-${f.numero}.pdf`)}
                    aria-label={`Télécharger la facture ${f.numero}`}
                  >
                    <Download size={14} className="mr-1.5" /> Télécharger
                  </Button>
                  <SendToClientButton type="cfacture" corridor={corridor} id={f.id} label="Envoyer la facture" />
                  {(f.status === 'IMPAYEE' || f.status === 'PARTIELLE') && (
                    <Button size="sm" onClick={() => onEncaisser(f)}>
                      <HandCoins size={14} className="mr-1.5" /> Encaisser
                    </Button>
                  )}
                  {(f.status === 'IMPAYEE' || f.status === 'PARTIELLE') && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        relancerFacture(corridor, f.id)
                          .then((r) =>
                            notify.success(`Relance envoyée par WhatsApp (reste ${montant(r.reste, f.devise)}).`),
                          )
                          .catch((err) => notify.error(extractErrorMessage(err)))
                      }
                    >
                      <MessageCircle size={14} className="mr-1.5" /> Relancer
                    </Button>
                  )}
                  {f.status !== 'ANNULEE' && (
                    <Button variant="secondary" size="sm" onClick={() => onModifier(f)}>
                      <Pencil size={14} className="mr-1.5" /> Modifier
                    </Button>
                  )}
                  {f.status === 'IMPAYEE' && f.paiements.length === 0 && (
                    <Button variant="ghost" size="sm" className="ml-auto" onClick={() => onAnnuler(f)}>
                      <Ban size={14} className="mr-1.5 text-red-500" /> Annuler
                    </Button>
                  )}
                </div>
              </Card>
            </motion.div>
          ))}
        </div>
      )}
    </>
  );
}

function JournalEncaissements({
  corridor,
  transport,
  devise,
}: {
  corridor: CodeFinance;
  transport: Transport;
  devise: string;
}) {
  const maintenant = new Date();
  const [du, setDu] = useState(jourLocal(new Date(maintenant.getFullYear(), maintenant.getMonth(), 1)));
  const [au, setAu] = useState(jourLocal(maintenant));
  const { data, loading } = useChargement<Journal>(
    () => getJournal(corridor, { du: du || undefined, au: au || undefined, transport }),
    `${corridor}|${transport}|${du}|${au}`,
  );
  const [enTelechargement, setEnTelechargement] = useState<string | null>(null);

  async function telechargerRecu(id: string, numero: string) {
    setEnTelechargement(id);
    try {
      await telechargerPdf(corridor, `paiements/${id}/pdf`, `recu-${numero}.pdf`);
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setEnTelechargement(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <Input label="Du" type="date" value={du} onChange={(e) => setDu(e.target.value)} />
        <Input label="Au" type="date" value={au} onChange={(e) => setAu(e.target.value)} />
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total encaissé</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-night-900 dark:text-white">
            {montant(data?.total ?? 0, devise)}
          </p>
        </Card>
        {(Object.entries(data?.parMethode ?? {}) as [Methode, number][]).map(([m, val]) => (
          <Card key={m} className="p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">{METHODE_LABELS[m]}</p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-night-900 dark:text-white">
              {montant(val, devise)}
            </p>
          </Card>
        ))}
      </div>
      {loading && !data ? (
        <Squelette />
      ) : !data || data.paiements.length === 0 ? (
        <Vide
          texte="Aucun reçu sur cette période"
          sous="Chaque paiement enregistré sur une facture (bouton « Encaisser ») crée un reçu, qui apparaît ici."
        />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[880px] text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500 dark:bg-night-800 dark:text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Reçu</th>
                <th className="px-4 py-2.5">Client</th>
                <th className="px-4 py-2.5">Facture</th>
                <th className="px-4 py-2.5">Moyen</th>
                <th className="px-4 py-2.5 text-right">Montant</th>
                <th className="px-4 py-2.5 text-right">Reçu PDF</th>
              </tr>
            </thead>
            <tbody>
              {data.paiements.map((p) => (
                <tr key={p.id} className="border-t border-slate-100 dark:border-night-700">
                  <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{dateCourte(p.datePaiement)}</td>
                  <td className="px-4 py-2.5 font-medium text-night-900 dark:text-slate-100">{p.numero}</td>
                  <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{p.client.nom}</td>
                  <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">
                    {p.facture ? (
                      p.facture.numero
                    ) : (
                      <span title="Versé avant la facture, déduit de la facture à l'arrivée du lot">
                        Acompte · {p.colis ? <LienColis trackingId={p.colis.trackingId} /> : null}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">
                    {METHODE_LABELS[p.methode]}
                    {p.reference ? ` · ${p.reference}` : ''}
                  </td>
                  <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-night-900 dark:text-white">
                    {montant(p.montant, p.devise)}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center justify-end gap-3 text-xs">
                      <button
                        type="button"
                        aria-label={`Voir le reçu ${p.numero}`}
                        onClick={() =>
                          voirPdf(corridor, `paiements/${p.id}/pdf`).catch((e) => notify.error(extractErrorMessage(e)))
                        }
                        className="inline-flex items-center gap-1 py-1 text-slate-600 hover:underline dark:text-slate-300"
                      >
                        <Eye size={12} /> Voir
                      </button>
                      <button
                        type="button"
                        aria-label={`Télécharger le reçu ${p.numero}`}
                        disabled={enTelechargement === p.id}
                        onClick={() => telechargerRecu(p.id, p.numero)}
                        className="inline-flex items-center gap-1 py-1 text-slate-600 hover:underline disabled:opacity-50 dark:text-slate-300"
                      >
                        <Download size={12} /> Télécharger
                      </button>
                      <SendToClientButton
                        type="crecu"
                        corridor={corridor}
                        id={p.id}
                        appearance="link"
                        label="Envoyer"
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

function EncoursClients({
  corridor,
  transport,
  devise,
}: {
  corridor: CodeFinance;
  transport: Transport;
  devise: string;
}) {
  const { data, loading } = useChargement<Encours>(() => getEncours(corridor, transport), `${corridor}|${transport}`);
  if (loading && !data) return <Squelette />;
  if (!data || data.clients.length === 0) {
    return (
      <Vide
        texte="Aucun impayé"
        sous={
          transport === 'MARITIME'
            ? 'Toutes les factures maritimes de ce corridor sont réglées.'
            : 'Toutes les factures de ce corridor sont réglées.'
        }
      />
    );
  }
  return (
    <div className="space-y-4">
      <Card className="p-4">
        <p className="text-xs text-slate-500 dark:text-slate-400">Total restant à encaisser</p>
        <p className="mt-1 text-2xl font-bold tabular-nums text-red-600 dark:text-red-400">
          {montant(data.total, devise)}
        </p>
      </Card>
      <Card className="divide-y divide-slate-100 p-0 dark:divide-night-700">
        {data.clients.map((x) => (
          <div key={x.client.id} className="flex items-center justify-between gap-3 px-4 py-3">
            <div>
              <p className="font-medium text-night-900 dark:text-slate-100">{x.client.nom}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {x.client.code} · {x.factures} facture{x.factures > 1 ? 's' : ''} à encaisser
              </p>
            </div>
            <p className="font-semibold tabular-nums text-night-900 dark:text-white">{montant(x.reste, devise)}</p>
          </div>
        ))}
      </Card>
    </div>
  );
}
