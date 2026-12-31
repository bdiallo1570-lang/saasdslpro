import { LOCALE, tr, trx } from '@/lib/i18n';
import { useState } from 'react';
import { ChevronDown, History } from 'lucide-react';
import { EtatFacture, ModificationFacture, montant } from './corridors.api';

// Historique des modifications d'une facture de corridor : pour chacune, la date, l'auteur, le
// motif, et ce qui a changé (avant → après). Replié par défaut sous la facture.

const date = (d: string) =>
  new Date(d).toLocaleString(LOCALE, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
const jour = (d: string | null) =>
  d ? new Date(d).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' }) : tr('aucune');
const ligneTexte = (l: EtatFacture['lignes'][number], devise: string) =>
  `${l.libelle} · ${l.quantite.toLocaleString(LOCALE)} ${l.unite} × ${montant(l.prixUnitaire, devise)}`;

// Liste des changements lisibles entre deux états
function changements(a: EtatFacture, b: EtatFacture, devise: string) {
  const c: { quoi: string; avant: string; apres: string }[] = [];
  if (a.client.id !== b.client.id) {
    c.push({
      quoi: tr('Client'),
      avant: `${a.client.nom} (${a.client.code})`,
      apres: `${b.client.nom} (${b.client.code})`,
    });
  }
  const la = a.lignes.map((l) => ligneTexte(l, devise));
  const lb = b.lignes.map((l) => ligneTexte(l, devise));
  if (la.join('|') !== lb.join('|')) c.push({ quoi: tr('Lignes'), avant: la.join(' ; '), apres: lb.join(' ; ') });
  if (a.remise !== b.remise)
    c.push({ quoi: tr('Remise'), avant: montant(a.remise, devise), apres: montant(b.remise, devise) });
  if ((a.dateEcheance ?? '') !== (b.dateEcheance ?? '')) {
    c.push({ quoi: tr('Échéance'), avant: jour(a.dateEcheance), apres: jour(b.dateEcheance) });
  }
  if ((a.note ?? '') !== (b.note ?? '')) c.push({ quoi: tr('Note'), avant: a.note || '—', apres: b.note || '—' });
  if (a.totalTtc !== b.totalTtc) {
    c.push({ quoi: tr('Total'), avant: montant(a.totalTtc, devise), apres: montant(b.totalTtc, devise) });
  }
  return c;
}

export function HistoriqueFacture({ modifications, devise }: { modifications: ModificationFacture[]; devise: string }) {
  const [ouvert, setOuvert] = useState(false);
  if (modifications.length === 0) return null;
  const derniere = modifications[modifications.length - 1];

  return (
    <div className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/5 text-xs">
      <button
        type="button"
        onClick={() => setOuvert((o) => !o)}
        aria-expanded={ouvert}
        className="flex w-full items-center gap-2 px-3 py-2 text-left text-amber-800 dark:text-amber-200"
      >
        <History size={13} className="shrink-0" />
        <span className="flex-1">
          {trx(
            'Modifiée {0} fois · dernière le {1} par {2}',
            modifications.length,
            date(derniere.createdAt),
            derniere.auteur,
          )}
        </span>
        <ChevronDown size={14} className={`shrink-0 transition-transform ${ouvert ? 'rotate-180' : ''}`} />
      </button>
      {ouvert && (
        <ol className="space-y-3 border-t border-amber-500/20 px-3 py-3">
          {[...modifications].reverse().map((m) => (
            <li key={m.id}>
              <p className="font-medium text-night-900 dark:text-slate-100">
                {date(m.createdAt)} · {m.auteur}
              </p>
              <p className="mt-0.5 text-slate-600 dark:text-slate-300">{trx('Motif : {0}', m.motif)}</p>
              <ul className="mt-1.5 space-y-1">
                {changements(m.avant, m.apres, devise).map((c) => (
                  <li key={c.quoi} className="text-slate-600 dark:text-slate-300">
                    <span className="font-medium text-night-800 dark:text-slate-200">{c.quoi} :</span>{' '}
                    <span className="line-through decoration-slate-400">{c.avant}</span> →{' '}
                    <span className="font-medium text-night-900 dark:text-white">{c.apres}</span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
