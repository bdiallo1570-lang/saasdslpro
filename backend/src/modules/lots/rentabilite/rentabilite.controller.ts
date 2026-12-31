import { Request, Response } from 'express';
import * as rentabiliteService from './rentabilite.service';
import type { CorridorCode } from '@prisma/client';
import { generateRapportLotPdf } from '@/lib/pdf/lotBalanceReport';
import { getRapportLot } from '../rapport/rapportLot.service';
import { getProfil } from '@/modules/corridors/corridors.service';
import { handleError } from '@/lib/errors';

export async function getRentabiliteHandler(req: Request, res: Response) {
  try {
    const rentabilite = await rentabiliteService.getRentabiliteLot(req.params.lotId);
    return res.status(200).json({ success: true, data: rentabilite, error: null });
  } catch (error) {
    return handleError(res, error);
  }
}

export async function downloadBilanPdfHandler(req: Request, res: Response) {
  try {
    // Rapport complet du lot (ou du conteneur), dans sa devise : fiche, chiffres clés, clients,
    // colis et dépenses (voir lib/pdf/lotBalanceReport.ts)
    const rapport = await getRapportLot(req.params.lotId);
    const profil = await getProfil(rapport.lot.corridor as CorridorCode);
    const pdfBuffer = await generateRapportLotPdf(rapport, { nom: profil.nom, fuseau: profil.fuseau });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="rapport-${rapport.lot.numero}.pdf"`);
    return res.send(pdfBuffer);
  } catch (error) {
    return handleError(res, error);
  }
}
