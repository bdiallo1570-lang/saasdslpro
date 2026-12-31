import { tr, trx } from '@/lib/i18n';
import { useEffect, useState } from 'react';
import { MapPin, MessageCircle, Search, Users } from 'lucide-react';
import { Card, Input, notify } from '@/ui';
import { extractErrorMessage } from '@/lib/apiClient';
import { ClientCorridor, CorridorCode, listClientsCorridor, montant } from './corridors.api';

// Clients vus depuis un corridor : fichier client commun, avec la situation de chacun dans CE
// corridor (devis, factures, facturé, payé, reste). Ceux qui ont une activité ici passent en tête.
export function ClientsPanel({
  corridor,
  devise,
  version,
}: {
  corridor: CorridorCode;
  devise: string;
  version: number;
}) {
  const [q, setQ] = useState('');
  const [clients, setClients] = useState<ClientCorridor[] | null>(null);

  useEffect(() => {
    let actif = true;
    const t = setTimeout(() => {
      listClientsCorridor(corridor, q)
        .then((c) => actif && setClients(c))
        .catch((err) => notify.error(extractErrorMessage(err)));
    }, 250);
    return () => {
      actif = false;
      clearTimeout(t);
    };
  }, [corridor, q, version]);

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search
          size={16}
          className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-slate-400"
        />
        <Input
          className="pl-9"
          aria-label={tr('Rechercher un client')}
          placeholder={tr('Rechercher un nom, un code DSL-… ou un numéro…')}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      {!clients ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-2xl bg-slate-100 dark:bg-night-800" />
          ))}
        </div>
      ) : clients.length === 0 ? (
        <Card className="p-10 text-center">
          <Users size={32} className="mx-auto text-slate-400" />
          <p className="mt-3 font-medium text-night-900 dark:text-slate-100">{tr('Aucun client trouvé')}</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {tr('Enregistrez un client avec le bouton « Nouveau client ».')}
          </p>
        </Card>
      ) : (
        <Card className="divide-y divide-slate-100 p-0 dark:divide-night-700">
          {clients.map((c) => {
            const actif = c.devis + c.factures > 0;
            return (
              <div key={c.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="font-medium text-night-900 dark:text-slate-100">
                    {c.nom} <span className="text-xs font-normal text-slate-500 dark:text-slate-400">· {c.code}</span>
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {c.telephone && (
                      <span className="inline-flex items-center gap-1">
                        <MessageCircle size={12} /> {c.telephone}
                      </span>
                    )}
                    {c.adresse ? (
                      <span className="inline-flex min-w-0 items-center gap-1">
                        <MapPin size={12} className="shrink-0" /> <span className="truncate">{c.adresse}</span>
                      </span>
                    ) : (
                      <span className="text-amber-700 dark:text-amber-400">
                        {tr('Adresse manquante (utile sur les factures)')}
                      </span>
                    )}
                  </p>
                </div>
                <div className="shrink-0 text-xs tabular-nums sm:text-right">
                  {actif ? (
                    <>
                      <p className="text-slate-600 dark:text-slate-300">
                        {trx(
                          '{0} devis · {1} facture{2} · facturé {3}',
                          c.devis,
                          c.factures,
                          c.factures > 1 ? 's' : '',
                          montant(c.facture, devise),
                        )}
                      </p>
                      <p
                        className={`mt-0.5 text-sm font-semibold ${
                          c.reste > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {c.reste > 0 ? tr('Doit {0}', montant(c.reste, devise)) : tr('À jour')}
                      </p>
                    </>
                  ) : (
                    <p className="text-slate-500 dark:text-slate-400">{tr('Pas encore d’activité sur ce corridor')}</p>
                  )}
                </div>
              </div>
            );
          })}
        </Card>
      )}
    </div>
  );
}
