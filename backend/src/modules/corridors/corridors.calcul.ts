// Calcul des lignes et totaux des documents des corridors Europe, États-Unis et Canada — pur
// (aucun accès à la base), donc testable. Mêmes règles que les devis Guinée (devis.calcul.ts),
// avec trois différences : montants au centime (EUR, USD, CAD), taxe paramétrable par corridor,
// et prix maritime directement dans la devise du corridor (pas de conversion).
//
// Les prix des lignes catalogue viennent TOUJOURS des tarifs en base (passés dans `tarifs`),
// jamais de la saisie. Seuls sont saisis : le prix d'une ligne libre (livraison, emballage…)
// et le prix au kilo négocié d'une ligne Gros volume (plafonné au tarif Standard).

export type LigneType =
  'AERIEN_STANDARD' | 'AERIEN_SENSIBLE' | 'AERIEN_GROS_VOLUME' | 'MARITIME' | 'DEDOUANEMENT' | 'LIBRE';
export type Transport = 'AERIEN' | 'MARITIME';

// Lignes catalogue permises par voie : l'aérien au kilo, le maritime au m³ (dédouanement inclus ;
// la ligne DEDOUANEMENT ne sert plus qu'aux anciens documents) ;
// une ligne libre (livraison, emballage…) va avec les deux
const LIGNES_PAR_TRANSPORT: Record<Transport, LigneType[]> = {
  AERIEN: ['AERIEN_STANDARD', 'AERIEN_SENSIBLE', 'AERIEN_GROS_VOLUME', 'LIBRE'],
  MARITIME: ['MARITIME', 'DEDOUANEMENT', 'LIBRE'],
};

export function verifierTransport(saisies: { type: LigneType }[], transport: Transport) {
  saisies.forEach((l, i) => {
    if (!LIGNES_PAR_TRANSPORT[transport].includes(l.type)) {
      throw new CorridorCalculError(
        transport === 'MARITIME'
          ? `Ligne ${i + 1} : un document maritime ne contient que du fret maritime ou des lignes libres.`
          : `Ligne ${i + 1} : le fret maritime se facture dans la section Maritime.`,
      );
    }
  });
}
export type FactureStatut = 'IMPAYEE' | 'PARTIELLE' | 'PAYEE' | 'ANNULEE';

export interface LigneSaisie {
  type: LigneType;
  quantite: number;
  // Précision facultative (lignes catalogue), désignation obligatoire (ligne libre)
  libelle?: string;
  // Ligne libre uniquement
  unite?: string;
  // Ligne libre, ou prix au kilo négocié d'une ligne Gros volume
  prixUnitaire?: number;
}

// Prix dans la devise du corridor ; null = aucun tarif actif
export interface TarifsCorridor {
  standardKg: number | null;
  sensibleKg: number | null;
  maritimeM3: number | null;
  // Dédouanement au m³ : seulement repris d'un ancien document qui le facturait à part (il est
  // désormais inclus dans le prix maritime)
  dedouanementM3?: number | null;
}

export interface LigneCalculee {
  ordre: number;
  type: LigneType;
  libelle: string;
  quantite: number;
  unite: string;
  prixUnitaire: number;
  montant: number;
}

export interface Totaux {
  sousTotal: number;
  remise: number;
  totalHt: number;
  montantTva: number;
  totalTtc: number;
}

export class CorridorCalculError extends Error {}

// Arrondi au centime (EPSILON : 1,005 € doit donner 1,01 € et non 1,00 €)
export function auCentime(v: number): number {
  return Math.round((v + Number.EPSILON) * 100) / 100;
}

function libelleCatalogue(type: Exclude<LigneType, 'LIBRE'>, trajet: string, douaneAPart: boolean): string {
  switch (type) {
    case 'AERIEN_STANDARD':
      return `Fret aérien ${trajet}, Cargo Standard`;
    case 'AERIEN_SENSIBLE':
      return `Fret aérien ${trajet}, Cargo Sensible`;
    case 'AERIEN_GROS_VOLUME':
      return `Fret aérien ${trajet}, tarif Gros volume`;
    case 'MARITIME':
      return douaneAPart ? `Fret maritime ${trajet}` : `Fret maritime ${trajet}, dédouanement inclus`;
    case 'DEDOUANEMENT':
      return 'Dédouanement à l’arrivée';
  }
}

