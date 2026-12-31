import { Router, Request, Response, NextFunction } from 'express';
import { CorridorCode } from '@prisma/client';
import { requireAuth, requirePermission, requireRole } from '@/middleware/auth';
import { asyncHandler } from '@/lib/asyncHandler';
import { handleError } from '@/lib/errors';
import { ROLE_NAMES } from '@/config/roles';
import { getClientLink, getDocument } from '@/modules/documents/documents.service';
import type { DocumentType } from '@/lib/documentLinks';
import {
  annulationSchema,
  corridorCodeSchema,
  devisCorridorSchema,
  factureCorridorSchema,
  modificationFactureSchema,
  paiementCorridorSchema,
  livraisonReglagesSchema,
  minimumM3Schema,
  pagePubliqueSchema,
  profilSchema,
  statutDevisSchema,
  tarifSchema,
  transportSchema,
  depenseMaritimeSchema,
} from './corridors.schema';
import * as service from './corridors.service';
import * as maritime from './corridors.maritime';
import { encaisserAcompte, relancerFacture } from './facturationLot';
import { createClientSchema } from '@/modules/clients/clients.schema';
import { createClient } from '@/modules/clients/clients.service';
import { corridorsAutorises } from '@/lib/corridorAcces';

// /api/v1/corridors/:code/… — documents financiers des corridors Europe (EU), États-Unis (US) et
// Canada (CA). Accès par rôle : Admin et Agent Chine (tous les corridors), Agent destination (ses
// corridors) ; la configuration (identité, taxe, tarifs) est réservée à l'Admin.
export const corridorsRouter = Router({ mergeParams: true });

// Guinée (GN) : seulement les documents maritimes en USD, ouverts aussi à l'Agent Guinée et au Caissier
// (Guinée uniquement : un caissier rattaché à un autre corridor n'y gagne aucun accès)
const ROLES_GUINEE: string[] = [ROLE_NAMES.AGENT_GUINEE, ROLE_NAMES.CAISSIER];
corridorsRouter.use(
  requireAuth,
  requireRole(ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_CHINE, ROLE_NAMES.AGENT_DESTINATION, ...ROLES_GUINEE),
);
const adminSeulement = requireRole(ROLE_NAMES.ADMIN);

const code = (req: Request) => req.params.code as CorridorCode;

// Voie demandée (?transport=AERIEN|MARITIME) ; absente : tout le corridor
const transport = (req: Request) => {
  const parsed = transportSchema.safeParse(req.query.transport);
  return parsed.success ? parsed.data : undefined;
};

// Corridor inconnu (ex. /corridors/xx) : 404 avant tout traitement
corridorsRouter.param('code', (req: Request, res: Response, next: NextFunction, valeur: string) => {
  const parsed = corridorCodeSchema.safeParse(valeur);
  if (!parsed.success) return res.status(404).json({ success: false, data: null, error: 'Corridor inconnu.' });
  req.params.code = parsed.data;
  if (parsed.data !== 'GN' && ROLES_GUINEE.includes(req.user!.roleName)) {
    return res.status(403).json({ success: false, data: null, error: 'Vous n’avez pas accès à ce corridor.' });
  }
  // Agent destination : seulement les corridors auxquels il est rattaché
  corridorsAutorises(req.user!.sub, req.user!.roleName)
    .then((autorises) =>
      autorises.includes(parsed.data)
        ? next()
        : res.status(403).json({ success: false, data: null, error: 'Vous n’avez pas accès à ce corridor.' }),
    )
    .catch(next);
});

const handle = (fn: (req: Request) => Promise<unknown>, status = 200) =>
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const data = await fn(req);
      return res.status(status).json({ success: true, data: data ?? null, error: null });
    } catch (error) {
      return handleError(res, error);
    }
  });

const valider = <T>(
  parsed: { success: true; data: T } | { success: false; error: { issues: { message: string }[] } },
) => {
  if (!parsed.success) throw new service.CorridorError(parsed.error.issues[0].message);
  return parsed.data;
};

// PDF servi après contrôle du corridor : l'identifiant doit appartenir au corridor de l'adresse
const pdf = (type: (req: Request) => DocumentType, verifier: (req: Request) => Promise<unknown>) =>
  asyncHandler(async (req: Request, res: Response) => {
    try {
      await verifier(req);
      const { buffer, filename } = await getDocument(type(req), req.params.id);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
      return res.status(200).send(buffer);
    } catch (error) {
      return handleError(res, error);
    }
  });

const lien = (type: (req: Request) => DocumentType, verifier: (req: Request) => Promise<unknown>) =>
  handle(async (req) => {
    await verifier(req);
    return getClientLink(type(req), req.params.id);
  });

