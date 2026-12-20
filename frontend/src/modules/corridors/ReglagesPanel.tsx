import { useEffect, useState } from 'react';
import { Globe, Plus, Save, Truck, X } from 'lucide-react';
import { Button, Card, Input, Textarea, notify } from '@/ui';
import { extractErrorMessage } from '@/lib/apiClient';
import {
  CodeFinance,
  CorridorCode,
  METHODE_LABELS,
  Methode,
  montant,
  Profil,
  ProfilSaisie,
  saveProfil,
  savePagePublique,
  saveReglagesLivraison,
  setMinimumM3,
  setTarif,
  TARIF_LABELS,
  TarifType,
  Tarifs,
} from './corridors.api';

const nombre = (v: string) => Number(v.replace(',', '.').replace(/\s/g, ''));

const CHAMPS_TARIFS: { type: TarifType; cle: keyof Tarifs }[] = [
  { type: 'AERIEN_STANDARD', cle: 'standardKg' },
  { type: 'AERIEN_SENSIBLE', cle: 'sensibleKg' },
  { type: 'MARITIME', cle: 'maritimeM3' },
  { type: 'DEDOUANEMENT', cle: 'dedouanementM3' },
];
// Guinée : ici seulement la voie maritime (ses tarifs aériens, en GNF, sont dans « Tarifs »)
const TARIFS_GUINEE: TarifType[] = ['MARITIME', 'DEDOUANEMENT'];

// Rappel affiché selon le pays (aide à la saisie, aucune valeur imposée)
const AIDE_LEGALE: Record<CodeFinance, string> = {
  GN: 'Ces informations sont imprimées sur les devis, factures et reçus maritimes de la Guinée (en USD).',
  EU: 'En France et en Belgique, une facture doit porter le nom et l’adresse de l’entreprise, son numéro (SIRET ou BCE) et son numéro de TVA.',
  US: 'Aux États-Unis, la sales tax dépend de l’État : indiquez le taux qui s’applique à vos ventes, ou 0.',
  CA: 'Au Canada, indiquez votre numéro d’entreprise et le taux de TPS/TVH (ou TPS + TVQ au Québec) qui s’applique, ou 0.',
};

interface ReglagesPanelProps {
  corridor: CodeFinance;
  profil: Profil;
  tarifs: Tarifs | null;
  onChange: () => void;
}

