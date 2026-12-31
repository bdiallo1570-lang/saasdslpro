import { Request, Response } from 'express';
import { prisma } from '@/lib/prisma';
import * as colisService from './colis.service';
import {
  createColisSchema,
  priceSimulationSchema,
  updateColisStatusSchema,
  updateColisPriceSchema,
  modifierColisSchema,
} from './colis.schema';
import { modifierColis, listHistoriqueColis } from './colis.modification';
import { getActivePricingRule } from './pricing';
import { canReadPricing, presentColis } from './colis.presenter';
import { cleProforma } from '@/modules/corridors/proformaColis';
import { getClientLink, getDocument } from '@/modules/documents/documents.service';
import { listPaiementsByFacture } from '@/modules/paiements/paiements.service';
import { AppError, handleError } from '@/lib/errors';

export async function createColisHandler(req: Request, res: Response) {
  const parsed = createColisSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, data: null, error: parsed.error.issues[0].message });
  }

  if (parsed.data.categorieTarif === 'PERSONNALISE' && req.user!.roleName !== 'Admin') {
    return res.status(403).json({
      success: false,
      data: null,
      error: 'Seul l\'Admin peut appliquer un tarif personnalisé.',
    });
  }

  try {
    const colis = await colisService.createColis(parsed.data, req.user!.sub);
    return res.status(201).json({ success: true, data: presentColis(colis, req.user!.roleName), error: null });
  } catch (error) {
    return handleError(res, error);
  }
}

export async function getColisHandler(req: Request, res: Response) {
  const colis = await colisService.getColisByTrackingId(req.params.trackingId);
  if (!colis) {
    return res.status(404).json({ success: false, data: null, error: 'Colis introuvable.' });
  }
  return res.status(200).json({ success: true, data: presentColis(colis, req.user!.roleName), error: null });
}

export async function listColisHandler(req: Request, res: Response) {
  const lotId = typeof req.query.lotId === 'string' ? req.query.lotId : undefined;
  const clientId = typeof req.query.clientId === 'string' ? req.query.clientId : undefined;
  const statusRaw = typeof req.query.status === 'string' ? req.query.status : undefined;
  const status = statusRaw?.includes(',') ? statusRaw.split(',') : statusRaw;
  const colis = await colisService.listColis({ lotId, clientId, status });
  return res.status(200).json({
    success: true,
    data: colis.map((c) => presentColis(c, req.user!.roleName)),
    error: null,
  });
}

export async function updateColisStatusHandler(req: Request, res: Response) {
  const parsed = updateColisStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, data: null, error: parsed.error.issues[0].message });
  }

  try {
    const colis = await colisService.updateColisStatus(
      req.params.trackingId,
      parsed.data.status,
      req.user!.sub,
    );
    return res.status(200).json({ success: true, data: presentColis(colis, req.user!.roleName), error: null });
  } catch (error) {
    return handleError(res, error);
  }
}

export async function updateColisPriceHandler(req: Request, res: Response) {
  const parsed = updateColisPriceSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, data: null, error: parsed.error.issues[0].message });
  }

  try {
    const colis = await colisService.updateColisPrice(
      req.params.trackingId,
      parsed.data.montantEstime,
      parsed.data.motif,
      req.user!.sub,
    );
    return res.status(200).json({ success: true, data: presentColis(colis, req.user!.roleName), error: null });
  } catch (error) {
    return handleError(res, error);
  }
}

// Correction des informations saisies (motif obligatoire, tracé avant → après)
export async function modifierColisHandler(req: Request, res: Response) {
  const parsed = modifierColisSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, data: null, error: parsed.error.issues[0].message });
  }

  try {
    const colis = await modifierColis(req.params.trackingId, parsed.data, req.user!.sub);
    return res.status(200).json({ success: true, data: presentColis(colis, req.user!.roleName), error: null });
  } catch (error) {
    return handleError(res, error);
  }
}

// Historique d'un colis : enregistrement, modifications (qui, quand, motif, avant → après), statuts
export async function historiqueColisHandler(req: Request, res: Response) {
  try {
    const historique = await listHistoriqueColis(req.params.trackingId);
    return res.status(200).json({ success: true, data: historique, error: null });
  } catch (error) {
    return handleError(res, error);
  }
}

// Facture proforma du client de ce colis : tous ses colis de la même voie pas encore facturés
async function proformaDuColis(req: Request) {
  if (!canReadPricing(req.user!.roleName)) throw new AppError('Accès refusé.', 403);
  const colis = await colisService.getColisByTrackingId(req.params.trackingId);
  if (!colis) throw new AppError('Colis introuvable.', 404);
  return cleProforma(colis);
}

export async function proformaPdfHandler(req: Request, res: Response) {
  try {
    const { buffer, filename } = await getDocument('pcolis', await proformaDuColis(req));
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    return res.status(200).send(buffer);
  } catch (error) {
    return handleError(res, error);
  }
}

export async function proformaLienHandler(req: Request, res: Response) {
  try {
    const data = await getClientLink('pcolis', await proformaDuColis(req));
    return res.status(200).json({ success: true, data, error: null });
  } catch (error) {
    return handleError(res, error);
  }
}

export async function listPaiementsForColisHandler(req: Request, res: Response) {
  const colis = await prisma.colis.findFirst({
    where: { id: req.params.colisId, deletedAt: null },
  });
  if (!colis) {
    return res.status(404).json({ success: false, data: null, error: 'Colis introuvable.' });
  }
  if (!colis.factureId) {
    return res.status(200).json({ success: true, data: [], error: null });
  }

  const paiements = await listPaiementsByFacture(colis.factureId);
  return res.status(200).json({ success: true, data: paiements, error: null });
}

// Simulateur de prix — accessible publiquement (landing page + Espace Client), aucune
// donnée client impliquée, juste un calcul indicatif basé sur les tarifs en vigueur.
export async function simulatePriceHandler(req: Request, res: Response) {
  const parsed = priceSimulationSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, data: null, error: parsed.error.issues[0].message });
  }

  try {
    const rule = await getActivePricingRule(parsed.data.categorieTarif);
    const total = parsed.data.poidsKg * Number(rule.pricePerKg);
    return res.status(200).json({
      success: true,
      data: {
        poidsKg: parsed.data.poidsKg,
        categorieTarif: parsed.data.categorieTarif,
        pricePerKg: rule.pricePerKg,
        currency: rule.currency,
        totalEstime: total,
      },
      error: null,
    });
  } catch (error) {
    return handleError(res, error);
  }
}
