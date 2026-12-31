import { tr, trx } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Landmark, Plane, Plus, Ship, Trash2 } from 'lucide-react';
import { z } from 'zod';
import { Button, Input, Modal, Textarea, notify } from '@/ui';
import { extractErrorMessage } from '@/lib/apiClient';
import { useValidation } from '@/lib/validation';
import { ChampClient, ClientChoisi } from './ChampClient';
import {
  CodeFinance,
  createFacture,
  DevisCorridor,
  FactureCorridor,
  modifierFacture,
  LIGNE_LABELS,
  LIGNES_PAR_TRANSPORT,
  LigneSaisie,
  LigneType,
  montant,
  prixApercu,
  prixSaisi,
  saveDevis,
  Tarifs,
  Transport,
} from './corridors.api';

// Boutons d'ajout de ligne, selon la voie du document (aérien : au kilo ; maritime : au m³)
const BOUTONS: Record<LigneType, { label: string; icone: typeof Plane }> = {
  AERIEN_STANDARD: { label: tr('Avion Standard'), icone: Plane },
  AERIEN_SENSIBLE: { label: tr('Avion Sensible'), icone: Plane },
  AERIEN_GROS_VOLUME: { label: tr('Avion Gros volume'), icone: Plane },
  MARITIME: { label: tr('Fret maritime'), icone: Ship },
  DEDOUANEMENT: { label: tr('Dédouanement'), icone: Landmark },
  LIBRE: { label: tr('Livraison / autre'), icone: Plus },
};

// Saisie d'un devis (création, modification) ou d'une facture (directe, ou depuis un devis
// accepté : ses lignes et ses prix sont repris, seules les quantités changent en général — poids
// réel). Les prix des lignes avion et bateau viennent des tarifs en base, non modifiables ici.

// modification : facture déjà émise, modifiée avec un motif (historique avant → après)
type Mode = 'devis' | 'facture' | 'modification';

const UNITES: Record<Exclude<LigneType, 'LIBRE'>, string> = {
  AERIEN_STANDARD: 'kg',
  AERIEN_SENSIBLE: 'kg',
  AERIEN_GROS_VOLUME: 'kg',
  MARITIME: 'm³',
  DEDOUANEMENT: 'm³',
};

interface LigneForm {
  type: LigneType;
  quantite: string;
  libelle: string;
  unite: string;
  prixUnitaire: string;
}

const nombre = (v: string) => Number(v.replace(',', '.'));
const auCentime = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;