// Réglages du corridor (Admin) : tarifs historisés et identité imprimée sur les documents
// (raison sociale, numéros légaux, taxe, coordonnées bancaires, conditions). Rien dans le code.
export function ReglagesPanel({ corridor, profil, tarifs, onChange }: ReglagesPanelProps) {
  const [prix, setPrix] = useState<Record<TarifType, string>>({
    AERIEN_STANDARD: '',
    AERIEN_SENSIBLE: '',
    MARITIME: '',
    DEDOUANEMENT: '',
  });
  const guinee = corridor === 'GN';
  const champs = guinee ? CHAMPS_TARIFS.filter((c) => TARIFS_GUINEE.includes(c.type)) : CHAMPS_TARIFS;
  // Dédouanement de la Guinée : saisi en GNF, converti en USD au taux du jour sur les documents
  const enGnf = (type: TarifType) => guinee && type === 'DEDOUANEMENT';
  const [enCours, setEnCours] = useState<string | null>(null);
  const [minimum, setMinimum] = useState('');
  const [form, setForm] = useState<Record<keyof ProfilSaisie, string>>(() => versForm(profil));

  useEffect(() => setForm(versForm(profil)), [profil]);

  async function enregistrerTarif(type: TarifType) {
    const p = nombre(prix[type]);
    if (!(p > 0)) return notify.error('Indiquez un prix supérieur à 0.');
    setEnCours(type);
    try {
      await setTarif(corridor, type, p);
      notify.success('Tarif enregistré. Les documents déjà émis gardent leur prix.');
      setPrix((x) => ({ ...x, [type]: '' }));
      onChange();
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setEnCours(null);
    }
  }

  // Volume minimum facturé par colis maritime (vide = retirer le minimum)
  async function enregistrerMinimum(valeur: number | null) {
    if (valeur !== null && !(valeur > 0 && valeur <= 10)) return notify.error('Indiquez un volume entre 0 et 10 m³.');
    setEnCours('minimum');
    try {
      await setMinimumM3(corridor, valeur);
      notify.success(
        valeur === null ? 'Minimum retiré.' : 'Minimum enregistré. Il s’applique aux prochains colis maritimes.',
      );
      setMinimum('');
      onChange();
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setEnCours(null);
    }
  }

  async function enregistrerProfil() {
    setEnCours('profil');
    try {
      await saveProfil(corridor, { ...form, tauxTva: nombre(form.tauxTva || '0') });
      notify.success('Informations enregistrées. Elles s’appliquent aux prochains documents.');
      onChange();
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setEnCours(null);
    }
  }

  const champ = (cle: keyof ProfilSaisie) => ({
    value: form[cle],
    onChange: (e: { target: { value: string } }) => setForm((f) => ({ ...f, [cle]: e.target.value })),
  });

  return (
    <div className="space-y-6">
      <Card className="p-5">
        <h2 className="font-semibold text-night-900 dark:text-white">Tarifs {profil.nom}</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          En {profil.devise}, hors taxes
          {guinee ? ' (le dédouanement se saisit en GNF et se facture en USD au taux du jour)' : ''}. Un nouveau prix
          remplace l’ancien pour les prochains devis et factures ; l’ancien reste dans l’historique.
        </p>
        <div className={`mt-4 grid grid-cols-1 gap-4 ${guinee ? 'md:grid-cols-2' : 'md:grid-cols-2 xl:grid-cols-4'}`}>
          {champs.map(({ type, cle }) => (
            <div key={type} className="rounded-xl border border-slate-200 p-3 dark:border-night-700">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{TARIF_LABELS[type]}</p>
              <p className="mt-1 text-lg font-bold tabular-nums text-night-900 dark:text-white">
                {enGnf(type) && tarifs?.dedouanementGnf ? (
                  montant(tarifs.dedouanementGnf, 'GNF').replace(',00 ', ' ')
                ) : tarifs?.[cle] ? (
                  montant(tarifs[cle]!, profil.devise)
                ) : (
                  <span className="text-amber-700 dark:text-amber-400">Non saisi</span>
                )}
              </p>
              {enGnf(type) && tarifs?.dedouanementGnf ? (
                <p className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  {tarifs.dedouanementM3
                    ? `≈ ${montant(tarifs.dedouanementM3, profil.devise)} au taux du jour`
                    : 'Taux USD → GNF manquant : saisissez-le dans « Taux de change »'}
                </p>
              ) : null}
              <div className="mt-2 flex gap-2">
                <Input
                  aria-label={`Nouveau prix ${TARIF_LABELS[type]}`}
                  inputMode="decimal"
                  placeholder={enGnf(type) ? 'Nouveau prix (GNF)' : 'Nouveau prix'}
                  value={prix[type]}
                  onChange={(e) => setPrix((x) => ({ ...x, [type]: e.target.value }))}
                />
                <Button size="sm" loading={enCours === type} onClick={() => enregistrerTarif(type)}>
                  OK
                </Button>
              </div>
            </div>
          ))}
        </div>

        {/* Voie maritime : volume minimum facturé par colis (petit colis = au moins ce volume) */}
        <div className="mt-4 flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 p-3 dark:border-night-700">
          <div className="min-w-[12rem] flex-1">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Minimum facturé par colis maritime</p>
            <p className="mt-1 text-lg font-bold tabular-nums text-night-900 dark:text-white">
              {profil.minimumM3 ? (
                `${profil.minimumM3.toLocaleString('fr-FR', { maximumFractionDigits: 3 })} m³`
              ) : (
                <span className="text-slate-500 dark:text-slate-400">Aucun minimum</span>
              )}
            </p>
          </div>
          <div className="flex gap-2">
            <Input
              aria-label="Nouveau minimum (m³)"
              inputMode="decimal"
              placeholder="Ex. 0,1 m³"
              value={minimum}
              onChange={(e) => setMinimum(e.target.value)}
            />
            <Button size="sm" loading={enCours === 'minimum'} onClick={() => enregistrerMinimum(nombre(minimum))}>
              OK
            </Button>
            {profil.minimumM3 !== null && (
              <Button size="sm" variant="secondary" onClick={() => enregistrerMinimum(null)}>
                Retirer
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Livraison à domicile et page publique : corridors Europe, États-Unis, Canada seulement */}
      {corridor !== 'GN' && <ReglagesLivraison corridor={corridor} profil={profil} onChange={onChange} />}

      {corridor !== 'GN' && <ReglagesPagePublique corridor={corridor} profil={profil} onChange={onChange} />}

      <Card className="p-5">
        <h2 className="font-semibold text-night-900 dark:text-white">Informations imprimées sur les documents</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {AIDE_LEGALE[corridor]} Faites vérifier ces mentions par votre comptable.
        </p>
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          <Input label="Raison sociale" {...champ('raisonSociale')} />
          <Input label="Adresse" {...champ('adresse')} />
          <Input label="N° d’entreprise (SIRET, BCE, EIN, NE…)" {...champ('numeroEntreprise')} />
          <Input label="N° de taxe (TVA, TPS…)" {...champ('numeroTva')} />
          <Input label="Nom de la taxe" placeholder="TVA, TPS/TVH, Sales tax…" {...champ('libelleTaxe')} />
          <Input
            label="Taux de la taxe (%)"
            inputMode="decimal"
            hint="0 si aucune taxe ne s’applique"
            {...champ('tauxTva')}
          />
          <Input label="Mention si pas de taxe" placeholder="Ex. TVA non applicable" {...champ('mentionSansTva')} />
          <Input label="WhatsApp du corridor" placeholder="+33 6 …" {...champ('whatsapp')} />
          <Input label="Email" type="email" {...champ('email')} />
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3">
          <Textarea
            label="Coordonnées bancaires (IBAN, BIC, n° de compte…)"
            rows={2}
            {...champ('coordonneesBancaires')}
          />
          <Textarea
            label="Conditions de paiement (imprimées sur les factures)"
            rows={3}
            placeholder="Ex. Paiement à 15 jours. Pénalités de retard : 3 fois le taux d’intérêt légal. Indemnité forfaitaire pour frais de recouvrement : 40 €."
            {...champ('conditionsPaiement')}
          />
          <Input label="Mentions légales de bas de page (facultatif)" {...champ('mentionsLegales')} />
        </div>
        <div className="mt-4 flex justify-end">
          <Button loading={enCours === 'profil'} onClick={enregistrerProfil}>
            <Save size={15} className="mr-1.5" /> Enregistrer
          </Button>
        </div>
      </Card>
    </div>
  );
}

function versForm(p: Profil): Record<keyof ProfilSaisie, string> {
  return {
    raisonSociale: p.raisonSociale,
    adresse: p.adresse ?? '',
    numeroEntreprise: p.numeroEntreprise ?? '',
    numeroTva: p.numeroTva ?? '',
    tauxTva: String(p.tauxTva).replace('.', ','),
    libelleTaxe: p.libelleTaxe,
    mentionSansTva: p.mentionSansTva ?? '',
    coordonneesBancaires: p.coordonneesBancaires ?? '',
    conditionsPaiement: p.conditionsPaiement ?? '',
    mentionsLegales: p.mentionsLegales ?? '',
    whatsapp: p.whatsapp ?? '',
    email: p.email ?? '',
  };
}

// Livraison à domicile : forfait par colis (modifiable par l'agent à chaque envoi) et transporteurs
// proposés aux agents. Un transporteur saisi par un agent au départ s'ajoute ici tout seul.
function ReglagesLivraison({
  corridor,
  profil,
  onChange,
}: {
  corridor: CorridorCode;
  profil: Profil;
  onChange: () => void;
}) {
  const [frais, setFrais] = useState(
    profil.fraisLivraison === null ? '' : String(profil.fraisLivraison).replace('.', ','),
  );
  const [transporteurs, setTransporteurs] = useState<string[]>(profil.transporteurs ?? []);
  const [nouveau, setNouveau] = useState('');
  const [enCours, setEnCours] = useState(false);

  useEffect(() => {
    setFrais(profil.fraisLivraison === null ? '' : String(profil.fraisLivraison).replace('.', ','));
    setTransporteurs(profil.transporteurs ?? []);
  }, [profil]);

  function ajouter() {
    const t = nouveau.trim();
    if (t.length < 2) return;
    if (!transporteurs.some((x) => x.toLowerCase() === t.toLowerCase())) setTransporteurs([...transporteurs, t]);
    setNouveau('');
  }

  async function enregistrer() {
    const valeur = frais.trim() === '' ? null : nombre(frais);
    if (valeur !== null && !(valeur >= 0)) return notify.error('Indiquez un forfait valide, ou laissez vide.');
    setEnCours(true);
    try {
      await saveReglagesLivraison(corridor, { fraisLivraison: valeur, transporteurs });
      notify.success('Réglages de livraison enregistrés.');
      onChange();
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setEnCours(false);
    }
  }

  return (
    <Card className="p-5">
      <h2 className="flex items-center gap-2 font-semibold text-night-900 dark:text-white">
        <Truck size={17} /> Livraison à domicile
      </h2>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
        Le forfait est proposé pour chaque colis livré (l’agent peut l’ajuster). Les transporteurs sont proposés au
        départ en livraison ; un nouveau transporteur saisi par un agent s’ajoute à la liste.
      </p>
      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-[14rem_1fr]">
        <Input
          label={`Forfait par colis (${profil.devise})`}
          inputMode="decimal"
          placeholder="Ex. 15"
          hint="Vide : aucun forfait proposé"
          value={frais}
          onChange={(e) => setFrais(e.target.value)}
        />
        <div>
          <p className="mb-1.5 text-sm font-medium text-night-700 dark:text-slate-300">Transporteurs</p>
          <div className="flex flex-wrap gap-2">
            {transporteurs.length === 0 && (
              <span className="text-sm text-slate-500 dark:text-slate-400">Aucun pour l’instant.</span>
            )}
            {transporteurs.map((t) => (
              <span
                key={t}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 py-1 pl-3 pr-1.5 text-sm text-night-800 dark:border-night-600 dark:text-slate-200"
              >
                {t}
                <button
                  type="button"
                  aria-label={`Retirer ${t}`}
                  onClick={() => setTransporteurs(transporteurs.filter((x) => x !== t))}
                  className="rounded-full p-0.5 text-slate-500 hover:bg-slate-100 hover:text-red-600 dark:hover:bg-night-700"
                >
                  <X size={13} />
                </button>
              </span>
            ))}
          </div>
          <div className="mt-2 flex gap-2">
            <Input
              aria-label="Nouveau transporteur"
              placeholder="Colissimo, DHL, UPS, Purolator, coursier…"
              value={nouveau}
              onChange={(e) => setNouveau(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  ajouter();
                }
              }}
            />
            <Button variant="secondary" size="sm" onClick={ajouter}>
              <Plus size={14} /> Ajouter
            </Button>
          </div>
        </div>
      </div>
      <div className="mt-4 flex justify-end">
        <Button loading={enCours} onClick={enregistrer}>
          <Save size={15} className="mr-1.5" /> Enregistrer
        </Button>
      </div>
    </Card>
  );
}

