import { useEffect, useState } from 'react';
import { apiClient, ApiResponse } from '@/lib/apiClient';
import { Card } from '@/ui';
import { FlagIcon } from '@/modules/landing/network/FlagIcon';

// Vue consolidée des quatre corridors (Admin) : activité du mois et reste à encaisser, chaque
// corridor dans sa devise (pas de conversion). Chaque carte mène à l'espace du corridor.

interface LigneCorridor {
  code: 'GN' | 'EU' | 'US' | 'CA';
  nom: string;
  devise: string;
  colisRecusMois: number;
  poidsRecuMoisKg: number;
  colisEnCours: number;
  factureMois: number;
  encaisseMois: number;
  resteAEncaisser: number;
}

const montant = (v: number, devise: string) =>
  `${(devise === 'GNF' ? Math.round(v) : v).toLocaleString('fr-FR', devise === 'GNF' ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${devise}`;

export function VueConsolidee() {
  const [lignes, setLignes] = useState<LigneCorridor[] | null>(null);

  useEffect(() => {
    apiClient
      .get<ApiResponse<LigneCorridor[]>>('/dashboard/consolide', { headers: { 'X-Corridor': 'TOUS' } })
      .then((r) => setLignes(r.data.data ?? []))
      .catch(() => setLignes([]));
  }, []);

  if (lignes && lignes.length === 0) return null;
  const mois = new Date().toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

  return (
    <section className="mb-8" aria-label="Vue consolidée des corridors">
      <h2 className="mb-3 text-sm font-medium text-slate-500 dark:text-slate-400">
        Les quatre corridors · {mois} (chacun dans sa devise)
      </h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {(lignes ?? [null, null, null, null]).map((l, i) =>
          !l ? (
            <div key={i} className="h-44 animate-pulse rounded-2xl bg-slate-100 dark:bg-night-800" />
          ) : (
            <a
              key={l.code}
              href={l.code === 'GN' ? '/dashboard/financier' : `/corridors/${l.code.toLowerCase()}/bilan`}
            >
              <Card className="h-full p-4 transition-colors hover:border-cargo-300 dark:hover:border-cargo-500/40">
                <p className="flex items-center gap-2 font-medium text-night-900 dark:text-slate-100">
                  <FlagIcon code={l.code} className="h-4 w-6" /> {l.nom}
                </p>
                <dl className="mt-3 space-y-1.5 text-sm">
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Colis reçus</dt>
                    <dd className="tabular-nums text-night-900 dark:text-slate-100">
                      {l.colisRecusMois} · {Math.round(l.poidsRecuMoisKg).toLocaleString('fr-FR')} kg
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Colis en route</dt>
                    <dd className="tabular-nums text-night-900 dark:text-slate-100">{l.colisEnCours}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Facturé</dt>
                    <dd className="tabular-nums text-night-900 dark:text-slate-100">
                      {montant(l.factureMois, l.devise)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Encaissé</dt>
                    <dd className="tabular-nums text-emerald-700 dark:text-emerald-400">
                      {montant(l.encaisseMois, l.devise)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2 border-t border-slate-100 pt-1.5 dark:border-night-700">
                    <dt className="text-slate-500 dark:text-slate-400">Reste à encaisser</dt>
                    <dd
                      className={`tabular-nums font-semibold ${l.resteAEncaisser > 0 ? 'text-red-600 dark:text-red-400' : 'text-night-900 dark:text-slate-100'}`}
                    >
                      {montant(l.resteAEncaisser, l.devise)}
                    </dd>
                  </div>
                </dl>
              </Card>
            </a>
          ),
        )}
      </div>
    </section>
  );
}
