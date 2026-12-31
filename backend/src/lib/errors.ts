import { Prisma } from '@prisma/client';
import { Response } from 'express';

// Erreur métier attendue (ressource introuvable, règle violée...) : renvoyée telle quelle au
// client avec son code HTTP. Chaque module en dérive sa propre classe (FactureError, ...).
export class AppError extends Error {
  constructor(
    message: string,
    public statusCode = 400,
  ) {
    super(message);
  }
}

// Erreurs attendues de la base (saisies simultanées, doublon, fiche disparue) : un message clair au lieu
// d'une « erreur interne ». Toute autre erreur renvoie null et reste une vraie erreur du serveur.
export function erreurConnue(error: unknown): AppError | null {
  if (error instanceof AppError) return error;
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return null;
  switch (error.code) {
    case 'P2002':
      return new AppError('Cet enregistrement existe déjà : actualisez la page.', 409);
    case 'P2025':
      return new AppError('Élément introuvable : il a peut-être été modifié ou supprimé. Actualisez la page.', 404);
    case 'P2003':
      return new AppError('Un élément lié est introuvable : actualisez la page.', 409);
    case 'P2024':
    case 'P2028':
    case 'P2034':
      return new AppError('Le serveur est très sollicité : rien n’a été enregistré, réessayez.', 503);
    default:
      return null;
  }
}

export function handleError(res: Response, error: unknown) {
  const connue = erreurConnue(error);
  if (connue) {
    if (connue !== error) console.warn('Erreur de base traduite :', (error as Error).message);
    return res.status(connue.statusCode).json({ success: false, data: null, error: connue.message });
  }
  console.error(error);
  return res.status(500).json({ success: false, data: null, error: 'Erreur interne du serveur.' });
}
