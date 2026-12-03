import { Router, Request, Response } from 'express';
import { requireAuth, requireRole } from '@/middleware/auth';
import { asyncHandler } from '@/lib/asyncHandler';
import { handleError } from '@/lib/errors';
import { ROLE_NAMES } from '@/config/roles';
import { modificationMembreSchema, nouveauMembreSchema } from './equipe.schema';
import * as service from './equipe.service';

// /api/v1/equipe — comptes de l'équipe (rôle, corridors rattachés, activation). Admin seulement.
export const equipeRouter = Router();

equipeRouter.use(requireAuth, requireRole(ROLE_NAMES.ADMIN));

const handle = (fn: (req: Request) => Promise<unknown>, status = 200) =>
  asyncHandler(async (req: Request, res: Response) => {
    try {
      return res.status(status).json({ success: true, data: (await fn(req)) ?? null, error: null });
    } catch (error) {
      return handleError(res, error);
    }
  });

const valider = <T>(
  parsed: { success: true; data: T } | { success: false; error: { issues: { message: string }[] } },
) => {
  if (!parsed.success) throw new service.EquipeError(parsed.error.issues[0].message);
  return parsed.data;
};

equipeRouter.get(
  '/',
  handle(() => service.listEquipe()),
);
equipeRouter.post(
  '/',
  handle((req) => service.creerMembre(valider(nouveauMembreSchema.safeParse(req.body)), req.user!.sub), 201),
);
equipeRouter.patch(
  '/:id',
  handle((req) =>
    service.modifierMembre(req.params.id, valider(modificationMembreSchema.safeParse(req.body)), req.user!.sub),
  ),
);
