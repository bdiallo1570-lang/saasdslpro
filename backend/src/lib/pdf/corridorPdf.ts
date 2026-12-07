import PDFDocument from 'pdfkit';
import { montantEnLettresCentimes } from '@/lib/montantEnLettres';
import type {
  DevisCorridorDto,
  FactureCorridorDto,
  PaiementPourRecu,
  Profil,
} from '@/modules/corridors/corridors.service';
import { resteApres } from '@/modules/corridors/corridors.service';
import { COLORS, COMPANY, drawFooters, drawHeader, drawPill, drawQr, formatDate, formatDevise } from './brand';

// Documents des corridors Europe, États-Unis et Canada (A4) : devis, facture proforma, facture et
// reçu. Même identité visuelle que la Guinée ; l'émetteur, les mentions légales, la taxe (nom et
// taux) et les coordonnées viennent du profil du corridor (saisi par l'Admin), jamais du code.

const MARGIN_X = 40;
const BOTTOM_LIMIT = 841.89 - 86;

type Doc = PDFKit.PDFDocument;
export type CorridorDocKind = 'devis' | 'proforma' | 'facture';

const METHODES: Record<string, string> = {
  ESPECES: 'Espèces',
  VIREMENT: 'Virement bancaire',
  CARTE: 'Carte bancaire',
  CHEQUE: 'Chèque',
  INTERAC: 'Virement Interac',
  ZELLE: 'Zelle',
  MOBILE_MONEY: 'Mobile money',
  AUTRE: 'Autre',
};

function nouveauDocument(titre: string, numero: string): { doc: Doc; fin: Promise<Buffer> } {
  const doc = new PDFDocument({
    size: 'A4',
    margin: 0,
    bufferPages: true,
    info: { Title: `${titre} ${numero}`, Author: COMPANY.name },
  });
  const chunks: Buffer[] = [];
  const fin = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
  return { doc, fin };
}

function label(doc: Doc, text: string, x: number, y: number) {
  doc
    .fillColor(COLORS.muted)
    .font('Helvetica-Bold')
    .fontSize(7.5)
    .text(text.toUpperCase(), x, y, { characterSpacing: 1 });
}

// Mentions de bas de page : identité légale de l'émetteur, puis contact et référence du document
function piedDePage(doc: Doc, profil: Profil, reference: string) {
  const identite = [
    profil.raisonSociale,
    profil.adresse,
    profil.numeroEntreprise ? `N° d'entreprise ${profil.numeroEntreprise}` : null,
    profil.numeroTva ? `N° de taxe ${profil.numeroTva}` : null,
  ].filter(Boolean);
  const contact = [
    profil.whatsapp ? `WhatsApp ${profil.whatsapp}` : null,
    profil.email,
    COMPANY.website,
    reference,
  ].filter(Boolean);
  drawFooters(doc, MARGIN_X, [
    identite.join('  ·  '),
    ...(profil.mentionsLegales ? [profil.mentionsLegales] : []),
    contact.join('  ·  '),
  ]);
}

