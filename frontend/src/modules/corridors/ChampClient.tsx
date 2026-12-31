import { ChampLangue, LangueClient } from '@/modules/clients/components/ChampLangue';
import { tr, trx } from '@/lib/i18n';
import { useEffect, useId, useRef, useState } from 'react';
import { AlertCircle, Loader2, Plus, Search, UserCheck, X } from 'lucide-react';
import { z } from 'zod';
import { Button, Input, Textarea, notify } from '@/ui';
import { extractErrorMessage } from '@/lib/apiClient';
import { telephoneFacultatif, texteRequis, useValidation } from '@/lib/validation';
import { ClientCorridor, CodeFinance, createClientCorridor, listClientsCorridor } from './corridors.api';

// Champ « Client » des devis et factures des corridors : on tape le nom, les clients
// correspondants s'affichent ; s'il n'existe pas, « Créer le client » ouvre sur place un petit
// formulaire (nom déjà rempli) et le client créé est aussitôt sélectionné. Le client rejoint le
// fichier commun (code DSL-…).

export interface ClientChoisi {
  id: string;
  nom: string;
  code: string;
}

const schema = z.object({
  fullName: texteRequis(tr('Le nom complet est requis.'), 2),
  phoneWhatsapp: telephoneFacultatif,
});

const EXEMPLES: Record<CodeFinance, string> = {
  GN: '+224 620 00 00 00',
  EU: '+33 6 12 34 56 78',
  US: '+1 212 555 0123',
  CA: '+1 514 555 0123',
};

interface ChampClientProps {
  corridor: CodeFinance;
  value: ClientChoisi | null;
  onChange: (client: ClientChoisi | null) => void;
  erreur?: string;
  disabled?: boolean;
}

