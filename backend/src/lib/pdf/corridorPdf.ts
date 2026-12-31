import { locale, tr, traduire } from '@/lib/langue';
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

// Proforma des colis reçus d'un client, avant leur facture (corridors/proformaColis.ts) : sans date de
// validité, avec les acomptes déjà versés
export type ProformaColis = Pick<
  DevisCorridorDto,
  'numeroProforma' | 'createdAt' | 'devise' | 'sousTotal' | 'remise' | 'totalHt' | 'tauxTva' | 'montantTva' | 'totalTtc'
> & {
  client: Pick<DevisCorridorDto['client'], 'nom' | 'code' | 'telephone' | 'adresse' | 'langue'>;
  lignes: Pick<DevisCorridorDto['lignes'][number], 'libelle' | 'quantite' | 'unite' | 'prixUnitaire' | 'montant'>[];
  paye: number;
  reste: number;
  // Faux pour l'aérien de la Guinée, réglé sur la facture du colis
  acomptePossible: boolean;
};

// Le franc guinéen n'a pas de centimes
export const montantDocument = (v: number, devise: string) =>
  devise === 'GNF'
    ? `${Math.round(v)
        .toLocaleString(locale())
        .replace(/[\u202F\u00A0]/g, ' ')} GNF`
    : formatDevise(v, devise);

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
    profil.numeroEntreprise ? tr("N° d'entreprise {0}", profil.numeroEntreprise) : null,
    profil.numeroTva ? tr('N° de taxe {0}', profil.numeroTva) : null,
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
  label(doc, tr('Émetteur'), MARGIN_X + 14, y + 12);
  doc
    .fillColor(COLORS.text)
    .font('Helvetica-Bold')
    .fontSize(11)
    .text(profil.raisonSociale, MARGIN_X + 14, y + 26, { width: w - 28, lineBreak: false, ellipsis: true });
  doc.fillColor(COLORS.muted).font('Helvetica').fontSize(8);
  const lignesEmetteur = [
    profil.adresse,
    profil.numeroEntreprise ? tr("N° d'entreprise : {0}", profil.numeroEntreprise) : null,
    profil.numeroTva ? tr('N° {0} : {1}', tr(profil.libelleTaxe), profil.numeroTva) : null,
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
    tr('Code client : {0}', client.code),
    client.adresse,
    client.telephone ? tr('Tél. : {0}', client.telephone) : null,
  ].filter(Boolean) as string[];
  doc.text(lignesClient.join('\n'), rx + 14, y + 42, { width: w - 28, height: h - 48, ellipsis: true });

  return y + h + 18;
}

