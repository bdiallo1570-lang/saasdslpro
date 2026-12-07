import { Router } from 'express';
import { requireAuth, requirePermission } from '@/middleware/auth';
import { asyncHandler } from '@/lib/asyncHandler';
import { getDashboardOverview } from './dashboard.service';
import { corridorCourant } from '@/lib/corridorContexte';
import { DeviseAffichage, getVueGlobale, Periode } from './vueGlobale';

// Point d'entrée du Dashboard Financier Admin — vue d'ensemble transversale de l'activité
// (colis en transit, lots actifs, CA encaissé, impayés, caisse du jour). Réservé à l'Admin
// via la permission finance:read_margins (données financières sensibles).
export const dashboardRouter = Router();

dashboardRouter.get(
  '/financier',
  requireAuth,
  requirePermission('finance:read_margins'),
  asyncHandler(async (_req, res) => {
    const overview = await getDashboardOverview();
    res.status(200).json({ success: true, data: overview, error: null });
  }),
);

// Dashboard global des quatre corridors (Admin, espace « Vue globale ») : appelé avec l'en-tête
// X-Corridor « TOUS ». ?periode=mois|trimestre|annee & ?devise=GNF|EUR|USD
const PERIODES: Periode[] = ['mois', 'trimestre', 'annee'];
const DEVISES: DeviseAffichage[] = ['GNF', 'EUR', 'USD'];

dashboardRouter.get(
  '/global',
  requireAuth,
  requirePermission('dashboard:financier'),
  asyncHandler(async (req, res) => {
    // Sans « TOUS », la requête serait limitée à un corridor : totaux faux, donc refusée
    if (corridorCourant()) {
      return res
        .status(400)
        .json({ success: false, data: null, error: 'Vue globale : en-tête X-Corridor « TOUS » attendu.' });
    }
    const periode = PERIODES.find((p) => p === req.query.periode) ?? 'mois';
    const devise = DEVISES.find((d) => d === req.query.devise) ?? 'GNF';
    return res.status(200).json({ success: true, data: await getVueGlobale(periode, devise), error: null });
  }),
);