const verifDevis = (req: Request) => service.getDevis(code(req), req.params.id);
const verifFacture = (req: Request) => service.getFacture(code(req), req.params.id);
const verifPaiement = (req: Request) => service.getPaiement(code(req), req.params.id);
const variante = (req: Request): DocumentType => (req.query.variante === 'proforma' ? 'cproforma' : 'cdevis');
const fixe = (t: DocumentType) => () => t;

// ─── Configuration ───────────────────────────────────────────────────────
corridorsRouter.get(
  '/:code/profil',
  handle(async (req) => service.serializeProfil(await service.getProfil(code(req)))),
);
corridorsRouter.put(
  '/:code/profil',
  adminSeulement,
  handle((req) => service.updateProfil(code(req), valider(profilSchema.safeParse(req.body)), req.user!.sub)),
);
corridorsRouter.put(
  '/:code/livraison',
  adminSeulement,
  handle((req) =>
    service.setReglagesLivraison(code(req), valider(livraisonReglagesSchema.safeParse(req.body)), req.user!.sub),
  ),
);
corridorsRouter.put(
  '/:code/minimum-m3',
  adminSeulement,
  handle((req) =>
    service.setMinimumM3(code(req), valider(minimumM3Schema.safeParse(req.body)).minimumM3, req.user!.sub),
  ),
);
corridorsRouter.put(
  '/:code/page-publique',
  adminSeulement,
  handle((req) => service.setPagePublique(code(req), valider(pagePubliqueSchema.safeParse(req.body)), req.user!.sub)),
);
corridorsRouter.get(
  '/:code/tarifs',
  handle((req) => service.getTarifs(code(req))),
);
corridorsRouter.get(
  '/:code/tarifs/historique',
  handle((req) => service.getHistoriqueTarifs(code(req))),
);
corridorsRouter.put(
  '/:code/tarifs',
  adminSeulement,
  handle((req) => {
    const { type, prix } = valider(tarifSchema.safeParse(req.body));
    return service.setTarif(code(req), type, prix, req.user!.sub);
  }),
);

// ─── Devis / proformas ───────────────────────────────────────────────────
corridorsRouter.get(
  '/:code/devis',
  handle((req) =>
    service.listDevis(code(req), {
      q: req.query.q as string | undefined,
      statut: req.query.statut as string | undefined,
      transport: transport(req),
    }),
  ),
);
corridorsRouter.get(
  '/:code/devis/:id',
  handle(async (req) => service.serializeDevis(await verifDevis(req))),
);
corridorsRouter.post(
  '/:code/devis',
  handle((req) => service.createDevis(code(req), valider(devisCorridorSchema.safeParse(req.body)), req.user!.sub), 201),
);
corridorsRouter.put(
  '/:code/devis/:id',
  handle((req) => service.updateDevis(code(req), req.params.id, valider(devisCorridorSchema.safeParse(req.body)))),
);
corridorsRouter.patch(
  '/:code/devis/:id/statut',
  handle((req) =>
    service.setStatutDevis(code(req), req.params.id, valider(statutDevisSchema.safeParse(req.body)).status),
  ),
);
corridorsRouter.delete(
  '/:code/devis/:id',
  handle((req) => service.deleteDevis(code(req), req.params.id)),
);
corridorsRouter.get('/:code/devis/:id/pdf', pdf(variante, verifDevis));
corridorsRouter.get('/:code/devis/:id/lien-client', lien(variante, verifDevis));

// ─── Factures ────────────────────────────────────────────────────────────
corridorsRouter.get(
  '/:code/factures',
  handle((req) =>
    service.listFactures(code(req), {
      q: req.query.q as string | undefined,
      statut: req.query.statut as string | undefined,
      transport: transport(req),
    }),
  ),
);
corridorsRouter.get(
  '/:code/factures/:id',
  handle(async (req) => service.serializeFacture(await verifFacture(req))),
);
corridorsRouter.post(
  '/:code/factures',
  handle(
    (req) => service.createFacture(code(req), valider(factureCorridorSchema.safeParse(req.body)), req.user!.sub),
    201,
  ),
);
// Modification tracée (motif obligatoire, historique avant → après)
corridorsRouter.put(
  '/:code/factures/:id',
  handle((req) =>
    service.modifierFacture(
      code(req),
      req.params.id,
      valider(modificationFactureSchema.safeParse(req.body)),
      req.user!.sub,
    ),
  ),
);
corridorsRouter.post(
  '/:code/factures/:id/annuler',
  handle((req) =>
    service.annulerFacture(
      code(req),
      req.params.id,
      valider(annulationSchema.safeParse(req.body)).motif,
      req.user!.sub,
    ),
  ),
);
// Relance WhatsApp d'une facture impayée
corridorsRouter.post(
  '/:code/factures/:id/relance',
  handle((req) => relancerFacture(code(req), req.params.id, req.user!.sub)),
);
corridorsRouter.get('/:code/factures/:id/pdf', pdf(fixe('cfacture'), verifFacture));
corridorsRouter.get('/:code/factures/:id/lien-client', lien(fixe('cfacture'), verifFacture));