// Devis, proforma ou facture : mêmes lignes et totaux, titre, numéro et mentions différents
export function generateCorridorDocumentPdf(
  kind: CorridorDocKind,
  d: DevisCorridorDto | FactureCorridorDto | ProformaColis,
  profil: Profil,
  opts: { documentUrl?: string } = {},
): Promise<Buffer> {
  const isFacture = kind === 'facture';
  const colisRecus = 'acomptePossible' in d ? d : null;
  const devis = isFacture || colisRecus ? null : (d as DevisCorridorDto);
  const facture = isFacture ? (d as FactureCorridorDto) : null;
  const note = 'note' in d ? d.note : null;
  const numero = colisRecus
    ? colisRecus.numeroProforma
    : kind === 'proforma'
      ? devis!.numeroProforma
      : (d as DevisCorridorDto | FactureCorridorDto).numero;
  const titre = kind === 'devis' ? tr('Devis') : kind === 'proforma' ? tr('Facture proforma') : tr('Facture');
  const fuseau = profil.fuseau;
  const devise = d.devise;
  const taxe = tr(profil.libelleTaxe);
  const money = (v: number) => montantDocument(v, devise);

  const { doc, fin } = nouveauDocument(titre, numero);
  const pageWidth = doc.page.width;
  const contentWidth = pageWidth - MARGIN_X * 2;
  const dateEmission = formatDate(new Date(d.createdAt), false, fuseau);

  drawHeader(doc, {
    marginX: MARGIN_X,
    height: 96,
    kind: titre,
    number: numero,
    date: tr('{0} le {1}', kind === 'devis' ? tr('Émis') : tr('Émise'), dateEmission),
    tagline: tr('Fret aérien et maritime · {0}', tr(profil.nom)),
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

  let y = blocsParties(doc, 96 + 22, profil, d.client, isFacture ? tr('Facturé à') : tr('Établi pour'));

  // Bandeau d'informations : dates, devise, statut
  const infos: [string, string][] = [
    [tr("Date d'émission"), dateEmission],
    ...(devis
      ? ([[tr("Valable jusqu'au"), formatDate(new Date(devis.validUntil), false, fuseau)]] as [string, string][])
      : []),
    ...(facture?.dateEcheance
      ? ([[tr("Date d'échéance"), formatDate(new Date(facture.dateEcheance), false, fuseau)]] as [string, string][])
      : []),
    ...(facture?.devis ? ([[tr('Devis de référence'), facture.devis.numero]] as [string, string][]) : []),
    [tr('Devise'), devise],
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
  if (devis?.expire) drawPill(doc, MARGIN_X + contentWidth, y - 2, tr('EXPIRÉ'), COLORS.red, COLORS.redSoft, true);
  if (facture?.status === 'ANNULEE')
    drawPill(doc, MARGIN_X + contentWidth, y - 2, tr('ANNULÉE'), COLORS.red, COLORS.redSoft, true);
  if (facture?.status === 'PAYEE')
    drawPill(doc, MARGIN_X + contentWidth, y - 2, tr('PAYÉE'), COLORS.green, COLORS.greenSoft, true);
  y += 38;

  // ─── Lignes ─────────────────────────────────────────────────────────────
  const cols = [
    { title: tr('Désignation'), width: 0, align: 'left' as const },
    { title: tr('Quantité'), width: 74, align: 'right' as const },
    { title: tr('Prix unitaire HT'), width: 96, align: 'right' as const },
    { title: tr('Montant HT'), width: 100, align: 'right' as const },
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
    // La police des PDF n'a pas de flèche : elle s'imprimerait « !’ »
    const libelle = traduire(l.libelle).replace(/→/g, '-');
    const libH = doc.heightOfString(libelle, { width: cols[0].width - 8 });
    const rowH = Math.max(26, libH + 14);
    if (y + rowH > BOTTOM_LIMIT) y = drawHead(newPage());
    if (idx % 2 === 1) doc.rect(MARGIN_X, y, contentWidth, rowH).fill(COLORS.soft);
    let x = MARGIN_X + 10;
    doc
      .fillColor(COLORS.text)
      .font('Helvetica')
      .fontSize(8.5)
      .text(libelle, x, y + 8.5, { width: cols[0].width - 8 });
    x += cols[0].width;
    const qte = `${l.quantite.toLocaleString(locale(), { maximumFractionDigits: 3 }).replace(/[  ]/g, ' ')} ${tr(l.unite)}`;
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
  const lignesTotaux: [string, string, string?][] = [[tr('Sous-total HT'), money(d.sousTotal)]];
  if (d.remise > 0) lignesTotaux.push([tr('Remise'), `- ${money(d.remise)}`, COLORS.green]);
  if (d.remise > 0) lignesTotaux.push([tr('Total HT'), money(d.totalHt)]);
  lignesTotaux.push(
    d.tauxTva > 0
      ? [`${taxe} ${d.tauxTva.toLocaleString(locale())} %`, money(d.montantTva)]
      : [taxe, profil.mentionSansTva || money(0)],
  );
  const regle = facture && facture.status !== 'ANNULEE' ? facture : colisRecus;
  const lignesApres: [string, string, string?][] =
    regle && regle.paye > 0
      ? [
          [colisRecus ? tr('Acomptes versés') : tr('Déjà réglé'), money(regle.paye), COLORS.green],
          [tr('Reste à payer'), money(regle.reste), regle.reste > 0 ? COLORS.red : COLORS.green],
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
    .text(d.tauxTva > 0 ? tr('TOTAL TTC') : 'TOTAL', sumX + 16, ly + 12, { characterSpacing: 0.8 });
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
      .text(tr('Votre document en ligne'), MARGIN_X + 100, y + 14);
    doc
      .fillColor(COLORS.muted)
      .font('Helvetica')
      .fontSize(8)
      .text(tr('Scannez ce code pour retrouver ce document à tout moment.'), MARGIN_X + 100, y + 28, {
        width: sumX - (MARGIN_X + 100) - 18,
      });
  }
  y += sumH + 14;

  const arrete =
    kind === 'facture'
      ? tr('la présente facture')
      : kind === 'proforma'
        ? tr('la présente facture proforma')
        : tr('le présent devis');
  const lettres = tr(
    'Arrêté {0} à la somme de : {1}{2}.',
    arrete,
    montantEnLettresCentimes(d.totalTtc, devise),
    d.tauxTva > 0 ? ' ' + tr('TTC') : '',
  );
  doc.font('Helvetica-Oblique').fontSize(8).fillColor(COLORS.muted).text(lettres, MARGIN_X, y, { width: contentWidth });
  y += doc.heightOfString(lettres, { width: contentWidth }) + 14;

  // ─── Note et conditions ─────────────────────────────────────────────────
  const conditions: string[] = [
    ...(note ? [note] : []),
    ...(colisRecus
      ? [
          tr(
            'Cette proforma annonce le montant à prévoir pour vos colis reçus et pas encore facturés. Elle se met à jour à chaque nouveau colis : le code ci-dessus ouvre toujours la dernière version.',
          ),
          colisRecus.acomptePossible
            ? tr(
                'Vous pouvez payer dès maintenant, en une ou plusieurs fois. La facture définitive est établie dès qu’un colis est entièrement réglé, ou à son arrivée.',
              )
            : tr('La facture définitive de chaque colis est établie à son arrivée, ou à son premier paiement.'),
        ]
      : []),
    ...(devis
      ? [
          tr(
            "{0} jusqu'au {1}.",
            kind === 'proforma' ? tr('Facture proforma valable') : tr('Devis valable'),
            formatDate(new Date(devis.validUntil), false, fuseau),
          ),
          tr(
            'Montants calculés sur le poids et le volume déclarés : la facture définitive est établie sur le poids réel constaté à la réception à Guangzhou.',
          ),
        ]
      : []),
    ...(kind === 'proforma' ? [tr('Document sans valeur comptable : ne vaut pas facture définitive.')] : []),
    // Facture modifiée après émission : mention de la dernière modification (date et motif)
    ...(facture && facture.modifications.length > 0
      ? [
          tr(
            'Facture modifiée le {0} (motif : {1}).',
            formatDate(new Date(facture.modifications[facture.modifications.length - 1].createdAt), false, fuseau),
            facture.modifications[facture.modifications.length - 1].motif,
          ),
        ]
      : []),
    ...(facture && facture.status === 'ANNULEE'
      ? [tr('Facture annulée{0}.', facture.motifAnnulation ? ` : ${facture.motifAnnulation}` : '')]
      : []),
    ...(isFacture && profil.conditionsPaiement ? [profil.conditionsPaiement] : []),
    ...(profil.coordonneesBancaires ? [tr('Coordonnées bancaires : {0}', profil.coordonneesBancaires)] : []),
  ];
  if (conditions.length > 0) {
    doc.font('Helvetica').fontSize(8);
    const condH = conditions.reduce((h, t) => h + doc.heightOfString(t, { width: contentWidth - 28 }) + 3, 0) + 30;
    if (y + condH > BOTTOM_LIMIT) y = newPage();
    doc.roundedRect(MARGIN_X, y, contentWidth, condH, 8).lineWidth(0.8).stroke(COLORS.border);
    label(doc, note ? tr('Note et conditions') : tr('Conditions'), MARGIN_X + 14, y + 12);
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

  piedDePage(doc, profil, tr('{0} {1} du {2}', titre, numero, dateEmission));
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

  const { doc, fin } = nouveauDocument(tr('Reçu de paiement'), paiement.numero);
  const contentWidth = doc.page.width - MARGIN_X * 2;
  drawHeader(doc, {
    marginX: MARGIN_X,
    height: 96,
    kind: tr('Reçu de paiement'),
    number: paiement.numero,
    date: tr('Payé le {0}', datePaiement),
    tagline: tr('Fret aérien et maritime · {0}', tr(profil.nom)),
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
    tr('Reçu de'),
  );

  // Montant reçu, mis en avant
  doc.roundedRect(MARGIN_X, y, contentWidth, 86, 10).fill(COLORS.ink);
  doc
    .fillColor(COLORS.faint)
    .font('Helvetica-Bold')
    .fontSize(8)
    .text(tr('MONTANT REÇU'), MARGIN_X + 20, y + 18, { characterSpacing: 1.2 });
  doc
    .fillColor(COLORS.white)
    .font('Helvetica-Bold')
    .fontSize(26)
    .text(money(montant), MARGIN_X + 20, y + 34);
  drawPill(
    doc,
    MARGIN_X + contentWidth - 20,
    y + 18,
    !facture ? tr('ACOMPTE') : reste > 0 ? tr('PAIEMENT PARTIEL') : tr('FACTURE SOLDÉE'),
    !facture || reste > 0 ? COLORS.emberDark : COLORS.green,
    !facture || reste > 0 ? COLORS.amberSoft : COLORS.greenSoft,
    true,
  );
  y += 86 + 22;

  const details: [string, string][] = [
    facture ? [tr('Facture'), facture.numero] : [tr('Colis'), colis?.trackingId ?? '—'],
    [tr('Moyen de paiement'), tr(METHODES[paiement.methode] ?? paiement.methode)],
    ...(paiement.reference ? ([[tr('Référence'), paiement.reference]] as [string, string][]) : []),
    [tr('Date du paiement'), datePaiement],
    ...(agent ? ([[tr('Reçu par'), agent.fullName]] as [string, string][]) : []),
  ];
  const situation: [string, string, string?][] = facture
    ? [
        [tr('Total de la facture'), money(totalFacture)],
        [tr('Déjà réglé avant ce paiement'), money(dejaRegle)],
        [tr('Ce paiement'), money(montant), COLORS.green],
        [tr('Reste à payer'), money(reste), reste > 0 ? COLORS.red : COLORS.green],
      ]
    : [
        [tr('Acompte versé'), money(montant), COLORS.green],
        [tr('Facture'), tr('à l’arrivée du lot')],
        [tr('Déduit de la facture'), tr('oui')],
      ];
  const w = (contentWidth - 14) / 2;
  const h = 30 + Math.max(details.length, situation.length) * 18;
  doc.roundedRect(MARGIN_X, y, w, h, 8).lineWidth(0.8).stroke(COLORS.border);
  label(doc, tr('Détail'), MARGIN_X + 14, y + 12);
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
  label(doc, facture ? tr('Situation de la facture') : tr('Acompte sur le colis'), rx + 14, y + 12);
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

  const lettres = tr('Arrêté le présent reçu à la somme de : {0}.', montantEnLettresCentimes(montant, devise));
  doc.font('Helvetica-Oblique').fontSize(8).fillColor(COLORS.muted).text(lettres, MARGIN_X, y, { width: contentWidth });
  y += doc.heightOfString(lettres, { width: contentWidth }) + 18;

  if (paiement.commentaire) {
    const t = tr('Commentaire : {0}', paiement.commentaire);
    doc.fillColor(COLORS.muted).font('Helvetica').fontSize(8).text(t, MARGIN_X, y, { width: contentWidth });
    y += doc.heightOfString(t, { width: contentWidth }) + 14;
  }

  if (opts.documentUrl) {
    drawQr(doc, opts.documentUrl, MARGIN_X + 4, y + 4, 76);
    doc
      .fillColor(COLORS.text)
      .font('Helvetica-Bold')
      .fontSize(9)
      .text(tr('Votre reçu en ligne'), MARGIN_X + 96, y + 14);
    doc
      .fillColor(COLORS.muted)
      .font('Helvetica')
      .fontSize(8)
      .text(tr('Scannez ce code pour retrouver ce reçu à tout moment.'), MARGIN_X + 96, y + 28, { width: 260 });
  }

  piedDePage(doc, profil, tr('Reçu {0} du {1}', paiement.numero, datePaiement));
  doc.end();
  return fin;
}
