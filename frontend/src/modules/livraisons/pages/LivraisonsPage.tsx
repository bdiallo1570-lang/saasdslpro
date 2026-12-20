import { FormEvent, useCallback, useEffect, useState } from 'react';
import { CheckCircle2, HandCoins, LockOpen, MapPin, Package, Phone, Truck } from 'lucide-react';
import { AppShell } from '@/layout/AppShell';
import { Badge, Button, Card, Input, Modal, PageHeader, Select, Tabs, Textarea, notify } from '@/ui';
import { extractErrorMessage } from '@/lib/apiClient';
import { useAuth } from '@/context/AuthContext';
import { ROLE_NAMES } from '@/lib/roles';
import { formatNumber } from '@/lib/format';
import { useEspace } from '@/layout/espaces';
import { ReglementColis } from '@/modules/corridors/ReglementColis';
import { LienColis } from '@/modules/colis/components/LienColis';
import type { CorridorCode } from '@/modules/corridors/corridors.api';
import {
  ColisALivrer,
  debloquerLivraison,
  EtatLivraison,
  getReglagesLivraison,
  listLivraisons,
  marquerLivre,
  partirEnLivraison,
  ReglagesLivraison,
} from '../livraisons.api';

// Livraisons à domicile du corridor ouvert (Europe, États-Unis, Canada) : colis arrivés à remettre
// à un transporteur, colis en route, colis livrés. Un colis ne part qu'une fois payé, ou débloqué
// par l'Admin (motif tracé) — même règle qu'à l'entrepôt de Madina.

const ONGLETS: { key: EtatLivraison; label: string }[] = [
  { key: 'a_livrer', label: 'À livrer' },
  { key: 'en_livraison', label: 'En livraison' },
  { key: 'livre', label: 'Livrés' },
];

const montantDevise = (v: number, devise: string) =>
  `${devise === 'GNF' ? formatNumber(v) : v.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${devise}`;
const jour = (d: string) =>
  new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
const aujourdhui = () => new Date().toISOString().slice(0, 10);