// Bloc émetteur (gauche) + bloc client (droite)
function blocsParties(
  doc: Doc,
  y: number,
  profil: Profil,
  client: { nom: string; code: string; adresse: string | null; telephone: string | null },
  titreClient: string,
): number {
  const contentWidth = doc.page.width - MARGIN_X * 2;
  const w = (contentWidth - 14) / 2;
  const h = 100;

  doc.roundedRect(MARGIN_X, y, w, h, 8).lineWidth(0.8).stroke(COLORS.border);
  label(doc, 'Émetteur', MARGIN_X + 14, y + 12);
  doc
    .fillColor(COLORS.text)
    .font('Helvetica-Bold')
    .fontSize(11)
    .text(profil.raisonSociale, MARGIN_X + 14, y + 26, { width: w - 28, lineBreak: false, ellipsis: true });
  doc.fillColor(COLORS.muted).font('Helvetica').fontSize(8);
  const lignesEmetteur = [
    profil.adresse,
    profil.numeroEntreprise ? `N° d'entreprise : ${profil.numeroEntreprise}` : null,
    profil.numeroTva ? `N° ${profil.libelleTaxe} : ${profil.numeroTva}` : null,
    [profil.whatsapp, profil.email].filter(Boolean).join(' · ') || null,
  ].filter(Boolean) as string[];
  doc.text(lignesEmetteur.join('\n'), MARGIN_X + 14, y + 42, { width: w - 28, height: h - 48, ellipsis: true });

  const rx = MARGIN_X + w + 14;
  doc.roundedRect(rx, y, w, h, 8).fill(COLORS.soft);
  label(doc, titreClient, rx + 14, y + 12);
  doc
    .fillColor(COLORS.text)
    .font('Helvetica-Bold')
    .fontSize(11)
    .text(client.nom, rx + 14, y + 26, { width: w - 28, lineBreak: false, ellipsis: true });
  doc.fillColor(COLORS.muted).font('Helvetica').fontSize(8);
  const lignesClient = [
    `Code client : ${client.code}`,
    client.adresse,
    client.telephone ? `Tél. : ${client.telephone}` : null,
  ].filter(Boolean) as string[];
  doc.text(lignesClient.join('\n'), rx + 14, y + 42, { width: w - 28, height: h - 48, ellipsis: true });

  return y + h + 18;
}

