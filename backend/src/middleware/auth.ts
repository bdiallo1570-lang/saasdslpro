import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken, AccessTokenPayload } from '@/lib/jwt';
import { prisma } from '@/lib/prisma';
import { asyncHandler } from '@/lib/asyncHandler';

declare global {
  namespace Express {
    interface Request {
      user?: AccessTokenPayload;
    }
  }
}

// Le jeton prouve l'identité ; le compte est relu en base à chaque requête : un compte désactivé par
// l'Admin perd l'accès tout de suite (et non à l'expiration du jeton, 15 minutes plus tard), et un
// changement de rôle s'applique aussitôt.
export const requireAuth = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, data: null, error: 'Authentification requise.' });
  }

  let jeton: AccessTokenPayload;
  try {
    jeton = verifyAccessToken(header.slice('Bearer '.length));
  } catch {
    return res.status(401).json({ success: false, data: null, error: 'Session invalide ou expirée.' });
  }
  const compte = await prisma.user.findUnique({
    where: { id: jeton.sub },
    select: { isActive: true, deletedAt: true, role: { select: { roleName: true } } },
  });
  if (!compte || !compte.isActive || compte.deletedAt) {
    return res.status(401).json({ success: false, data: null, error: 'Session invalide ou expirée.' });
  }
  req.user = { ...jeton, roleName: compte.role.roleName };
  next();
});

// Vérifie que l'utilisateur possède l'un des rôles autorisés.
export function requireRole(...allowedRoles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user || !allowedRoles.includes(req.user.roleName)) {
      return res.status(403).json({ success: false, data: null, error: 'Accès refusé : rôle insuffisant.' });
    }
    next();
  };
}

// Vérifie une permission granulaire issue de Role.permissionsJson.
// Utilisé notamment pour restreindre les vues financières / marges bénéficiaires à l'Admin.
export function requirePermission(permissionKey: string) {
  return asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ success: false, data: null, error: 'Authentification requise.' });
    }

    const role = await prisma.role.findUnique({ where: { roleName: req.user.roleName } });
    const permissions = (role?.permissionsJson as Record<string, boolean>) ?? {};

    if (!permissions[permissionKey]) {
      return res.status(403).json({ success: false, data: null, error: 'Accès refusé : permission manquante.' });
    }
    next();
  });
}