export default function LivraisonsPage() {
  const { user } = useAuth();
  const estAdmin = user?.role === ROLE_NAMES.ADMIN;
  const [onglet, setOnglet] = useState<EtatLivraison>('a_livrer');
  const [colis, setColis] = useState<ColisALivrer[] | null>(null);
  const [aDebloquer, setADebloquer] = useState<ColisALivrer | null>(null);
  const [aEnvoyer, setAEnvoyer] = useState<ColisALivrer | null>(null);
  const [aLivrer, setALivrer] = useState<ColisALivrer | null>(null);
  // Encaissement d'un colis : acompte avant la facture, puis paiement de la facture du lot
  const [aEncaisser, setAEncaisser] = useState<ColisALivrer | null>(null);
  const { espace } = useEspace();

  const charger = useCallback(() => {
    setColis(null);
    listLivraisons(onglet)
      .then(setColis)
      .catch((err) => {
        setColis([]);
        notify.error(extractErrorMessage(err));
      });
  }, [onglet]);
  useEffect(() => charger(), [charger]);

  const apresAction = (message: string) => {
    setADebloquer(null);
    setAEnvoyer(null);
    setALivrer(null);
    notify.success(message);
    charger();
  };

  return (
    <AppShell>
      <PageHeader
        title="Livraisons à domicile"
        description="Colis arrivés à remettre aux transporteurs. Un colis ne part qu’une fois payé, ou débloqué par l’Admin."
      />
      <Tabs tabs={ONGLETS} active={onglet} onChange={(k) => setOnglet(k as EtatLivraison)} />

      {!colis ? (
        <div className="mt-4 space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-slate-100 dark:bg-night-800" />
          ))}
        </div>
      ) : colis.length === 0 ? (
        <Card className="mt-4 p-10 text-center">
          <Package size={30} className="mx-auto text-slate-400" />
          <p className="mt-3 font-medium text-night-900 dark:text-slate-100">
            {onglet === 'a_livrer'
              ? 'Aucun colis à livrer'
              : onglet === 'en_livraison'
                ? 'Aucun colis en cours de livraison'
                : 'Aucun colis livré pour l’instant'}
          </p>
          {onglet === 'a_livrer' && (
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Les colis apparaissent ici quand leur lot passe à l’étape « Prêt à livrer ».
            </p>
          )}
        </Card>
      ) : (
        <Card className="mt-4 divide-y divide-slate-100 p-0 dark:divide-night-700">
          {colis.map((c) => {
            const adresse = c.livraison?.adresse ?? c.client.adresse;
            return (
              <div key={c.id} className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 space-y-1">
                  <p className="font-medium text-night-900 dark:text-slate-100">
                    <LienColis trackingId={c.trackingId} onUpdated={() => charger()} /> · {c.client.fullName}
                    <span className="ml-1 text-xs font-normal text-slate-500 dark:text-slate-400">
                      ({c.client.clientCode})
                    </span>
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {c.description} · {formatNumber(c.poidsReelKg)} kg{c.lotNumber ? ` · lot ${c.lotNumber}` : ''} ·{' '}
                    {montantDevise(c.montantEstime, c.currency)}
                  </p>
                  <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <MapPin size={12} className="shrink-0" />
                      {adresse ? (
                        <span className="truncate">{adresse}</span>
                      ) : (
                        <span className="text-amber-700 dark:text-amber-400">Adresse à renseigner</span>
                      )}
                    </span>
                    {c.client.telephone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone size={12} /> {c.client.telephone}
                      </span>
                    )}
                  </p>
                  {c.livraison?.transporteur && (
                    <p className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300">
                      <Truck size={12} /> {c.livraison.transporteur}
                      {c.livraison.numeroSuivi ? ` · suivi ${c.livraison.numeroSuivi}` : ''}
                      {c.livraison.frais !== null && c.livraison.devise
                        ? ` · frais ${montantDevise(c.livraison.frais, c.livraison.devise)}`
                        : ''}
                      {c.livraison.departAt ? ` · parti le ${jour(c.livraison.departAt)}` : ''}
                      {c.livraison.livreAt ? ` · livré le ${jour(c.livraison.livreAt)}` : ''}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2 lg:justify-end">
                  {onglet === 'a_livrer' &&
                    (c.facture?.status === 'PAYEE' ? (
                      <Badge tone="green">Facture {c.facture.numero} payée</Badge>
                    ) : c.departAutorise ? (
                      <span title={c.livraison?.deblocageMotif ?? undefined}>
                        <Badge tone="green">Débloqué par l’Admin</Badge>
                      </span>
                    ) : (
                      <Badge tone="amber">
                        {c.facture
                          ? `Facture ${c.facture.numero} : reste ${montantDevise(Math.max(0, c.facture.totalTtc - c.facture.paye), c.currency)}`
                          : 'Paiement requis'}
                      </Badge>
                    ))}
                  {onglet === 'a_livrer' && c.facture?.status !== 'PAYEE' && (
                    <Button variant="secondary" size="sm" onClick={() => setAEncaisser(c)}>
                      <HandCoins size={14} /> Encaisser
                    </Button>
                  )}
                  {onglet === 'a_livrer' && !c.departAutorise && estAdmin && (
                    <Button variant="secondary" size="sm" onClick={() => setADebloquer(c)}>
                      <LockOpen size={14} /> Débloquer
                    </Button>
                  )}
                  {onglet === 'a_livrer' && (
                    <Button
                      variant="cargo"
                      size="sm"
                      disabled={!c.departAutorise}
                      title={c.departAutorise ? undefined : 'Le colis doit être payé, ou débloqué par l’Admin.'}
                      onClick={() => setAEnvoyer(c)}
                    >
                      <Truck size={14} /> Mettre en livraison
                    </Button>
                  )}
                  {onglet === 'en_livraison' && (
                    <Button variant="cargo" size="sm" onClick={() => setALivrer(c)}>
                      <CheckCircle2 size={14} /> Marquer livré
                    </Button>
                  )}
                  {onglet === 'livre' && <Badge tone="green">Livré</Badge>}
                </div>
              </div>
            );
          })}
        </Card>
      )}

      {aEncaisser && espace !== 'GN' && (
        <Modal open onClose={() => setAEncaisser(null)} title={`Encaisser : ${aEncaisser.trackingId}`}>
          <ReglementColis corridor={espace as CorridorCode} colisId={aEncaisser.id} onPaid={() => charger()} />
        </Modal>
      )}
      {aDebloquer && (
        <DeblocageModal
          colis={aDebloquer}
          onClose={() => setADebloquer(null)}
          onFait={() => apresAction(`Départ de ${aDebloquer.trackingId} débloqué.`)}
        />
      )}
      {aEnvoyer && (
        <DepartModal
          colis={aEnvoyer}
          onClose={() => setAEnvoyer(null)}
          onFait={() =>
            apresAction(`${aEnvoyer.trackingId} est parti en livraison. Le client est prévenu par WhatsApp.`)
          }
        />
      )}
      {aLivrer && (
        <LivreModal
          colis={aLivrer}
          onClose={() => setALivrer(null)}
          onFait={() => apresAction(`${aLivrer.trackingId} est livré.`)}
        />
      )}
    </AppShell>
  );
}

function DeblocageModal({ colis, onClose, onFait }: { colis: ColisALivrer; onClose: () => void; onFait: () => void }) {
  const [motif, setMotif] = useState('');
  const [erreur, setErreur] = useState<string>();
  const [envoi, setEnvoi] = useState(false);

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    if (motif.trim().length < 5) return setErreur('Indiquez le motif du déblocage (5 caractères au moins).');
    setEnvoi(true);
    try {
      await debloquerLivraison(colis.id, motif.trim());
      onFait();
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={`Débloquer la livraison de ${colis.trackingId}`}>
      <form onSubmit={envoyer} noValidate className="space-y-4">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Le colis pourra partir en livraison sans être payé. Le motif est conservé dans le journal.
        </p>
        <Textarea
          label="Motif"
          rows={3}
          placeholder="Ex. Client de confiance, virement en cours de réception"
          value={motif}
          error={erreur}
          onChange={(e) => {
            setMotif(e.target.value);
            setErreur(undefined);
          }}
        />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" variant="cargo" loading={envoi}>
            Débloquer
          </Button>
        </div>
      </form>
    </Modal>
  );
}

