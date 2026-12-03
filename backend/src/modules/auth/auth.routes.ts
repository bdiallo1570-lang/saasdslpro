import { Router } from 'express';
import * as authController from './auth.controller';
import { requireAuth } from '@/middleware/auth';
import { prisma } from '@/lib/prisma';
import { corridorsAutorises } from '@/lib/corridorAcces';
import { asyncHandler } from '@/lib/asyncHandler';
import {
  loginRateLimiter,
  otpRequestRateLimiter,
  otpVerifyRateLimiter,
  refreshRateLimiter,
} from '@/middleware/rateLimit';

import { envoiCodeParCompteLimiter, piegeARobots } from '@/middleware/antiSpam';

export const authRouter = Router();

// Anti-spam : piège à robots sur les formulaires publics ; les demandes de code sont en plus
// limitées par compte (3 par heure), pour qu'un numéro ne puisse pas être bombardé de codes.

authRouter.post('/login', loginRateLimiter, piegeARobots(), asyncHandler(authController.loginHandler));
authRouter.post(
  '/otp/request',
  otpRequestRateLimiter,
  piegeARobots('Si ce compte existe, un code a été envoyé par WhatsApp/SMS.'),
  envoiCodeParCompteLimiter,
  asyncHandler(authController.requestOtpHandler),
);
authRouter.post('/otp/verify', otpVerifyRateLimiter, asyncHandler(authController.verifyOtpHandler));
authRouter.post('/refresh', refreshRateLimiter, asyncHandler(authController.refreshHandler));
authRouter.post('/logout', asyncHandler(authController.logoutHandler));
authRouter.post(
  '/password/reset-request',
  otpRequestRateLimiter,
  piegeARobots('Si ce compte existe, un code de réinitialisation a été envoyé.'),
  envoiCodeParCompteLimiter,
  asyncHandler(authController.requestPasswordResetHandler),
);
authRouter.post(
  '/password/reset-confirm',
  otpVerifyRateLimiter,
  asyncHandler(authController.confirmPasswordResetHandler),
);

// Changement de mot de passe par l'utilisateur connecté (même limite d'essais que la connexion,
// l'ancien mot de passe étant vérifié)
authRouter.post('/password/change', requireAuth, loginRateLimiter, asyncHandler(authController.changePasswordHandler));

// Retourne le profil de l'utilisateur connecté (utile pour la redirection côté frontend au reload).
authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.sub },
      include: { role: true },
    });

    if (!user) {
      return res.status(404).json({ success: false, data: null, error: 'Utilisateur introuvable.' });
    }

    return res.status(200).json({
      success: true,
      data: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        phoneNumber: user.phoneNumber,
        location: user.location,
        role: user.role.roleName,
        // Corridors accessibles (espaces affichés dans le menu)
        corridors: await corridorsAutorises(user.id, user.role.roleName),
      },
      error: null,
    });
  }),
);
