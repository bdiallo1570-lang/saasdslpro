import { AsyncLocalStorage } from 'node:async_hooks';
import type { NextFunction, Request, Response } from 'express';
import anglais from '@/i18n/en.json';

// Langue des textes produits par le serveur : français (d'origine) ou anglais. Le français reste écrit
// dans le code et sert de clé ; src/i18n/en.json donne l'anglais. Texte absent = affiché en français.
//  - réponses de l'API : langue de l'écran (en-tête X-Langue) ; les messages d'erreur sont traduits au
//    moment de l'envoi, le code et la base restent en français ;
//  - documents et messages remis au client : langue de sa fiche (Client.langue), voir avecLangue().

export type Langue = 'fr' | 'en';

export const enLangue = (valeur: unknown): Langue => (valeur === 'en' ? 'en' : 'fr');

const contexteLangue = new AsyncLocalStorage<Langue>();

export const langueCourante = (): Langue => contexteLangue.getStore() ?? 'fr';
export const avecLangue = <T>(langue: unknown, action: () => T): T => contexteLangue.run(enLangue(langue), action);
// Format des nombres et des dates
export const locale = () => (langueCourante() === 'en' ? 'en-GB' : 'fr-FR');

const DICTIONNAIRE: Record<string, string> = anglais;
const PARAMETRE = /\{(\d+)(?:\|([^|}]*)\|([^}]*))?\}/g;

const remplir = (modele: string, valeurs: unknown[]) =>
  modele.replace(PARAMETRE, (_, i, singulier, pluriel) => {
    const v = String(valeurs[+i] ?? '');
    return singulier === undefined ? v : v === '1' ? singulier : pluriel;
  });

// Texte écrit dans le code : tr('Reçu {0} sur {1}', a, b)
export function tr(texte: string, ...valeurs: unknown[]): string {
  return remplir((langueCourante() === 'en' && DICTIONNAIRE[texte]) || texte, valeurs);
}

// « 1 234,50 » → « 1,234.50 », dans une valeur déjà mise en forme en français
const nombresAnglais = (texte: string) =>
  texte
    .replace(/\d{1,3}(?:[ \u202F\u00A0]\d{3})+(?:,\d+)?(?!\d)/g, (n) =>
      n.replace(',', '.').replace(/[ \u202F\u00A0]/g, ','),
    )
    .replace(/(?<![\d.,])(\d+),(\d{1,2})(?![\d.,]*\d)/g, '$1.$2')
    .replace(/(?<![\d.,])(\d+),(\d{3})(?= m³)/g, '$1.$2');

// Modèles à valeurs ({0}…) sous forme de motifs, les plus précis d'abord. Ceux qui contiennent trop
// peu de mots reconnaîtraient n'importe quel texte : ils sont laissés de côté.
const MOTIFS = Object.keys(DICTIONNAIRE)
  .filter((cle) => /\{\d/.test(cle))
  .map((cle) => ({ cle, mots: cle.replace(PARAMETRE, '').replace(/[^\p{L}]/gu, '').length }))
  .filter((m) => m.mots >= 8)
  .sort((a, b) => b.mots - a.mots)
  .map(({ cle }) => {
    const indices: number[] = [];
    const motif = cle
      .split(/(\{\d+\})/)
      .map((p) => {
        const param = p.match(/^\{(\d+)\}$/);
        if (!param) return p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        indices.push(+param[1]);
        return '([\\s\\S]*?)';
      })
      .join('');
    return { cle, indices, motif: new RegExp(`^${motif}$`) };
  });

// Texte déjà composé en français (erreur, alerte, libellé enregistré en base)
export function traduire(texte: string): string {
  if (langueCourante() !== 'en' || !texte) return texte;
  if (DICTIONNAIRE[texte]) return DICTIONNAIRE[texte];
  // Nombres convertis d'abord : « 1 234,50 EUR » ne doit pas être coupé en deux valeurs
  const t = nombresAnglais(texte);
  for (const { cle, indices, motif } of MOTIFS) {
    const trouve = t.match(motif);
    if (!trouve) continue;
    const valeurs: string[] = [];
    indices.forEach((i, rang) => (valeurs[i] = traduire(trouve[rang + 1])));
    const resultat = remplir(DICTIONNAIRE[cle], valeurs);
    return /^\p{Lu}/u.test(cle) ? resultat.charAt(0).toUpperCase() + resultat.slice(1) : resultat;
  }
  // « DSL-GZ-000012 : Client introuvable. » : seule la suite est rédigée par le serveur
  const coupure = t.indexOf(' : ');
  if (coupure > 0) {
    const suite = t.slice(coupure + 3);
    const traduite = traduire(suite);
    if (traduite !== suite) return `${t.slice(0, coupure)}: ${traduite}`;
  }
  return t;
}

// Champs d'une réponse rédigés par le serveur (jamais une donnée saisie)
const CHAMPS_REDIGES = new Set(['error', 'message', 'avertissement']);

function traduireReponse(valeur: unknown): unknown {
  if (Array.isArray(valeur)) return valeur.map(traduireReponse);
  // Les dates, montants Decimal… gardent leur propre mise en JSON
  if (!valeur || typeof valeur !== 'object' || Object.getPrototypeOf(valeur) !== Object.prototype) return valeur;
  return Object.fromEntries(
    Object.entries(valeur).map(([cle, v]) => [
      cle,
      typeof v === 'string' ? (CHAMPS_REDIGES.has(cle) ? traduire(v) : v) : traduireReponse(v),
    ]),
  );
}

// Langue de l'écran, envoyée par le site à chaque appel ; les erreurs partent dans cette langue
export function langueDeLaRequete(req: Request, res: Response, next: NextFunction) {
  const langue = enLangue(req.header('x-langue'));
  if (langue === 'en') {
    const envoyer = res.json.bind(res);
    res.json = (corps) => envoyer(avecLangue('en', () => traduireReponse(corps)));
  }
  contexteLangue.run(langue, () => next());
}
