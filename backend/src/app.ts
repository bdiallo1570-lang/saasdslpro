import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from '@/config/env';
import { AppError, erreurConnue } from '@/lib/errors';
import { langueDeLaRequete } from '@/lib/langue';
import { authRouter } from '@/modules/auth/auth.routes';
import { dashboardRouter } from '@/modules/users/dashboard.routes';
import { clientsRouter } from '@/modules/clients/clients.routes';
import { colisRouter } from '@/modules/colis/colis.routes';
import { lotsRouter } from '@/modules/lots/lots.routes';
import { warehousesRouter } from '@/modules/warehouses/warehouses.routes';
import { pricingRouter } from '@/modules/pricing/pricing.routes';
import { documentsRouter } from '@/modules/documents/documents.routes';
import { portailRouter } from '@/modules/portail/portail.routes';
import { devisRouter } from '@/modules/devis/devis.routes';
import { corridorsRouter } from '@/modules/corridors/corridors.routes';
import { facturesRouter } from '@/modules/factures/factures.routes';
import { paiementsRouter } from '@/modules/paiements/paiements.routes';
import { caisseRouter } from '@/modules/caisse/caisse.routes';
import { creancesRouter } from '@/modules/creances/creances.routes';
import { exchangeRatesRouter } from '@/modules/exchangeRates/exchangeRates.routes';
import { auditRouter } from '@/modules/audit/audit.routes';
import { depenseLotRouter } from '@/modules/lots/depenses/depenseLot.routes';
import { alertesRouter } from '@/modules/alertes/alertes.routes';
import { parametresAlertesRouter } from '@/modules/parametres/parametresAlertes.routes';
import { apiGlobaleLimiter } from '@/middleware/antiSpam';
import { corridorDeLaRequete } from '@/middleware/corridor';
import { equipeRouter } from '@/modules/equipe/equipe.routes';
import { livraisonsRouter } from '@/modules/livraisons/livraisons.routes';

export const app = express();

// Nécessaire pour que le rate limiting (et tout req.ip) identifie le vrai client plutôt que le
// reverse proxy de l'hébergeur — sans ça, toutes les requêtes partageraient l'IP du proxy et
// un seul utilisateur pourrait bloquer tout le monde. `1` = on fait confiance au premier saut
// uniquement (le proxy immédiat), pas à une chaîne X-Forwarded-For arbitraire côté client.
app.set('trust proxy', 1);

// HTTPS obligatoire en production. L'hébergeur redirige déjà http → https, mais le serveur ne
// doit pas en dépendre : une requête que le proxy a reçue en http (X-Forwarded-Proto: http) est
// renvoyée vers la même adresse en https. Les sondes internes de l'hébergeur, sans cet en-tête,
// ne sont pas concernées.
if (env.NODE_ENV === 'production') {
  app.use((req, res, next) => {
    if (req.headers['x-forwarded-proto'] && !req.secure) {
      return res.redirect(308, `https://${req.headers.host}${req.originalUrl}`);
    }
    next();
  });
}

// HSTS : le navigateur n'utilise plus que https pour ce domaine pendant 2 ans (même durée que
// le site sur Vercel), sous-domaines compris
app.use(helmet({ strictTransportSecurity: { maxAge: 63072000, includeSubDomains: true, preload: true } }));
// Autorise à la fois localhost (accès depuis le PC) et l'IP réseau (accès depuis un téléphone
// sur le même Wi-Fi) — FRONTEND_URL peut contenir plusieurs origines séparées par une virgule.
const allowedOrigins = env.FRONTEND_URL.split(',').map((origin) => origin.trim());
// Vercel génère une URL unique par déploiement (preview ou production) en plus de l'alias
// stable — ex. saasdslpro-abc123-dsl-cargo.vercel.app. On autorise tout sous-domaine
// *.vercel.app pour ne pas casser l'accès à chaque nouveau déploiement.
const isVercelPreviewOrigin = (origin: string) => /^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(origin);
// En développement uniquement : accepte aussi les adresses du réseau local (192.168.x.x, 10.x.x.x,
// 172.16-31.x.x) pour pouvoir tester le site depuis un téléphone sur le même Wi-Fi.
const isLocalNetworkOrigin = (origin: string) =>
  env.NODE_ENV === 'development' &&
  /^http:\/\/(192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/.test(origin);
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin) || isVercelPreviewOrigin(origin) || isLocalNetworkOrigin(origin)) {
        callback(null, true);
      } else {
        console.warn(`CORS refusé pour l'origine : ${origin}`);
        callback(new AppError('Origine non autorisée par la politique CORS.', 403));
      }
    },
    credentials: true,
  }),
);
app.use(express.json());
app.use(langueDeLaRequete);
app.use(morgan(env.NODE_ENV === 'development' ? 'dev' : 'combined'));