// ─── Encaissements, reçus, caisse et encours ─────────────────────────────
corridorsRouter.post(
  '/:code/factures/:id/paiements',
  handle(
    (req) =>
      service.createPaiement(
        code(req),
        req.params.id,
        valider(paiementCorridorSchema.safeParse(req.body)),
        req.user!.sub,
      ),
    201,
  ),
);
// Règlement d'un colis : situation (facture ou estimation, versements) et acompte avant la facture
corridorsRouter.get(
  '/:code/colis/:colisId/reglement',
  handle((req) => service.getReglementColis(code(req), req.params.colisId)),
);
corridorsRouter.post(
  '/:code/colis/:colisId/acomptes',
  handle(
    (req) =>
      encaisserAcompte(
        code(req),
        req.params.colisId,
        valider(paiementCorridorSchema.safeParse(req.body)),
        req.user!.sub,
      ),
    201,
  ),
);
corridorsRouter.get(
  '/:code/paiements',
  handle((req) => {
    const date = (v: unknown, fin = false) => {
      if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return undefined;
      return new Date(`${v}T${fin ? '23:59:59.999' : '00:00:00'}Z`);
    };
    return service.getJournal(code(req), {
      du: date(req.query.du),
      au: date(req.query.au, true),
      transport: transport(req),
    });
  }),
);
corridorsRouter.get('/:code/paiements/:id/pdf', pdf(fixe('crecu'), verifPaiement));
corridorsRouter.get('/:code/paiements/:id/lien-client', lien(fixe('crecu'), verifPaiement));
corridorsRouter.get(
  '/:code/encours',
  handle((req) => service.getEncours(code(req), transport(req))),
);

// ─── Bilan financier et clients du corridor ──────────────────────────────
const dateQuery = (v: unknown, fin = false) => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return undefined;
  return new Date(`${v}T${fin ? '23:59:59.999' : '00:00:00'}Z`);
};

// ─── Dépenses et rentabilité maritimes (par période) ─────────────────────
// Mêmes droits que les dépenses des lots : lecture et saisie (Admin, agents de destination),
// suppression (Admin)
const periodeQuery = (req: Request) => ({ du: dateQuery(req.query.du), au: dateQuery(req.query.au, true) });
corridorsRouter.get(
  '/:code/maritime/depenses',
  requirePermission('lots:read_costs'),
  handle((req) => maritime.listDepensesMaritimes(code(req), periodeQuery(req))),
);
corridorsRouter.post(
  '/:code/maritime/depenses',
  requirePermission('lots:write_costs'),
  handle(
    (req) =>
      maritime.createDepenseMaritime(code(req), valider(depenseMaritimeSchema.safeParse(req.body)), req.user!.sub),
    201,
  ),
);
corridorsRouter.delete(
  '/:code/maritime/depenses/:id',
  requirePermission('lots:delete_costs'),
  handle((req) => maritime.deleteDepenseMaritime(code(req), req.params.id, req.user!.sub)),
);
corridorsRouter.get(
  '/:code/maritime/rentabilite',
  requirePermission('lots:read_costs'),
  handle((req) => maritime.getRentabiliteMaritime(code(req), periodeQuery(req))),
);
corridorsRouter.get(
  '/:code/bilan',
  handle((req) =>
    service.getBilan(code(req), {
      du: dateQuery(req.query.du),
      au: dateQuery(req.query.au, true),
      transport: transport(req),
    }),
  ),
);
corridorsRouter.get(
  '/:code/clients',
  handle((req) => service.listClientsCorridor(code(req), req.query.q as string | undefined)),
);
// Création d'un client depuis l'espace du corridor : même fichier client et même code (DSL-…)
// que la Guinée ; l'accès suit les rôles du corridor (Admin, Agent Chine)
corridorsRouter.post(
  '/:code/clients',
  handle(async (req) => {
    const input = valider(createClientSchema.safeParse(req.body));
    const client = await createClient(input);
    return { id: client.id, code: client.clientCode, nom: client.fullName };
  }, 201),
);
