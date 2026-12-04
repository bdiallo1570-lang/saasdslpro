import { Request, Response } from 'express';
import * as rentabiliteService from './rentabilite.service';
import { generateLotBalanceReportPdf } from '@/lib/pdf/lotBalanceReport';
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
    const rentabilite = await rentabiliteService.getRentabiliteLot(req.params.lotId);
    // Rapport rédigé en GNF : lots de la Guinée seulement
    if (rentabilite.devise !== 'GNF') {
      return res
        .status(400)
        .json({ success: false, data: null, error: 'Le rapport PDF n’est disponible que pour les lots de la Guinée.' });
    }
    const pdfBuffer = await generateLotBalanceReportPdf(rentabilite);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="bilan-${rentabilite.lotNumber}.pdf"`);
    return res.send(pdfBuffer);
  } catch (error) {
    return handleError(res, error);
  }
}