// Devis, proforma ou facture : mêmes lignes et totaux, titre, numéro et mentions différents
export function generateCorridorDocumentPdf(
  kind: CorridorDocKind,
  d: DevisCorridorDto | FactureCorridorDto,
  profil: Profil,
  opts: { documentUrl?: string } = {},
): Promise<Buffer> {
  const isFacture = kind === 'facture';
  const devis = isFacture ? null : (d as DevisCorridorDto);
  const facture = isFacture ? (d as FactureCorridorDto) : null;
  const numero = kind === 'proforma' ? devis!.numeroProforma : d.numero;
  const titre = kind === 'devis' ? 'Devis' : kind === 'proforma' ? 'Facture proforma' : 'Facture';
  const fuseau = profil.fuseau;
  const devise = d.devise;
  const taxe = profil.libelleTaxe;
  const money = (v: number) => formatDevise(v, devise);

  const { doc, fin } = nouveauDocument(titre, numero);
  const pageWidth = doc.page.width;
  const contentWidth = pageWidth - MARGIN_X * 2;
  const dateEmission = formatDate(new Date(d.createdAt), false, fuseau);

  drawHeader(doc, {
    marginX: MARGIN_X,
    height: 96,
    kind: titre,
    number: numero,
    date: `${kind === 'devis' ? 'Émis' : 'Émise'} le ${dateEmission}`,
    tagline: `Fret aérien et maritime · ${profil.nom}`,
    flag: profil.code,
  });

  const newPage = (): number => {
    doc.addPage({ size: 'A4', margin: 0 });
    doc.rect(0, 0, pageWidth, 34).fill(COLORS.ink);
    doc.rect(0, 34, pageWidth, 2).fill(COLORS.ember);
    doc
      .fillColor(COLORS.white)
      .font('Helvetica-Bold')
      .fontSize(9)
      .text(`${COMPANY.name}  ·  ${titre} ${numero} (suite)`, MARGIN_X, 13, { lineBreak: false });
    return 56;
  };

  let y = blocsParties(doc, 96 + 22, profil, d.client, isFacture ? 'Facturé à' : 'Établi pour');

  // Bandeau d'informations : dates, devise, statut
  const infos: [string, string][] = [
    ["Date d'émission", dateEmission],
    ...(devis
      ? ([["Valable jusqu'au", formatDate(new Date(devis.validUntil), false, fuseau)]] as [string, string][])
      : []),
    ...(facture?.dateEcheance
      ? ([["Date d'échéance", formatDate(new Date(facture.dateEcheance), false, fuseau)]] as [string, string][])
      : []),
    ...(facture?.devis ? ([['Devis de référence', facture.devis.numero]] as [string, string][]) : []),
    ['Devise', devise],
  ];
  const colW = contentWidth / infos.length;
  infos.forEach(([k, v], i) => {
    doc
      .fillColor(COLORS.muted)
      .font('Helvetica')
      .fontSize(7.5)
      .text(k, MARGIN_X + i * colW, y, { width: colW - 8 });
    doc
      .fillColor(COLORS.text)
      .font('Helvetica-Bold')
      .fontSize(9)
      .text(v, MARGIN_X + i * colW, y + 11, { width: colW - 8 });
  });
  if (devis?.expire) drawPill(doc, MARGIN_X + contentWidth, y - 2, 'EXPIRÉ', COLORS.red, COLORS.redSoft, true);
  if (facture?.status === 'ANNULEE')
    drawPill(doc, MARGIN_X + contentWidth, y - 2, 'ANNULÉE', COLORS.red, COLORS.redSoft, true);
  if (facture?.status === 'PAYEE')
    drawPill(doc, MARGIN_X + contentWidth, y - 2, 'PAYÉE', COLORS.green, COLORS.greenSoft, true);
  y += 38;

  // ─── Lignes ─────────────────────────────────────────────────────────────
  const cols = [
    { title: 'Désignation', width: 0, align: 'left' as const },
    { title: 'Quantité', width: 74, align: 'right' as const },
    { title: 'Prix unitaire HT', width: 96, align: 'right' as const },
    { title: 'Montant HT', width: 100, align: 'right' as const },
  ];
  cols[0].width = contentWidth - cols.reduce((s, c) => s + c.width, 0) - 20;

  const drawHead = (top: number) => {
    doc.roundedRect(MARGIN_X, top, contentWidth, 24, 4).fill(COLORS.ink);
    let x = MARGIN_X + 10;
    doc.fillColor(COLORS.white).font('Helvetica-Bold').fontSize(7.5);
    cols.forEach((c) => {
      doc.text(c.title.toUpperCase(), x, top + 8.5, {
        width: c.width - (c.align === 'right' ? 0 : 6),
        align: c.align,
        characterSpacing: 0.5,
        lineBreak: false,
      });
      x += c.width;
    });
    return top + 24;
  };

  y = drawHead(y);
  d.lignes.forEach((l, idx) => {
    doc.font('Helvetica').fontSize(8.5);
    const libH = doc.heightOfString(l.libelle, { width: cols[0].width - 8 });
    const rowH = Math.max(26, libH + 14);
    if (y + rowH > BOTTOM_LIMIT) y = drawHead(newPage());
    if (idx % 2 === 1) doc.rect(MARGIN_X, y, contentWidth, rowH).fill(COLORS.soft);
    let x = MARGIN_X + 10;
    doc
      .fillColor(COLORS.text)
      .font('Helvetica')
      .fontSize(8.5)
      .text(l.libelle, x, y + 8.5, { width: cols[0].width - 8 });
    x += cols[0].width;
    const qte = `${l.quantite.toLocaleString('fr-FR', { maximumFractionDigits: 3 }).replace(/[  ]/g, ' ')} ${l.unite}`;
    doc.text(qte, x, y + 8.5, { width: cols[1].width, align: 'right' });
    x += cols[1].width;
    doc.fillColor(COLORS.muted).text(money(l.prixUnitaire), x, y + 8.5, { width: cols[2].width, align: 'right' });
    x += cols[2].width;
    doc
      .fillColor(COLORS.text)
      .font('Helvetica-Bold')
      .text(money(l.montant), x, y + 8.5, { width: cols[3].width, align: 'right' });
    doc.rect(MARGIN_X, y + rowH, contentWidth, 0.5).fill(COLORS.border);
    y += rowH;
  });

  // ─── Totaux (+ QR code) ─────────────────────────────────────────────────
  const lignesTotaux: [string, string, string?][] = [['Sous-total HT', money(d.sousTotal)]];
  if (d.remise > 0) lignesTotaux.push(['Remise', `- ${money(d.remise)}`, COLORS.green]);
  if (d.remise > 0) lignesTotaux.push(['Total HT', money(d.totalHt)]);
  lignesTotaux.push(
    d.tauxTva > 0
      ? [`${taxe} ${d.tauxTva.toLocaleString('fr-FR')} %`, money(d.montantTva)]
      : [taxe, profil.mentionSansTva || money(0)],
  );
  const lignesApres: [string, string, string?][] =
    facture && facture.status !== 'ANNULEE' && facture.paye > 0
      ? [
          ['Déjà réglé', money(facture.paye), COLORS.green],
          ['Reste à payer', money(facture.reste), facture.reste > 0 ? COLORS.red : COLORS.green],
        ]
      : [];

  const sumW = 250;
  const sumH = 22 + lignesTotaux.length * 17 + 46 + lignesApres.length * 17;
  if (y + sumH + 60 > BOTTOM_LIMIT) y = newPage();
  y += 18;
  const sumX = MARGIN_X + contentWidth - sumW;
  doc.roundedRect(sumX, y, sumW, sumH, 8).fill(COLORS.soft);
  let ly = y + 14;
  const ligne = ([k, v, color]: [string, string, string?]) => {
    doc
      .fillColor(COLORS.muted)
      .font('Helvetica')
      .fontSize(9)
      .text(k, sumX + 16, ly);
    doc
      .fillColor(color ?? COLORS.text)
      .font('Helvetica-Bold')
      .text(v, sumX + 16, ly, { width: sumW - 32, align: 'right' });
    ly += 17;
  };
  lignesTotaux.forEach(ligne);
  doc.rect(sumX + 16, ly + 2, sumW - 32, 0.6).fill(COLORS.border);
  doc
    .fillColor(COLORS.muted)
    .font('Helvetica-Bold')
    .fontSize(8)
    .text(d.tauxTva > 0 ? 'TOTAL TTC' : 'TOTAL', sumX + 16, ly + 12, { characterSpacing: 0.8 });
  doc
    .fillColor(COLORS.ink)
    .font('Helvetica-Bold')
    .fontSize(17)
    .text(money(d.totalTtc), sumX + 16, ly + 24, { width: sumW - 32, align: 'right' });
  ly += 50;
  lignesApres.forEach(ligne);

  if (opts.documentUrl) {
    drawQr(doc, opts.documentUrl, MARGIN_X + 4, y + 4, 80);
    doc
      .fillColor(COLORS.text)
      .font('Helvetica-Bold')
      .fontSize(9)
      .text('Votre document en ligne', MARGIN_X + 100, y + 14);
    doc
      .fillColor(COLORS.muted)
      .font('Helvetica')
      .fontSize(8)
      .text('Scannez ce code pour retrouver ce document à tout moment.', MARGIN_X + 100, y + 28, {
        width: sumX - (MARGIN_X + 100) - 18,
      });
  }
  y += sumH + 14;

  const arrete =
    kind === 'facture'
      ? 'la présente facture'
      : kind === 'proforma'
        ? 'la présente facture proforma'
        : 'le présent devis';
  const lettres = `Arrêté ${arrete} à la somme de : ${montantEnLettresCentimes(d.totalTtc, devise)}${d.tauxTva > 0 ? ' TTC' : ''}.`;
  doc.font('Helvetica-Oblique').fontSize(8).fillColor(COLORS.muted).text(lettres, MARGIN_X, y, { width: contentWidth });
  y += doc.heightOfString(lettres, { width: contentWidth }) + 14;

  // ─── Note et conditions ─────────────────────────────────────────────────
  const conditions: string[] = [
    ...(d.note ? [d.note] : []),
    ...(devis
      ? [
          `${kind === 'proforma' ? 'Facture proforma valable' : 'Devis valable'} jusqu'au ${formatDate(new Date(devis.validUntil), false, fuseau)}.`,
          'Montants calculés sur le poids et le volume déclarés : la facture définitive est établie sur le poids réel constaté à la réception à Guangzhou.',
        ]
      : []),
    ...(kind === 'proforma' ? ['Document sans valeur comptable : ne vaut pas facture définitive.'] : []),
    // Facture modifiée après émission : mention de la dernière modification (date et motif)
    ...(facture && facture.modifications.length > 0
      ? [
          `Facture modifiée le ${formatDate(new Date(facture.modifications[facture.modifications.length - 1].createdAt), false, fuseau)} (motif : ${facture.modifications[facture.modifications.length - 1].motif}).`,
        ]
      : []),
    ...(facture && facture.status === 'ANNULEE'
      ? [`Facture annulée${facture.motifAnnulation ? ` : ${facture.motifAnnulation}` : ''}.`]
      : []),
    ...(isFacture && profil.conditionsPaiement ? [profil.conditionsPaiement] : []),
    ...(profil.coordonneesBancaires ? [`Coordonnées bancaires : ${profil.coordonneesBancaires}`] : []),
  ];
  if (conditions.length > 0) {
    doc.font('Helvetica').fontSize(8);
    const condH = conditions.reduce((h, t) => h + doc.heightOfString(t, { width: contentWidth - 28 }) + 3, 0) + 30;
    if (y + condH > BOTTOM_LIMIT) y = newPage();
    doc.roundedRect(MARGIN_X, y, contentWidth, condH, 8).lineWidth(0.8).stroke(COLORS.border);
    label(doc, d.note ? 'Note et conditions' : 'Conditions', MARGIN_X + 14, y + 12);
    let cy = y + 26;
    conditions.forEach((t) => {
      doc
        .fillColor(COLORS.muted)
        .font('Helvetica')
        .fontSize(8)
        .text(t, MARGIN_X + 14, cy, { width: contentWidth - 28 });
      cy += doc.heightOfString(t, { width: contentWidth - 28 }) + 3;
    });
  }

  piedDePage(doc, profil, `${titre} ${numero} du ${dateEmission}`);
  doc.end();
  return fin;
}