// `trajet` : « Chine - Europe » (imprimé dans la désignation) ; `devise` : pour les messages
export function calculerLignes(
  saisies: LigneSaisie[],
  tarifs: TarifsCorridor,
  trajet: string,
  devise: string,
): LigneCalculee[] {
  if (saisies.length === 0) throw new CorridorCalculError('Ajoutez au moins une ligne.');

  // Ancien document, établi quand le dédouanement se facturait à part
  const douaneAPart = saisies.some((l) => l.type === 'DEDOUANEMENT');

  return saisies.map((l, i) => {
    const n = i + 1;
    if (!(l.quantite > 0)) throw new CorridorCalculError(`Ligne ${n} : la quantité doit être supérieure à 0.`);
    const precision = l.libelle?.trim();
    const avecPrecision = (base: string) => (precision ? `${base} (${precision})` : base);

    if (
      l.type === 'AERIEN_STANDARD' ||
      l.type === 'AERIEN_SENSIBLE' ||
      l.type === 'MARITIME' ||
      l.type === 'DEDOUANEMENT'
    ) {
      const prix =
        l.type === 'AERIEN_STANDARD'
          ? tarifs.standardKg
          : l.type === 'AERIEN_SENSIBLE'
            ? tarifs.sensibleKg
            : l.type === 'MARITIME'
              ? tarifs.maritimeM3
              : (tarifs.dedouanementM3 ?? null);
      if (!prix && l.type === 'DEDOUANEMENT') {
        throw new CorridorCalculError(
          `Ligne ${n} : le dédouanement est inclus dans le prix du fret maritime. Retirez cette ligne.`,
        );
      }
      if (!prix) {
        const nom = l.type === 'MARITIME' ? 'maritime' : 'aérien';
        throw new CorridorCalculError(
          `Ligne ${n} : aucun tarif ${nom} actif pour ce corridor. L'Admin doit le saisir dans « Réglages ».`,
        );
      }
      const auM3 = l.type === 'MARITIME' || l.type === 'DEDOUANEMENT';
      return {
        ordre: n,
        type: l.type,
        libelle: avecPrecision(libelleCatalogue(l.type, trajet, douaneAPart)),
        quantite: l.quantite,
        unite: auM3 ? 'm³' : 'kg',
        prixUnitaire: prix,
        montant: auCentime(l.quantite * prix),
      };
    }

    if (l.type === 'AERIEN_GROS_VOLUME') {
      if (l.prixUnitaire === undefined || !(l.prixUnitaire > 0)) {
        throw new CorridorCalculError(`Ligne ${n} : indiquez le prix négocié au kilo.`);
      }
      const prix = auCentime(l.prixUnitaire);
      if (tarifs.standardKg && prix > tarifs.standardKg) {
        throw new CorridorCalculError(
          `Ligne ${n} : le prix Gros volume ne peut pas dépasser le tarif Standard (${tarifs.standardKg} ${devise}/kg).`,
        );
      }
      return {
        ordre: n,
        type: l.type,
        libelle: avecPrecision(libelleCatalogue(l.type, trajet, douaneAPart)),
        quantite: l.quantite,
        unite: 'kg',
        prixUnitaire: prix,
        montant: auCentime(l.quantite * prix),
      };
    }

    if (!precision) throw new CorridorCalculError(`Ligne ${n} : indiquez la désignation.`);
    if (l.prixUnitaire === undefined || !(l.prixUnitaire >= 0)) {
      throw new CorridorCalculError(`Ligne ${n} : indiquez un prix unitaire (0 ou plus).`);
    }
    const prix = auCentime(l.prixUnitaire);
    return {
      ordre: n,
      type: 'LIBRE',
      libelle: precision,
      quantite: l.quantite,
      unite: l.unite?.trim() || 'forfait',
      prixUnitaire: prix,
      montant: auCentime(l.quantite * prix),
    };
  });
}

// La remise s'applique avant la taxe ; la taxe est calculée une fois sur le total HT (taux en %)
export function calculerTotaux(lignes: LigneCalculee[], remise = 0, tauxTva = 0): Totaux {
  const sousTotal = auCentime(lignes.reduce((s, l) => s + l.montant, 0));
  const r = auCentime(remise || 0);
  if (r < 0) throw new CorridorCalculError('La remise ne peut pas être négative.');
  if (r > sousTotal) throw new CorridorCalculError('La remise ne peut pas dépasser le sous-total.');
  if (!(tauxTva >= 0 && tauxTva <= 100)) throw new CorridorCalculError('Taux de taxe invalide.');
  const totalHt = auCentime(sousTotal - r);
  const montantTva = auCentime((totalHt * tauxTva) / 100);
  return { sousTotal, remise: r, totalHt, montantTva, totalTtc: auCentime(totalHt + montantTva) };
}

// Statut d'une facture selon ce qui a été encaissé (une facture annulée le reste)
export function statutFacture(totalTtc: number, paye: number, actuel?: FactureStatut): FactureStatut {
  if (actuel === 'ANNULEE') return 'ANNULEE';
  if (auCentime(paye) >= auCentime(totalTtc)) return 'PAYEE';
  return paye > 0 ? 'PARTIELLE' : 'IMPAYEE';
}

export function resteAPayer(totalTtc: number, paye: number): number {
  return Math.max(0, auCentime(totalTtc - paye));
}