app.get('/api/v1/health', (_req, res) => {
  res.status(200).json({ success: true, data: { status: 'ok' }, error: null });
});

// Plafond global par IP sur toute l'API (anti-spam ; voir middleware/antiSpam.ts)
app.use('/api/v1', apiGlobaleLimiter);

// Corridor de la requête (Guinée par défaut) sur les routes d'exploitation : les données lues et
// créées sont limitées à ce corridor (voir middleware/corridor.ts). Les clients forment un fichier
// commun ; les pages publiques (suivi, tarifs, documents, espace client) ne sont pas concernées.
app.use(
  [
    '/api/v1/dashboard',
    '/api/v1/colis',
    '/api/v1/lots',
    '/api/v1/warehouses',
    '/api/v1/devis',
    '/api/v1/factures',
    '/api/v1/paiements',
    '/api/v1/caisse',
    '/api/v1/creances',
    '/api/v1/depenses',
    '/api/v1/alertes',
    '/api/v1/livraisons',
    '/api/v1/audit',
  ],
  corridorDeLaRequete,
);

app.use('/api/v1/auth', authRouter);
// Comptes de l'équipe et rattachement aux corridors (Admin)
app.use('/api/v1/equipe', equipeRouter);
app.use('/api/v1/dashboard', dashboardRouter);
app.use('/api/v1/clients', clientsRouter);
app.use('/api/v1/colis', colisRouter);
app.use('/api/v1/lots', lotsRouter);
app.use('/api/v1/warehouses', warehousesRouter);
app.use('/api/v1/pricing', pricingRouter);
app.use('/api/v1/documents', documentsRouter);
app.use('/api/v1/me', portailRouter);
app.use('/api/v1/devis', devisRouter);
// Documents financiers des corridors Europe et États-Unis (tables séparées de la Guinée)
app.use('/api/v1/corridors', corridorsRouter);
app.use('/api/v1/factures', facturesRouter);
app.use('/api/v1/paiements', paiementsRouter);
app.use('/api/v1/caisse', caisseRouter);
app.use('/api/v1/creances', creancesRouter);
app.use('/api/v1/exchange-rates', exchangeRatesRouter);
app.use('/api/v1/audit', auditRouter);
app.use('/api/v1/depenses', depenseLotRouter);
app.use('/api/v1/alertes', alertesRouter);
// Livraison à domicile (Europe, États-Unis, Canada)
app.use('/api/v1/livraisons', livraisonsRouter);
app.use('/api/v1/parametres/alertes', parametresAlertesRouter);

// 404 par défaut
app.use((_req, res) => {
  res.status(404).json({ success: false, data: null, error: 'Ressource introuvable.' });
});

// Middleware d'erreur global — filet de sécurité final. Capture toute erreur transmise via
// next(err) (notamment par asyncHandler) pour éviter qu'une erreur non gérée (ex. base de
// données injoignable) ne fasse planter tout le process Node.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (res.headersSent) return;
  const connue = erreurConnue(err);
  if (connue) {
    if (connue !== err) console.warn('Erreur de base traduite :', (err as Error).message);
    return res.status(connue.statusCode).json({ success: false, data: null, error: connue.message });
  }
  // Corps de requête illisible (JSON mal formé, trop gros) : erreur du client, pas du serveur
  const status = (err as { status?: number; type?: string })?.status;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    const illisible = (err as { type?: string }).type === 'entity.parse.failed';
    return res.status(status).json({
      success: false,
      data: null,
      error: illisible ? 'Requête invalide : données mal formées.' : 'Requête refusée.',
    });
  }
  console.error(err);
  res.status(500).json({
    success: false,
    data: null,
    error: 'Erreur interne du serveur. Veuillez réessayer dans quelques instants.',
  });
});
