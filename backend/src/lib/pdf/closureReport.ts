import { locale, tr } from '@/lib/langue';
import PDFDocument from 'pdfkit';
import { CashRegisterClosure, CashTransaction } from '@prisma/client';

type ClosureWithTransactions = CashRegisterClosure & { transactions: CashTransaction[] };

// Génère le Rapport de Clôture de caisse (PDF, français) — module Caisse Madina.
export function generateClosureReportPdf(closure: ClosureWithTransactions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(18).text('DSL AIR CARGO', { align: 'center' });
    doc.fontSize(12).text(tr('Rapport de Clôture de Caisse'), { align: 'center' });
    doc.moveDown();

    doc
      .fontSize(10)
      .text(tr('Date : {0}', closure.date.toLocaleDateString(locale())))
      .text(tr('Devise : {0}', closure.currency))
      .text(tr('Statut : {0}', closure.status === 'CLOTUREE' ? tr('Clôturée') : tr('Ouverte')));
    doc.moveDown();

    const entrees = closure.transactions.filter((t) => t.type === 'ENTREE');
    const depenses = closure.transactions.filter((t) => t.type === 'DEPENSE');
    const totalEntrees = entrees.reduce((s, t) => s + Number(t.montant), 0);
    const totalDepenses = depenses.reduce((s, t) => s + Number(t.montant), 0);

    doc.fontSize(12).text(tr('Résumé'), { underline: true });
    doc.fontSize(10);
    doc.text(
      tr("Fond d'ouverture : {0} {1}", Number(closure.fondOuverture).toLocaleString(locale()), closure.currency),
    );
    doc.text(tr('Total entrées : {0} {1}', totalEntrees.toLocaleString(locale()), closure.currency));
    doc.text(tr('Total dépenses : {0} {1}', totalDepenses.toLocaleString(locale()), closure.currency));
    doc.text(
      tr('Solde théorique : {0} {1}', Number(closure.soldeTheorique ?? 0).toLocaleString(locale()), closure.currency),
    );
    if (closure.comptagePhysique !== null) {
      doc.text(
        tr('Comptage physique : {0} {1}', Number(closure.comptagePhysique).toLocaleString(locale()), closure.currency),
      );
      const ecart = Number(closure.ecart ?? 0);
      doc.fillColor(ecart === 0 ? 'black' : ecart > 0 ? 'green' : 'red');
      doc.text(tr('Écart : {0}{1} {2}', ecart >= 0 ? '+' : '', ecart.toLocaleString(locale()), closure.currency));
      doc.fillColor('black');
    }
    doc.moveDown();

    doc.fontSize(12).text(tr('Détail des transactions'), { underline: true });
    doc.moveDown(0.5);
    doc.fontSize(9);
    for (const t of closure.transactions) {
      const sign = t.type === 'ENTREE' ? '+' : '-';
      doc.text(
        `${t.createdAt.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })}  ` +
          `${sign} ${Number(t.montant).toLocaleString(locale())} ${t.currency}  —  ${t.label}` +
          (t.category ? ` (${t.category})` : '') +
          (t.method ? ` [${t.method}]` : ''),
      );
    }

    doc.moveDown(2);
    doc.fontSize(8).fillColor('gray').text(tr('DSL Air Cargo — Conakry, Guinée'), { align: 'center' });

    doc.end();
  });
}
