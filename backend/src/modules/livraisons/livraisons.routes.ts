import { Router, Request, Response } from 'express';
import { requireAuth, requirePermission, requireRole } from '@/middleware/auth';
import { asyncHandler } from '@/lib/asyncHandler';
import { handleError } from '@/lib/errors';
import { ROLE_NAMES } from '@/config/roles';
import { deblocageSchema, departSchema, livreSchema } from './livraisons.schema';
import * as service from './livraisons.service';

// /api/v1/livraisons — livraison à domicile du corridor de la requête (en-tête X-Corridor, voir
// middleware/corridor.ts) : Admin et Agent destination. Le déblocage sans paiement est réservé à
// l'Admin (permission livraison:deblocage_force, comme à Madina).
export const livraisonsRouter = Router();

livraisonsRouter.use(requireAuth, requireRole(ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_DESTINATION));

const handle = (fn: (req: Request) => Promise<unknown>) =>
  asyncHandler(async (req: Request, res: Response) => {
    try {
      return res.status(200).json({ success: true, data: (await fn(req)) ?? null, error: null });
    } catch (error) {
      return handleError(res, error);
    }
  });

const valider = <T>(
  parsed: { success: true; data: T } | { success: false; error: { issues: { message: string }[] } },
) => {
  if (!parsed.success) throw new service.LivraisonError(parsed.error.issues[0].message);
  return parsed.data;
};

const etat = (req: Request): service.EtatLivraison => {
  const e = String(req.query.etat ?? 'a_livrer');
  return e in service.ETATS_LIVRAISON ? (e as service.EtatLivraison) : 'a_livrer';
};

livraisonsRouter.get(
  '/',
  handle((req) => service.listLivraisons(etat(req))),
);
livraisonsRouter.get(
  '/reglages',
  handle(() => service.reglagesLivraison()),
);
livraisonsRouter.post(
  '/:colisId/debloquer',
  requirePermission('livraison:deblocage_force'),
  handle((req) =>
    service.debloquer(req.params.colisId, valider(deblocageSchema.safeParse(req.body)).motif, req.user!.sub),
  ),
);
livraisonsRouter.post(
  '/:colisId/depart',
  handle((req) => service.depart(req.params.colisId, valider(departSchema.safeParse(req.body)), req.user!.sub)),
);
livraisonsRouter.post(
  '/:colisId/livre',
  handle((req) => service.livrer(req.params.colisId, valider(livreSchema.safeParse(req.body)), req.user!.sub)),
);