function dansJours(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Mêmes règles que le serveur (backend corridors.schema.ts et corridors.calcul.ts)
const schema = z
  .object({
    clientId: z.string().min(1, tr('Choisissez le client dans la liste, ou créez-le avec « Créer le client ».')),
    validUntil: z.string(),
    mode: z.enum(['devis', 'facture', 'modification']),
    motif: z.string(),
    totalTtc: z.number(),
    paye: z.number(),
    remise: z.string(),
    sousTotal: z.number(),
    standardKg: z.number().nullable(),
    lignes: z.array(
      z.object({ type: z.string(), quantite: z.string(), libelle: z.string(), prixUnitaire: z.string() }),
    ),
  })
  .superRefine((d, ctx) => {
    if (d.mode === 'modification') {
      if (d.motif.trim().length < 5) {
        ctx.addIssue({
          code: 'custom',
          path: ['motif'],
          message: tr('Indiquez le motif de la modification (5 caractères au moins).'),
        });
      }
      if (d.totalTtc < d.paye) {
        ctx.addIssue({
          code: 'custom',
          path: ['remise'],
          message: tr('Le total ne peut pas être inférieur à ce qui a déjà été encaissé.'),
        });
      }
    }
    if (d.mode === 'devis' && !d.validUntil) {
      ctx.addIssue({ code: 'custom', path: ['validUntil'], message: tr('Indiquez la date de fin de validité.') });
    }
    const remise = d.remise.trim() === '' ? 0 : nombre(d.remise);
    if (!(remise >= 0))
      ctx.addIssue({ code: 'custom', path: ['remise'], message: tr('La remise ne peut pas être négative.') });
    else if (remise > d.sousTotal) {
      ctx.addIssue({ code: 'custom', path: ['remise'], message: tr('La remise ne peut pas dépasser le sous-total.') });
    }
    d.lignes.forEach((l, i) => {
      if (!(nombre(l.quantite) > 0)) {
        ctx.addIssue({ code: 'custom', path: ['lignes', i, 'quantite'], message: tr('Quantité supérieure à 0.') });
      }
      const prix = l.prixUnitaire.trim() === '' ? NaN : nombre(l.prixUnitaire);
      if (l.type === 'LIBRE') {
        if (!l.libelle.trim()) {
          ctx.addIssue({ code: 'custom', path: ['lignes', i, 'libelle'], message: tr('Indiquez la désignation.') });
        }
        if (!(prix >= 0)) {
          ctx.addIssue({
            code: 'custom',
            path: ['lignes', i, 'prixUnitaire'],
            message: tr('Prix unitaire (0 ou plus).'),
          });
        }
      }
      if (l.type === 'AERIEN_GROS_VOLUME') {
        if (!(prix > 0)) {
          ctx.addIssue({ code: 'custom', path: ['lignes', i, 'prixUnitaire'], message: tr('Prix négocié au kilo.') });
        } else if (d.standardKg && prix > d.standardKg) {
          ctx.addIssue({
            code: 'custom',
            path: ['lignes', i, 'prixUnitaire'],
            message: tr('Pas plus que le tarif Standard.'),
          });
        }
      }
    });
  });

interface DocumentEditorProps {
  open: boolean;
  mode: Mode;
  corridor: CodeFinance;
  // Section d'où le document est créé : ses lignes (au kilo ou au m³) et la voie enregistrée
  transport?: Transport;
  devise: string;
  tauxTva: number;
  // Nom de la taxe du corridor (TVA, TPS/TVH, Sales tax…)
  libelleTaxe: string;
  tarifs: Tarifs | null;
  // Mode devis : devis à modifier. Mode facture : devis à facturer (lignes et prix repris)
  devis: DevisCorridor | null;
  // Mode modification : facture émise à modifier
  facture?: FactureCorridor | null;
  onClose: () => void;
  onSaved: () => void;
}

export function DocumentEditor({
  open,
  mode,
  corridor,
  transport = 'AERIEN',
  devise,
  tauxTva,
  libelleTaxe,
  tarifs,
  devis,
  facture = null,
  onClose,
  onSaved,
}: DocumentEditorProps) {
  // Document dont on reprend le contenu : le devis (modification, facturation) ou la facture
  const source = mode === 'modification' ? facture : devis;
  // Taux de taxe : celui figé sur la facture modifiée, sinon celui du corridor
  const taux = mode === 'modification' && facture ? facture.tauxTva : tauxTva;
  const paye = mode === 'modification' && facture ? facture.paye : 0;
  // Client du document : tapé dans le champ (recherche) ou créé sur place (voir ChampClient)
  const [client, setClient] = useState<ClientChoisi | null>(null);
  const [validUntil, setValidUntil] = useState(dansJours(15));
  const [dateEcheance, setDateEcheance] = useState('');
  const [lignes, setLignes] = useState<LigneForm[]>([]);
  const [remise, setRemise] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [motif, setMotif] = useState('');
  const v = useValidation(schema);
  const errLigne = (i: number, champ: keyof LigneForm) => v.erreurs[`lignes.${i}.${champ}`];

  // Facture depuis un devis : les prix catalogue du devis s'appliquent (le client les a acceptés) ;
  // facture modifiée : ses propres prix catalogue restent ceux de l'émission
  const prix: Tarifs | null = useMemo(() => {
    const ref = mode === 'facture' ? devis : mode === 'modification' ? facture : null;
    if (!ref) return tarifs;
    const du = (t: LigneType) => ref.lignes.find((l) => l.type === t)?.prixUnitaire ?? null;
    return {
      standardKg: du('AERIEN_STANDARD') ?? tarifs?.standardKg ?? null,
      sensibleKg: du('AERIEN_SENSIBLE') ?? tarifs?.sensibleKg ?? null,
      maritimeM3: du('MARITIME') ?? tarifs?.maritimeM3 ?? null,
      dedouanementM3: du('DEDOUANEMENT'),
    };
  }, [mode, devis, facture, tarifs]);
  // Voie du document : celle du devis ou de la facture repris, sinon celle de la section
  const voie: Transport = source?.transport ?? transport;

  useEffect(() => {
    if (!open) return;
    setClient(source ? { id: source.client.id, nom: source.client.nom, code: source.client.code } : null);
    setValidUntil(mode === 'devis' && devis ? devis.validUntil.slice(0, 10) : dansJours(15));
    setDateEcheance(mode === 'modification' && facture?.dateEcheance ? facture.dateEcheance.slice(0, 10) : '');
    setRemise(source?.remise ? String(source.remise) : '');
    setNote(mode === 'facture' ? '' : (source?.note ?? ''));
    setMotif('');
    setLignes(
      source
        ? source.lignes.map((l) => ({
            type: l.type,
            quantite: String(l.quantite),
            libelle: l.type === 'LIBRE' ? l.libelle : (l.libelle.match(/\(([^)]*)\)$/)?.[1] ?? ''),
            unite: l.unite,
            prixUnitaire: prixSaisi(l.type) ? String(l.prixUnitaire) : '',
          }))
        : [
            transport === 'MARITIME'
              ? { type: 'MARITIME', quantite: '', libelle: '', unite: 'm³', prixUnitaire: '' }
              : { type: 'AERIEN_STANDARD', quantite: '', libelle: '', unite: 'kg', prixUnitaire: '' },
          ],
    );
    v.setErreurs({});
    // eslint-disable-next-line react-hooks/exhaustive-deps -- réinitialisation à l'ouverture uniquement
  }, [open, devis, facture, mode, transport]);

  const saisies: LigneSaisie[] = lignes.map((l) => ({
    type: l.type,
    quantite: nombre(l.quantite),
    libelle: l.libelle.trim() || undefined,
    unite: l.type === 'LIBRE' ? l.unite.trim() || 'forfait' : undefined,
    prixUnitaire: prixSaisi(l.type) && l.prixUnitaire !== '' ? nombre(l.prixUnitaire) : undefined,
  }));

  const apercu = useMemo(() => {
    const montants = saisies.map((s) => {
      const pu = prixApercu(s, prix);
      return pu !== null && s.quantite > 0 ? auCentime(pu * s.quantite) : null;
    });
    const sousTotal = auCentime(montants.reduce<number>((t, m) => t + (m ?? 0), 0));
    const totalHt = Math.max(0, auCentime(sousTotal - (nombre(remise) || 0)));
    const taxe = auCentime((totalHt * taux) / 100);
    return { montants, sousTotal, totalHt, taxe, totalTtc: auCentime(totalHt + taxe) };
  }, [saisies, prix, remise, taux]);

  const manquants = lignes.filter(
    (l) => !prixSaisi(l.type) && prixApercu({ type: l.type, quantite: 1 }, prix) === null,
  );

  function ajouter(type: LigneType) {
    setLignes((ls) => [
      ...ls,
      { type, quantite: '', libelle: '', unite: type === 'LIBRE' ? 'forfait' : UNITES[type], prixUnitaire: '' },
    ]);
  }

  function modifier(i: number, patch: Partial<LigneForm>) {
    v.effacer(...Object.keys(patch).map((k) => `lignes.${i}.${k}`), 'remise');
    setLignes((ls) => ls.map((l, k) => (k === i ? { ...l, ...patch } : l)));
  }

  async function enregistrer() {
    const ok = v.valider({
      clientId: client?.id ?? '',
      validUntil,
      mode,
      motif,
      totalTtc: apercu.totalTtc,
      paye,
      remise,
      sousTotal: apercu.sousTotal,
      standardKg: prix?.standardKg ?? null,
      lignes,
    });
    if (!ok) return;
    setSaving(true);
    try {
      const commun = {
        clientId: client!.id,
        remise: nombre(remise) || 0,
        note: note.trim() || undefined,
        lignes: saisies,
      };
      if (mode === 'modification' && facture) {
        const f = await modifierFacture(corridor, facture.id, {
          ...commun,
          dateEcheance: dateEcheance ? `${dateEcheance}T23:59:59` : undefined,
          motif: motif.trim(),
        });
        notify.success(tr('Facture {0} modifiée. La modification est enregistrée dans son historique.', f.numero));
      } else if (mode === 'devis') {
        const d = await saveDevis(
          corridor,
          { ...commun, validUntil: `${validUntil}T23:59:59`, transport: voie },
          devis?.id,
        );
        notify.success(devis ? tr('Devis {0} mis à jour.', d.numero) : tr('Devis {0} créé.', d.numero));
      } else {
        const f = await createFacture(corridor, {
          ...commun,
          devisId: devis?.id,
          dateEcheance: dateEcheance ? `${dateEcheance}T23:59:59` : undefined,
          transport: voie,
        });
        notify.success(tr('Facture {0} émise.', f.numero));
      }
      onSaved();
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const titre =
    mode === 'modification' && facture
      ? tr('Modifier la facture {0}', facture.numero)
      : mode === 'devis'
        ? devis
          ? tr('Modifier {0}', devis.numero)
          : tr('Nouveau devis')
        : devis
          ? tr('Facturer le devis {0}', devis.numero)
          : tr('Nouvelle facture');

  return (
    <Modal open={open} onClose={onClose} title={titre} maxWidthClassName="max-w-3xl">
      <div className="space-y-5">
        {mode === 'modification' && facture && (
          <p className="rounded-lg bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-200">
            {trx(
              'La facture garde son numéro. Chaque modification est enregistrée dans son historique (avant → après, motif, auteur, date) et mentionnée sur le PDF.{0}',
              facture.paye > 0 &&
                ' ' +
                  tr(
                    'Déjà encaissé : {0}. Le nouveau total ne peut pas être inférieur ; les reçus déjà émis ne changent pas.',
                    montant(facture.paye, facture.devise),
                  ),
            )}
          </p>
        )}
        {mode === 'facture' && (
          <p className="rounded-lg bg-sky-500/10 p-3 text-sm text-sky-800 dark:text-sky-200">
            {tr(
              'Une facture émise ne se modifie plus : vérifiez les quantités (poids réel) avant de l’émettre. En cas d’erreur, elle pourra être annulée avec un motif tant qu’aucun paiement n’y est rattaché.',
            )}
          </p>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_180px]">
          <ChampClient
            corridor={corridor}
            value={client}
            erreur={v.erreurs.clientId}
            // Facture issue d'un devis : même client que le devis
            disabled={mode === 'facture' && !!devis}
            onChange={(c) => {
              setClient(c);
              v.effacer('clientId');
            }}
          />
          {mode === 'devis' ? (
            <Input
              label={tr("Valable jusqu'au")}
              type="date"
              value={validUntil}
              error={v.erreurs.validUntil}
              onChange={(e) => {
                setValidUntil(e.target.value);
                v.effacer('validUntil');
              }}
            />
          ) : (
            <Input
              label={tr('Échéance (facultatif)')}
              type="date"
              value={dateEcheance}
              onChange={(e) => setDateEcheance(e.target.value)}
            />
          )}
        </div>

        <div>
          <p className="mb-2 text-sm font-medium text-night-800 dark:text-slate-200">{tr('Lignes')}</p>
          <div className="space-y-2">
            <AnimatePresence initial={false}>
              {lignes.map((l, i) => {
                const pu = prixApercu(saisies[i], prix);
                return (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, height: 0 }}
                    className="rounded-xl border border-slate-200 p-3 dark:border-night-700"
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        {LIGNE_LABELS[l.type]}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setLignes((ls) => ls.filter((_, k) => k !== i));
                          v.setErreurs((e) =>
                            Object.fromEntries(Object.entries(e).filter(([k]) => !k.startsWith('lignes.'))),
                          );
                        }}
                        disabled={lignes.length === 1}
                        aria-label={tr('Retirer la ligne')}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-500/10 hover:text-red-500 disabled:opacity-30"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_110px_90px_140px]">
                      <div className="col-span-2 sm:col-span-1">
                        <Input
                          placeholder={
                            l.type === 'LIBRE'
                              ? tr('Désignation (ex. livraison à domicile Montréal)')
                              : tr('Précision facultative (ex. chaussures)')
                          }
                          aria-label={l.type === 'LIBRE' ? tr('Désignation') : tr('Précision')}
                          value={l.libelle}
                          error={errLigne(i, 'libelle')}
                          onChange={(e) => modifier(i, { libelle: e.target.value })}
                        />
                      </div>
                      <Input
                        inputMode="decimal"
                        placeholder={tr('Quantité ({0})', l.unite)}
                        aria-label={tr('Quantité ({0})', l.unite)}
                        value={l.quantite}
                        error={errLigne(i, 'quantite')}
                        onChange={(e) => modifier(i, { quantite: e.target.value })}
                      />
                      {l.type === 'LIBRE' ? (
                        <Input
                          placeholder={tr('Unité')}
                          aria-label={tr('Unité')}
                          value={l.unite}
                          onChange={(e) => modifier(i, { unite: e.target.value })}
                        />
                      ) : (
                        <div className="flex items-center text-sm text-slate-500 dark:text-slate-400">{l.unite}</div>
                      )}
                      {prixSaisi(l.type) ? (
                        <Input
                          inputMode="decimal"
                          placeholder={
                            l.type === 'LIBRE' ? tr('Prix unitaire {0}', devise) : tr('Prix négocié {0}/kg', devise)
                          }
                          aria-label={
                            l.type === 'LIBRE' ? tr('Prix unitaire ({0})', devise) : tr('Prix négocié ({0}/kg)', devise)
                          }
                          value={l.prixUnitaire}
                          error={errLigne(i, 'prixUnitaire')}
                          onChange={(e) => modifier(i, { prixUnitaire: e.target.value })}
                        />
                      ) : (
                        <div className="flex flex-col justify-center text-right text-sm tabular-nums">
                          <span className="text-slate-700 dark:text-slate-200">
                            {pu !== null ? montant(pu, devise) : '—'}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {trx('par {0}', l.unite)}
                          </span>
                        </div>
                      )}
                    </div>
                    <p className="mt-2 text-right text-sm font-semibold tabular-nums text-night-900 dark:text-slate-100">
                      {apercu.montants[i] !== null ? montant(apercu.montants[i]!, devise) : '—'}
                    </p>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {LIGNES_PAR_TRANSPORT[voie].map((type) => {
              const { label, icone: Icone } = BOUTONS[type];
              return (
                <Button key={type} variant="secondary" size="sm" onClick={() => ajouter(type)}>
                  <Icone size={14} className="mr-1.5" /> {label}
                </Button>
              );
            })}
          </div>
          {manquants.length > 0 && (
            <p className="mt-3 flex items-start gap-2 rounded-lg bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-300">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              {tr(
                'Aucun tarif n’est saisi pour certaines lignes. L’Admin doit le renseigner dans l’onglet « Réglages ».',
              )}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_200px]">
          <Textarea
            label={tr('Note (imprimée sur {0})', mode === 'devis' ? tr('le devis') : tr('la facture'))}
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <Input
            label={tr('Remise HT ({0})', devise)}
            inputMode="decimal"
            placeholder="0"
            value={remise}
            error={v.erreurs.remise}
            onChange={(e) => {
              setRemise(e.target.value);
              v.effacer('remise');
            }}
          />
        </div>

        {mode === 'modification' && (
          <Textarea
            label={tr('Motif de la modification (obligatoire, gardé dans l’historique)')}
            rows={2}
            placeholder={tr('Ex. poids réel constaté à l’arrivée, erreur de quantité, changement de client…')}
            value={motif}
            error={v.erreurs.motif}
            onChange={(e) => {
              setMotif(e.target.value);
              v.effacer('motif');
            }}
          />
        )}

        <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 dark:border-night-700 sm:flex-row sm:items-end sm:justify-between">
          <div className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
            <p>
              {trx(
                'Sous-total HT {0}{1}',
                montant(apercu.sousTotal, devise),
                nombre(remise) > 0 ? ' ' + tr('· remise {0}', montant(nombre(remise), devise)) : '',
              )}
            </p>
            <p>
              {trx(
                'Total HT {0} · {1}',
                montant(apercu.totalHt, devise),
                taux > 0 ? `${libelleTaxe} ${taux} % : ${montant(apercu.taxe, devise)}` : tr('sans {0}', libelleTaxe),
              )}
            </p>
            <p className="mt-1 text-2xl font-bold text-night-900 dark:text-white">
              {montant(apercu.totalTtc, devise)}{' '}
              {taux > 0 && <span className="text-sm font-semibold text-slate-500">{tr('TTC')}</span>}
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose}>
              {tr('Annuler')}
            </Button>
            <Button loading={saving} onClick={enregistrer}>
              {mode === 'modification'
                ? tr('Enregistrer les modifications')
                : mode === 'facture'
                  ? tr('Émettre la facture')
                  : devis
                    ? tr('Enregistrer')
                    : tr('Créer le devis')}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