const AUTRE = '__autre__';

function DepartModal({ colis, onClose, onFait }: { colis: ColisALivrer; onClose: () => void; onFait: () => void }) {
  const [reglages, setReglages] = useState<ReglagesLivraison | null>(null);
  const [choix, setChoix] = useState('');
  const [autre, setAutre] = useState('');
  const [numeroSuivi, setNumeroSuivi] = useState('');
  const [adresse, setAdresse] = useState(colis.client.adresse ?? '');
  const [frais, setFrais] = useState('');
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => {
    getReglagesLivraison()
      .then((r) => {
        setReglages(r);
        setChoix(r.transporteurs[0] ?? AUTRE);
        if (r.fraisLivraison !== null) setFrais(String(r.fraisLivraison).replace('.', ','));
      })
      .catch((err) => notify.error(extractErrorMessage(err)));
  }, []);

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    const transporteur = (choix === AUTRE ? autre : choix).trim();
    const valeurFrais = frais.trim() === '' ? undefined : Number(frais.replace(',', '.'));
    const nouvelles: Record<string, string> = {};
    if (transporteur.length < 2) nouvelles.transporteur = 'Indiquez le transporteur.';
    if (adresse.trim().length < 5) nouvelles.adresse = 'Indiquez l’adresse de livraison.';
    if (valeurFrais !== undefined && !(valeurFrais >= 0))
      nouvelles.frais = 'Indiquez des frais valides, ou laissez vide.';
    setErreurs(nouvelles);
    if (Object.keys(nouvelles).length) return;
    setEnvoi(true);
    try {
      await partirEnLivraison(colis.id, {
        transporteur,
        numeroSuivi: numeroSuivi.trim() || undefined,
        adresse: adresse.trim(),
        frais: valeurFrais,
      });
      onFait();
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setEnvoi(false);
    }
  }

  const devise = reglages?.devise ?? colis.currency;

  return (
    <Modal open onClose={onClose} title={`Mettre en livraison : ${colis.trackingId}`}>
      <form onSubmit={envoyer} noValidate className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            label="Transporteur"
            value={choix}
            error={erreurs.transporteur}
            onChange={(e) => setChoix(e.target.value)}
          >
            {(reglages?.transporteurs ?? []).map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
            <option value={AUTRE}>Autre transporteur…</option>
          </Select>
          <Input
            label="Numéro de suivi (facultatif)"
            value={numeroSuivi}
            onChange={(e) => setNumeroSuivi(e.target.value)}
          />
        </div>
        {choix === AUTRE && (
          <Input
            label="Nom du transporteur"
            hint="Il sera ajouté à la liste du corridor pour les prochains envois."
            value={autre}
            error={erreurs.transporteur}
            onChange={(e) => setAutre(e.target.value)}
          />
        )}
        <Textarea
          label="Adresse de livraison"
          rows={2}
          hint="Reprise de la fiche client : modifiez-la si le client se fait livrer ailleurs."
          value={adresse}
          error={erreurs.adresse}
          onChange={(e) => setAdresse(e.target.value)}
        />
        <Input
          label={`Frais de livraison (${devise})`}
          inputMode="decimal"
          hint={
            reglages?.fraisLivraison !== null && reglages ? 'Forfait du corridor, modifiable.' : 'Aucun forfait réglé.'
          }
          value={frais}
          error={erreurs.frais}
          onChange={(e) => setFrais(e.target.value)}
        />
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Le client reçoit un message WhatsApp avec le transporteur et le numéro de suivi.
        </p>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" variant="cargo" loading={envoi} disabled={!reglages}>
            Mettre en livraison
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function LivreModal({ colis, onClose, onFait }: { colis: ColisALivrer; onClose: () => void; onFait: () => void }) {
  const [date, setDate] = useState(aujourdhui());
  const [note, setNote] = useState('');
  const [envoi, setEnvoi] = useState(false);

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    setEnvoi(true);
    try {
      await marquerLivre(colis.id, { dateLivraison: date, note: note.trim() || undefined });
      onFait();
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={`Colis livré : ${colis.trackingId}`}>
      <form onSubmit={envoyer} noValidate className="space-y-4">
        <Input
          label="Date de livraison"
          type="date"
          max={aujourdhui()}
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        <Textarea
          label="Note (facultatif)"
          rows={2}
          placeholder="Ex. Remis en main propre, déposé chez le gardien…"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" variant="cargo" loading={envoi}>
            Confirmer la livraison
          </Button>
        </div>
      </form>
    </Modal>
  );
}