// Adresse publique de chaque corridor sur le site
const PAGE_PUBLIQUE: Record<CorridorCode, string> = { EU: '/europe', US: '/etats-unis', CA: '/canada' };

// Moyens proposés sur la page publique (« Autre » n'a pas de sens pour un client)
const MOYENS_PUBLICS: Methode[] = ['VIREMENT', 'CARTE', 'ESPECES', 'CHEQUE', 'INTERAC', 'ZELLE', 'MOBILE_MONEY'];

// Page publique du corridor sur le site : ce que le visiteur lit à côté des tarifs (les prix, la taxe
// et le forfait de livraison viennent des réglages ci-dessus)
function ReglagesPagePublique({
  corridor,
  profil,
  onChange,
}: {
  corridor: CorridorCode;
  profil: Profil;
  onChange: () => void;
}) {
  const depuis = (p: Profil) => ({
    couverture: p.couverture ?? '',
    delaiAerien: p.delaiAerien ?? '',
    delaiMaritime: p.delaiMaritime ?? '',
    moyensPaiement: p.moyensPaiement ?? [],
  });
  const [saisie, setSaisie] = useState(() => depuis(profil));
  const [enCours, setEnCours] = useState(false);

  useEffect(() => setSaisie(depuis(profil)), [profil]);

  const basculer = (m: Methode) =>
    setSaisie((s) => ({
      ...s,
      moyensPaiement: s.moyensPaiement.includes(m) ? s.moyensPaiement.filter((x) => x !== m) : [...s.moyensPaiement, m],
    }));

  async function enregistrer() {
    setEnCours(true);
    try {
      await savePagePublique(corridor, saisie);
      notify.success('Page publique enregistrée.');
      onChange();
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setEnCours(false);
    }
  }

  return (
    <Card className="p-5">
      <h2 className="flex items-center gap-2 font-semibold text-night-900 dark:text-white">
        <Globe size={17} /> Page publique du site
      </h2>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
        Informations affichées sur{' '}
        <a
          href={PAGE_PUBLIQUE[corridor]}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-sky-700 underline underline-offset-2 dark:text-sky-400"
        >
          dslcargo.com{PAGE_PUBLIQUE[corridor]}
        </a>
        , à côté des tarifs, de la taxe et du forfait de livraison saisis plus haut. Un champ vide n’est pas affiché.
      </p>
      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
        <Input
          label="Pays et villes desservis"
          placeholder="Ex. France · Belgique"
          value={saisie.couverture}
          onChange={(e) => setSaisie({ ...saisie, couverture: e.target.value })}
        />
        <Input
          label="Délai en avion"
          placeholder="Ex. 7 à 12 jours"
          hint="De Guangzhou jusqu’à la livraison"
          value={saisie.delaiAerien}
          onChange={(e) => setSaisie({ ...saisie, delaiAerien: e.target.value })}
        />
        <Input
          label="Délai en bateau"
          placeholder="Ex. 45 à 60 jours"
          hint="Vide : « sur devis »"
          value={saisie.delaiMaritime}
          onChange={(e) => setSaisie({ ...saisie, delaiMaritime: e.target.value })}
        />
      </div>
      <fieldset className="mt-4">
        <legend className="mb-1.5 text-sm font-medium text-night-700 dark:text-slate-300">
          Moyens de paiement acceptés
        </legend>
        <div className="flex flex-wrap gap-2">
          {MOYENS_PUBLICS.map((m) => {
            const actif = saisie.moyensPaiement.includes(m);
            return (
              <button
                key={m}
                type="button"
                aria-pressed={actif}
                onClick={() => basculer(m)}
                className={`rounded-full border px-3 py-1 text-sm transition-colors ${
                  actif
                    ? 'border-cargo-400 bg-cargo-50 font-medium text-night-900 dark:border-cargo-500/60 dark:bg-cargo-500/10 dark:text-slate-100'
                    : 'border-slate-300 text-slate-600 hover:border-slate-400 dark:border-night-600 dark:text-slate-300'
                }`}
              >
                {METHODE_LABELS[m]}
              </button>
            );
          })}
        </div>
      </fieldset>
      <div className="mt-4 flex justify-end">
        <Button loading={enCours} onClick={enregistrer}>
          <Save size={15} className="mr-1.5" /> Enregistrer
        </Button>
      </div>
    </Card>
  );
}
