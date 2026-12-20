import type { NextFunction, Request, Response } from 'express';
import type { ModeTransport } from '@prisma/client';
import { asyncHandler } from '@/lib/asyncHandler';
import { contexteCorridor } from '@/lib/corridorContexte';
import { CORRIDORS, corridorsAutorises, estCorridor } from '@/lib/corridorAcces';
import { verifyAccessToken } from '@/lib/jwt';

// Corridor de la requête, pour les routes d'exploitation (lots, colis, factures, caisse…) :
// l'écran l'envoie dans l'en-tête X-Corridor (Guinée par défaut) ; il est refusé si le compte n'y a
// pas droit, puis posé pour toute la requête : le client Prisma limite alors les données à ce
// corridor (voir lib/corridorContexte.ts).
// Sans jeton (pages publiques : suivi de colis, tarifs, liens de documents), rien n'est posé et le
// comportement reste celui d'origine ; l'authentification elle-même reste faite par chaque routeur.
export const corridorDeLaRequete = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return next();
  let user;
  try {
    user = verifyAccessToken(header.slice('Bearer '.length));
  } catch {
    return next();
  }

  // Voie de l'onglet ouvert (en-tête X-Transport : AERIEN ou MARITIME) ; absente = les deux voies
  const voie = String(req.header('x-transport') ?? '')
    .trim()
    .toUpperCase();
  if (voie && voie !== 'AERIEN' && voie !== 'MARITIME') {
    return res.status(400).json({ success: false, data: null, error: 'Voie de transport inconnue.' });
  }
  const transport = (voie || undefined) as ModeTransport | undefined;

  const demande = String(req.header('x-corridor') ?? 'GN')
    .trim()
    .toUpperCase();
  // « TOUS » : vue de toutes les destinations (ex. colis enregistrés à Guangzhou), réservée aux
  // comptes qui voient les quatre corridors (Admin, Agent Chine) ; aucun filtre n'est alors posé
  if (demande === 'TOUS') {
    const autorises = await corridorsAutorises(user.sub, user.roleName);
    if (autorises.length !== CORRIDORS.length) {
      return res.status(403).json({ success: false, data: null, error: 'Vous n’avez pas accès à tous les corridors.' });
    }
    return transport ? contexteCorridor.run({ transport }, () => next()) : next();
  }
  if (!estCorridor(demande)) {
    return res.status(400).json({ success: false, data: null, error: 'Corridor inconnu.' });
  }
  const autorises = await corridorsAutorises(user.sub, user.roleName);
  if (!autorises.includes(demande)) {
    return res.status(403).json({ success: false, data: null, error: 'Vous n’avez pas accès à ce corridor.' });
  }
  contexteCorridor.run({ corridor: demande, transport }, () => next());
});