export function ChampClient({ corridor, value, onChange, erreur, disabled = false }: ChampClientProps) {
  const id = useId();
  const [saisie, setSaisie] = useState('');
  const [resultats, setResultats] = useState<ClientCorridor[]>([]);
  const [recherche, setRecherche] = useState(false);
  const [ouvert, setOuvert] = useState(false);
  const [actif, setActif] = useState(0);
  const [creation, setCreation] = useState(false);
  const [nom, setNom] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [adresse, setAdresse] = useState('');
  const [langue, setLangue] = useState<LangueClient>('fr');
  const [enregistrement, setEnregistrement] = useState(false);
  const v = useValidation(schema);
  const conteneur = useRef<HTMLDivElement>(null);

  // Recherche au fil de la frappe (petite attente pour ne pas interroger à chaque lettre)
  useEffect(() => {
    const q = saisie.trim();
    if (!q || value) {
      setResultats([]);
      return;
    }
    let vivant = true;
    setRecherche(true);
    const t = setTimeout(() => {
      listClientsCorridor(corridor, q)
        .then((r) => vivant && setResultats(r.slice(0, 8)))
        .catch(() => vivant && setResultats([]))
        .finally(() => vivant && setRecherche(false));
    }, 250);
    return () => {
      vivant = false;
      clearTimeout(t);
    };
  }, [saisie, corridor, value]);

  // Fermeture de la liste au clic à l'extérieur
  useEffect(() => {
    if (!ouvert) return;
    const clic = (e: MouseEvent) => {
      if (conteneur.current && !conteneur.current.contains(e.target as Node)) setOuvert(false);
    };
    document.addEventListener('mousedown', clic);
    return () => document.removeEventListener('mousedown', clic);
  }, [ouvert]);

  const options = saisie.trim()
    ? [...resultats.map((c) => ({ type: 'client' as const, c })), { type: 'creer' as const }]
    : [];

  function choisir(c: ClientCorridor) {
    onChange({ id: c.id, nom: c.nom, code: c.code });
    setSaisie('');
    setOuvert(false);
  }

  function ouvrirCreation() {
    setNom(saisie.trim());
    setWhatsapp('');
    setAdresse('');
    setLangue('fr');
    v.setErreurs({});
    setCreation(true);
    setOuvert(false);
  }

  async function creer() {
    if (!v.valider({ fullName: nom, phoneWhatsapp: whatsapp })) return;
    setEnregistrement(true);
    try {
      const c = await createClientCorridor(corridor, {
        fullName: nom.trim(),
        phoneWhatsapp: whatsapp.trim() || undefined,
        address: adresse.trim() || undefined,
        langue,
      });
      notify.success(tr('Client {0} enregistré ({1}).', c.nom, c.code));
      onChange(c);
      setCreation(false);
      setSaisie('');
    } catch (err) {
      notify.error(extractErrorMessage(err));
    } finally {
      setEnregistrement(false);
    }
  }

  function touche(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!options.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOuvert(true);
      setActif((a) => (a + 1) % options.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActif((a) => (a - 1 + options.length) % options.length);
    } else if (e.key === 'Enter' && ouvert) {
      e.preventDefault();
      const o = options[actif];
      if (o.type === 'client') choisir(o.c);
      else ouvrirCreation();
    } else if (e.key === 'Escape') {
      setOuvert(false);
    }
  }

  // Client choisi : affiché comme une étiquette, avec « Changer »
  if (value) {
    return (
      <div>
        <p className="mb-1.5 block text-sm font-medium text-night-700 dark:text-slate-300">{tr('Client')}</p>
        <div className="flex items-center gap-3 rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-night-600 dark:bg-night-800">
          <UserCheck size={16} className="shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span className="min-w-0 flex-1 truncate text-sm text-night-900 dark:text-slate-100">
            {value.nom} <span className="text-slate-500 dark:text-slate-400">· {value.code}</span>
          </span>
          {!disabled && (
            <button
              type="button"
              onClick={() => onChange(null)}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-night-700"
            >
              <X size={13} /> {tr('Changer')}
            </button>
          )}
        </div>
      </div>
    );
  }

  const listeId = `${id}-liste`;

  return (
    <div ref={conteneur} className="relative">
      <label htmlFor={`${id}-champ`} className="mb-1.5 block text-sm font-medium text-night-700 dark:text-slate-300">
        {tr('Client')}
      </label>
      {!creation && (
        <>
          <div className="relative">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              id={`${id}-champ`}
              type="text"
              role="combobox"
              aria-expanded={ouvert && options.length > 0}
              aria-controls={listeId}
              aria-autocomplete="list"
              aria-invalid={erreur ? true : undefined}
              aria-describedby={erreur ? `${id}-erreur` : `${id}-aide`}
              aria-activedescendant={ouvert && options.length ? `${id}-option-${actif}` : undefined}
              autoComplete="off"
              placeholder={tr('Tapez le nom du client, son code DSL-… ou son numéro')}
              value={saisie}
              disabled={disabled}
              onChange={(e) => {
                setSaisie(e.target.value);
                setActif(0);
                setOuvert(true);
              }}
              onFocus={() => saisie.trim() && setOuvert(true)}
              onKeyDown={touche}
              className={`w-full rounded-lg border bg-white py-2.5 pl-9 pr-9 text-sm text-night-900 placeholder:text-slate-400 transition-all duration-150 focus:outline-none focus:ring-2 dark:bg-night-800 dark:text-slate-100 dark:placeholder:text-slate-500 ${
                erreur
                  ? 'border-red-400 focus:ring-red-400/50 dark:border-red-500/70'
                  : 'border-slate-300 focus:border-sky-400 focus:ring-sky-400/50 dark:border-night-600'
              }`}
            />
            {recherche && (
              <Loader2 size={15} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-slate-400" />
            )}
          </div>

          {ouvert && options.length > 0 && (
            <ul
              id={listeId}
              role="listbox"
              aria-label={tr('Clients correspondants')}
              className="absolute z-30 mt-1 max-h-72 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-night-700 dark:bg-night-900"
            >
              {options.map((o, i) => (
                <li
                  key={o.type === 'client' ? o.c.id : 'creer'}
                  id={`${id}-option-${i}`}
                  role="option"
                  aria-selected={actif === i}
                  onMouseEnter={() => setActif(i)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    if (o.type === 'client') choisir(o.c);
                    else ouvrirCreation();
                  }}
                  className={`flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm ${
                    actif === i ? 'bg-slate-100 dark:bg-night-800' : ''
                  } ${o.type === 'creer' ? 'mt-1 border-t border-slate-100 pt-2.5 dark:border-night-700' : ''}`}
                >
                  {o.type === 'client' ? (
                    <>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-night-900 dark:text-slate-100">{o.c.nom}</span>
                        <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                          {o.c.code}
                          {o.c.telephone ? ` · ${o.c.telephone}` : ''}
                        </span>
                      </span>
                      {o.c.reste > 0 && (
                        <span className="shrink-0 text-xs text-red-600 dark:text-red-400">{tr('impayé')}</span>
                      )}
                    </>
                  ) : (
                    <span className="flex items-center gap-2 font-medium text-cargo-700 dark:text-cargo-300">
                      <Plus size={15} /> {trx('Créer le client « {0} »', saisie.trim())}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}

          {erreur ? (
            <p
              id={`${id}-erreur`}
              role="alert"
              className="mt-1 flex items-start gap-1 text-xs text-red-600 dark:text-red-400"
            >
              <AlertCircle size={13} className="mt-px shrink-0" aria-hidden="true" />
              {erreur}
            </p>
          ) : (
            <p id={`${id}-aide`} className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              {tr('Nouveau client ? Tapez son nom puis choisissez « Créer le client ».')}
            </p>
          )}
        </>
      )}

      {creation && (
        <div className="rounded-xl border border-cargo-500/40 bg-cargo-500/5 p-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-cargo-700 dark:text-cargo-300">
            {tr('Nouveau client')}
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Input
              aria-label={tr('Nom complet du nouveau client')}
              placeholder={tr('Nom complet (ou raison sociale)')}
              value={nom}
              error={v.erreurs.fullName}
              onChange={(e) => {
                setNom(e.target.value);
                v.effacer('fullName');
              }}
            />
            <Input
              aria-label={tr('WhatsApp du nouveau client (facultatif)')}
              inputMode="tel"
              placeholder={tr('WhatsApp (facultatif) : {0}', EXEMPLES[corridor])}
              value={whatsapp}
              error={v.erreurs.phoneWhatsapp}
              onChange={(e) => {
                setWhatsapp(e.target.value);
                v.effacer('phoneWhatsapp');
              }}
            />
          </div>
          <div className="mt-2">
            <Textarea
              aria-label={tr('Adresse du nouveau client')}
              rows={2}
              placeholder={tr('Adresse (imprimée sur la facture) : n°, rue, code postal, ville, pays')}
              value={adresse}
              onChange={(e) => setAdresse(e.target.value)}
            />
          </div>
          <div className="mt-2">
            <ChampLangue value={langue} onChange={setLangue} />
          </div>
          <div className="mt-2 flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setCreation(false)}>
              {tr('Annuler')}
            </Button>
            <Button size="sm" loading={enregistrement} onClick={creer}>
              {tr('Créer et choisir ce client')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