// Reçu de paiement (A4) : montant reçu, facture concernée, reste à payer après ce paiement. Pour un
// acompte versé avant la facture (dès la réception du colis) : colis concerné, déduit de la facture
// émise à l'arrivée du lot.
export function generateCorridorRecuPdf(
  { paiement, agent }: PaiementPourRecu,
  profil: Profil,
  opts: { documentUrl?: string } = {},
): Promise<Buffer> {
  const { facture, colis } = paiement;
  const devise = paiement.devise;
  const money = (v: number) => formatDevise(v, devise);
  const fuseau = profil.fuseau;
  const montant = Number(paiement.montant);
  const totalFacture = facture ? Number(facture.totalTtc) : 0;
  const reste = resteApres(paiement) ?? 0;
  const dejaRegle = Math.max(0, totalFacture - reste - montant);
  const datePaiement = formatDate(paiement.datePaiement, false, fuseau);

  const { doc, fin } = nouveauDocument('Reçu de paiement', paiement.numero);
  const contentWidth = doc.page.width - MARGIN_X * 2;
  drawHeader(doc, {
    marginX: MARGIN_X,
    height: 96,
    kind: 'Reçu de paiement',
    number: paiement.numero,
    date: `Payé le ${datePaiement}`,
    tagline: `Fret aérien et maritime · ${profil.nom}`,
    flag: profil.code,
  });

  const client = (facture?.client ?? colis?.client)!;
  let y = blocsParties(
    doc,
    96 + 22,
    profil,
    {
      nom: client.fullName,
      code: client.clientCode,
      adresse: client.address,
      telephone: client.phoneWhatsapp || client.phoneGn || client.phoneCn,
    },
    'Reçu de',
  );

  // Montant reçu, mis en avant
  doc.roundedRect(MARGIN_X, y, contentWidth, 86, 10).fill(COLORS.ink);
  doc
    .fillColor(COLORS.faint)
    .font('Helvetica-Bold')
    .fontSize(8)
    .text('MONTANT REÇU', MARGIN_X + 20, y + 18, { characterSpacing: 1.2 });
  doc
    .fillColor(COLORS.white)
    .font('Helvetica-Bold')
    .fontSize(26)
    .text(money(montant), MARGIN_X + 20, y + 34);
  drawPill(
    doc,
    MARGIN_X + contentWidth - 20,
    y + 18,
    !facture ? 'ACOMPTE' : reste > 0 ? 'PAIEMENT PARTIEL' : 'FACTURE SOLDÉE',
    !facture || reste > 0 ? COLORS.emberDark : COLORS.green,
    !facture || reste > 0 ? COLORS.amberSoft : COLORS.greenSoft,
    true,
  );
  y += 86 + 22;

  const details: [string, string][] = [
    facture ? ['Facture', facture.numero] : ['Colis', colis?.trackingId ?? '—'],
    ['Moyen de paiement', METHODES[paiement.methode] ?? paiement.methode],
    ...(paiement.reference ? ([['Référence', paiement.reference]] as [string, string][]) : []),
    ['Date du paiement', datePaiement],
    ...(agent ? ([['Reçu par', agent.fullName]] as [string, string][]) : []),
  ];
  const situation: [string, string, string?][] = facture
    ? [
        ['Total de la facture', money(totalFacture)],
        ['Déjà réglé avant ce paiement', money(dejaRegle)],
        ['Ce paiement', money(montant), COLORS.green],
        ['Reste à payer', money(reste), reste > 0 ? COLORS.red : COLORS.green],
      ]
    : [
        ['Acompte versé', money(montant), COLORS.green],
        ['Facture', 'à l’arrivée du lot'],
        ['Déduit de la facture', 'oui'],
      ];
  const w = (contentWidth - 14) / 2;
  const h = 30 + Math.max(details.length, situation.length) * 18;
  doc.roundedRect(MARGIN_X, y, w, h, 8).lineWidth(0.8).stroke(COLORS.border);
  label(doc, 'Détail', MARGIN_X + 14, y + 12);
  details.forEach(([k, v], i) => {
    doc
      .fillColor(COLORS.muted)
      .font('Helvetica')
      .fontSize(8.5)
      .text(k, MARGIN_X + 14, y + 30 + i * 18);
    doc
      .fillColor(COLORS.text)
      .font('Helvetica-Bold')
      .text(v, MARGIN_X + 14, y + 30 + i * 18, { width: w - 28, align: 'right' });
  });
  const rx = MARGIN_X + w + 14;
  doc.roundedRect(rx, y, w, h, 8).fill(COLORS.soft);
  label(doc, facture ? 'Situation de la facture' : 'Acompte sur le colis', rx + 14, y + 12);
  situation.forEach(([k, v, c], i) => {
    doc
      .fillColor(COLORS.muted)
      .font('Helvetica')
      .fontSize(8.5)
      .text(k, rx + 14, y + 30 + i * 18);
    doc
      .fillColor(c ?? COLORS.text)
      .font('Helvetica-Bold')
      .text(v, rx + 14, y + 30 + i * 18, { width: w - 28, align: 'right' });
  });
  y += h + 18;

  const lettres = `Arrêté le présent reçu à la somme de : ${montantEnLettresCentimes(montant, devise)}.`;
  doc.font('Helvetica-Oblique').fontSize(8).fillColor(COLORS.muted).text(lettres, MARGIN_X, y, { width: contentWidth });
  y += doc.heightOfString(lettres, { width: contentWidth }) + 18;

  if (paiement.commentaire) {
    const t = `Commentaire : ${paiement.commentaire}`;
    doc.fillColor(COLORS.muted).font('Helvetica').fontSize(8).text(t, MARGIN_X, y, { width: contentWidth });
    y += doc.heightOfString(t, { width: contentWidth }) + 14;
  }

  if (opts.documentUrl) {
    drawQr(doc, opts.documentUrl, MARGIN_X + 4, y + 4, 76);
    doc
      .fillColor(COLORS.text)
      .font('Helvetica-Bold')
      .fontSize(9)
      .text('Votre reçu en ligne', MARGIN_X + 96, y + 14);
    doc
      .fillColor(COLORS.muted)
      .font('Helvetica')
      .fontSize(8)
      .text('Scannez ce code pour retrouver ce reçu à tout moment.', MARGIN_X + 96, y + 28, { width: 260 });
  }

  piedDePage(doc, profil, `Reçu ${paiement.numero} du ${datePaiement}`);
  doc.end();
  return fin;
}
