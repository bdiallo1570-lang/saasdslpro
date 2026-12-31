import { locale, tr } from '@/lib/langue';
import PDFDocument from 'pdfkit';
import type { RapportLot } from '@/modules/lots/rapport/rapportLot.service';
import { LIBELLES_CATEGORIE } from '@/modules/lots/rapport/rapportLot.service';
import { COLORS, COMPANY, drawFooters, drawHeader, drawPill, formatDate, formatDevise, formatMontant } from './brand';
import type { FlagCode } from './flags';

// Rapport d'un lot (ou d'un conteneur maritime), document interne : première page lisible d'un coup
// d'œil (fiche du lot, chiffres clés, encaissement, résultat, dépenses par catégorie), puis le
// détail (synthèse par client, liste des colis, dépenses une à une). Même identité que les
// factures et reçus (brand.ts). Montants dans la devise du lot.

type Doc = PDFKit.PDFDocument;

const MX = 40;
const BAS = 70; // réserve du pied de page

const LIBELLES_LOT: Record<string, [string, string]> = {
  // [aérien, maritime]
  EN_RECEPTION: ['En réception', 'En chargement'],
  FERME: ['Fermé', 'Fermé'],
  ENVOLE: ['En vol', 'En mer'],
  ARRIVE: ['Arrivé', 'Arrivé au port'],
  EN_DEDOUANEMENT: ['En dédouanement', 'En dédouanement'],
  EN_ENTREPOT: ['En entrepôt', 'En entrepôt'],
  CLOTURE: ['Clôturé', 'Clôturé'],
};

const LIBELLES_COLIS: Record<string, [string, string]> = {
  ENREGISTRE: ['Enregistré', 'Enregistré'],
  ASSIGNE_LOT: ['Dans le lot', 'Dans le conteneur'],
  ENVOLE: ['En vol', 'En mer'],
  ARRIVE: ['Arrivé', 'Arrivé'],
  EN_DEDOUANEMENT: ['Dédouanement', 'Dédouanement'],
  DISPONIBLE_ENTREPOT: ['Disponible', 'Disponible'],
  EN_LIVRAISON: ['En livraison', 'En livraison'],
  LIVRE: ['Livré', 'Livré'],
};

// Statut de paiement : libellé, couleur du texte, fond de la pastille
const PAIEMENT: Record<string, [string, string, string]> = {
  SOLDE: ['Soldé', COLORS.green, COLORS.greenSoft],
  PARTIEL: ['Partiel', COLORS.emberDark, COLORS.amberSoft],
  IMPAYE: ['Impayé', COLORS.red, COLORS.redSoft],
  TROP_PERCU: ['Trop-perçu', COLORS.emberDark, COLORS.amberSoft],
  NON_FACTURE: ['Non facturé', COLORS.muted, COLORS.soft],
};

function pastillePaiement(statut: string): [string, string, string] {
  const [libelle, couleur, fond] = PAIEMENT[statut] ?? PAIEMENT.IMPAYE;
  return [tr(libelle), couleur, fond];
}

const NOMS_CORRIDOR: Record<string, string> = { GN: 'Guinée', EU: 'Europe', US: 'États-Unis', CA: 'Canada' };

export interface ProfilRapport {
  nom: string;
  fuseau: string;
}

export function generateRapportLotPdf(r: RapportLot, profil: ProfilRapport): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const maritime = r.lot.transport === 'MARITIME';
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 40, bottom: 20, left: MX, right: MX },
      bufferPages: true,
      info: {
        Title: tr('Rapport {0} {1}', maritime ? tr('du conteneur') : tr('du lot'), r.lot.numero),
        Author: COMPANY.name,
      },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const W = doc.page.width - MX * 2;
    const m = (v: number) => (r.devise === 'GNF' ? `${formatMontant(v)} GNF` : formatDevise(v, r.devise));
    const nombre = (v: number, d = 2) =>
      v
        .toLocaleString(locale(), { minimumFractionDigits: d, maximumFractionDigits: d })
        .replace(/[\u202F\u00A0]/g, ' ');
    const i = maritime ? 1 : 0;
    const ceLot = maritime ? tr('ce conteneur') : tr('ce lot');
    const fuseau = profil.fuseau;

    const t = r.totaux;

    // Résultat (marges) et dépenses par catégorie : lots aériens seulement
    function resultatEtDepenses(debut: number) {
      let y = debut;
      // ─── Résultat ────────────────────────────────────────────────────────
      y = titreSection(doc, tr('Résultat du lot'), y);
      const positif = t.margeBrute >= 0;
      doc.roundedRect(MX, y, W, 74, 8).fill(COLORS.ink);
      doc
        .fillColor(COLORS.faint)
        .font('Helvetica')
        .fontSize(7)
        .text(r.avecTaxe ? tr('MARGE BRUTE (HORS TAXES)') : tr('MARGE BRUTE'), MX + 16, y + 14, {
          characterSpacing: 0.6,
          lineBreak: false,
        });
      doc
        .fillColor(positif ? '#34D399' : '#F87171')
        .font('Helvetica-Bold')
        .fontSize(18)
        .text(`${t.margeBrute > 0 ? '+' : ''}${m(t.margeBrute)}`, MX + 16, y + 28, {
          width: 190,
          lineBreak: false,
          ellipsis: true,
        });
      doc
        .fillColor(COLORS.faint)
        .font('Helvetica')
        .fontSize(7.5)
        .text(tr('Taux de marge : {0} %', nombre(t.tauxMarge, 1)), MX + 16, y + 52, { lineBreak: false });
      const indicateurs: [string, string][] = [
        [tr('Marge encaissée'), `${t.margeEncaissee > 0 ? '+' : ''}${m(t.margeEncaissee)}`],
        [tr('Coût par kg'), m(t.coutParKg)],
        [tr('Marge par kg'), `${t.margeParKg > 0 ? '+' : ''}${m(t.margeParKg)}`],
      ];
      const wInd = (W - 240) / 3;
      indicateurs.forEach(([label, valeur], k) => {
        const cx = MX + 230 + k * wInd;
        doc.rect(cx - 10, y + 16, 0.6, 42).fill('#2A2F3A');
        doc
          .fillColor(COLORS.faint)
          .font('Helvetica')
          .fontSize(7)
          .text(label.toUpperCase(), cx, y + 18, {
            width: wInd - 8,
            characterSpacing: 0.4,
            lineBreak: false,
            ellipsis: true,
          });
        doc
          .fillColor(COLORS.white)
          .font('Helvetica-Bold')
          .fontSize(ajuster(doc.font('Helvetica-Bold'), valeur, wInd - 18, 10))
          .text(valeur, cx, y + 34, { width: wInd - 8, lineBreak: false, ellipsis: true });
      });
      y += 74;
      doc
        .fillColor(COLORS.faint)
        .font('Helvetica')
        .fontSize(7)
        .text(
          tr(
            'Marge brute = facturé{0} - dépenses du lot. Marge encaissée = encaissé{1} - dépenses.',
            r.avecTaxe ? ' ' + tr('hors taxes') : '',
            r.avecTaxe ? ' ' + tr('hors taxes') : '',
          ),
          MX,
          y + 6,
          { width: W },
        );
      y += 28;

      // ─── Dépenses par catégorie ──────────────────────────────────────────
      y = titreSection(doc, tr('Dépenses par catégorie'), y);
      if (r.depensesParCategorie.length === 0) {
        doc
          .fillColor(COLORS.muted)
          .font('Helvetica')
          .fontSize(9)
          .text(tr('Aucune dépense enregistrée sur {0}.', ceLot), MX, y);
        y += 20;
      } else {
        const max = Math.max(...r.depensesParCategorie.map((d) => d.total));
        for (const d of r.depensesParCategorie) {
          if (y + 22 > doc.page.height - BAS) {
            doc.addPage();
            y = 50;
          }
          const part = t.totalDepenses > 0 ? (d.total / t.totalDepenses) * 100 : 0;
          doc
            .fillColor(COLORS.text)
            .font('Helvetica')
            .fontSize(8.5)
            .text(tr(LIBELLES_CATEGORIE[d.categorie] ?? d.categorie), MX, y + 3, {
              width: 150,
              lineBreak: false,
              ellipsis: true,
            });
          const xb = MX + 156;
          const wb = W - 156 - 150;
          doc.roundedRect(xb, y + 3, wb, 8, 4).fill(COLORS.soft);
          doc.roundedRect(xb, y + 3, Math.max(6, (wb * d.total) / max), 8, 4).fill(COLORS.ember);
          doc
            .fillColor(COLORS.text)
            .font('Helvetica-Bold')
            .fontSize(8.5)
            .text(m(d.total), xb + wb + 8, y + 2, { width: 100, align: 'right', lineBreak: false });
          doc
            .fillColor(COLORS.muted)
            .font('Helvetica')
            .fontSize(8)
            .text(`${nombre(part, 0)} %`, xb + wb + 110, y + 2.5, { width: 32, align: 'right', lineBreak: false });
          y += 20;
        }
      }
      return y;
    }

    // ─── En-tête ─────────────────────────────────────────────────────────
    drawHeader(doc, {
      marginX: MX,
      height: 96,
      kind: maritime ? tr('Rapport de conteneur') : tr('Rapport de lot'),
      number: r.lot.numero,
      date: tr('Édité le {0}', formatDate(new Date(), true, fuseau)),
      tagline: r.lot.corridor === 'GN' ? undefined : tr('Fret aérien et maritime · {0}', tr(profil.nom)),
      flag: r.lot.corridor as FlagCode,
    });

    let y = 120;
    doc
      .fillColor(COLORS.text)
      .font('Helvetica-Bold')
      .fontSize(15)
      .text(tr('Chine - {0}', tr(NOMS_CORRIDOR[r.lot.corridor] ?? r.lot.corridor)), MX, y, { lineBreak: false });
    doc
      .fillColor(COLORS.muted)
      .font('Helvetica')
      .fontSize(9)
      .text(maritime ? tr('Fret maritime, conteneur groupé') : tr('Fret aérien'), MX, y + 20, { lineBreak: false });
    const statutLot = tr(LIBELLES_LOT[r.lot.statut]?.[i] ?? r.lot.statut);
    const cloture = r.lot.statut === 'CLOTURE';
    drawPill(
      doc,
      MX + W,
      y + 4,
      statutLot.toUpperCase(),
      cloture ? COLORS.green : COLORS.emberDark,
      cloture ? COLORS.greenSoft : COLORS.amberSoft,
      true,
    );
    y += 44;

    // ─── Fiche du lot ────────────────────────────────────────────────────
    y = titreSection(doc, maritime ? tr('Fiche du conteneur') : tr('Fiche du lot'), y);
    const fiche: [string, string][] = [
      ...(maritime
        ? ([
            [tr('N° de conteneur'), r.lot.conteneur ?? '—'],
            [tr('Connaissement (BL)'), r.lot.bl ?? '—'],
            [tr('Navire'), r.lot.navire ?? '—'],
          ] as [string, string][])
        : ([[tr('N° de vol'), r.lot.vol ?? '—']] as [string, string][])),
      [tr('Départ'), r.lot.depart ? formatDate(new Date(r.lot.depart), false, fuseau) : tr('Non renseigné')],
      [tr('Arrivée prévue'), r.lot.arrivee ? formatDate(new Date(r.lot.arrivee), false, fuseau) : tr('Non renseignée')],
      [tr('Ouvert le'), formatDate(new Date(r.lot.creeLe), false, fuseau)],
      [tr('Colis'), String(r.totaux.nbColis)],
      [tr('Clients'), String(r.totaux.nbClients)],
      [tr('Poids total'), r.totaux.poidsKg > 0 ? `${nombre(r.totaux.poidsKg)} kg` : tr('Non pesé')],
      ...(maritime ? ([[tr('Volume'), `${nombre(r.totaux.volumeM3, 3)} m³`]] as [string, string][]) : []),
      [tr('Devise'), r.devise],
    ];
    const colsFiche = 4;
    const lignesFiche = Math.ceil(fiche.length / colsFiche);
    const hFiche = lignesFiche * 38 + 12;
    doc.roundedRect(MX, y, W, hFiche, 8).fill(COLORS.soft);
    fiche.forEach(([label, valeur], k) => {
      const cx = MX + 14 + (k % colsFiche) * ((W - 28) / colsFiche);
      const cy = y + 12 + Math.floor(k / colsFiche) * 38;
      doc
        .fillColor(COLORS.muted)
        .font('Helvetica')
        .fontSize(7)
        .text(label.toUpperCase(), cx, cy, { characterSpacing: 0.5, lineBreak: false });
      doc
        .fillColor(COLORS.text)
        .font('Helvetica-Bold')
        .fontSize(10)
        .text(propre(valeur), cx, cy + 11, {
          width: (W - 28) / colsFiche - 8,
          height: 13,
          ellipsis: true,
          lineBreak: false,
        });
    });
    y += hFiche + 22;

    // ─── Chiffres clés ───────────────────────────────────────────────────
    y = titreSection(doc, tr('Chiffres clés'), y);
    const nbRestes = r.clients.filter((c) => c.reste > 0.005).length;
    const cartes: { label: string; valeur: string; note: string; couleur: string }[] = [
      {
        label: r.avecTaxe ? tr('Facturé (TTC)') : tr('Facturé'),
        valeur: m(t.facture),
        note: tr('{0} client{1}, {2} colis', t.nbClients, t.nbClients > 1 ? 's' : '', t.nbColis),
        couleur: COLORS.ink,
      },
      {
        label: tr('Encaissé'),
        valeur: m(t.encaisse),
        note:
          t.acomptes > 0
            ? tr("dont {0} d'acomptes", m(t.acomptes))
            : tr('{0} % du facturé', nombre(t.tauxEncaissement, 0)),
        couleur: COLORS.green,
      },
      {
        label: tr('Reste à encaisser'),
        valeur: m(t.reste),
        note: nbRestes
          ? tr('{0} client{1} concerné{2}', nbRestes, nbRestes > 1 ? 's' : '', nbRestes > 1 ? 's' : '')
          : t.facture > 0
            ? tr('Tout est réglé')
            : tr('Aucune facture émise'),
        couleur: t.reste > 0.005 ? COLORS.red : COLORS.green,
      },
      r.suiviDepenses
        ? {
            label: tr('Dépenses'),
            valeur: m(t.totalDepenses),
            note: tr(
              '{0} dépense{1} enregistrée{2}',
              r.depenses.length,
              r.depenses.length > 1 ? 's' : '',
              r.depenses.length > 1 ? 's' : '',
            ),
            couleur: COLORS.emberDark,
          }
        : {
            label: tr('À facturer'),
            valeur: m(t.aFacturer),
            note: tr('{0} colis sans facture', t.nbAFacturer),
            couleur: COLORS.emberDark,
          },
    ];
    const gap = 10;
    const wCarte = (W - gap * 3) / 4;
    cartes.forEach((c, k) => {
      const cx = MX + k * (wCarte + gap);
      doc.roundedRect(cx, y, wCarte, 66, 8).lineWidth(0.8).strokeColor(COLORS.border).stroke();
      doc.rect(cx, y + 10, 3, 46).fill(c.couleur);
      doc
        .fillColor(COLORS.muted)
        .font('Helvetica')
        .fontSize(7)
        .text(c.label.toUpperCase(), cx + 12, y + 11, { characterSpacing: 0.5, lineBreak: false });
      doc
        .fillColor(COLORS.text)
        .font('Helvetica-Bold')
        .fontSize(ajuster(doc.font('Helvetica-Bold'), c.valeur, wCarte - 20, 11.5))
        .text(c.valeur, cx + 12, y + 25, { width: wCarte - 18, height: 15, ellipsis: true, lineBreak: false });
      doc
        .fillColor(COLORS.faint)
        .font('Helvetica')
        .fontSize(ajuster(doc.font('Helvetica'), c.note, wCarte - 20, 7))
        .text(c.note, cx + 12, y + 46, { width: wCarte - 18, lineBreak: false, ellipsis: true });
    });
    y += 82;

    // Jauge d'encaissement
    doc
      .fillColor(COLORS.muted)
      .font('Helvetica')
      .fontSize(8)
      .text(tr('Encaissement des factures'), MX, y, { lineBreak: false });
    doc
      .fillColor(COLORS.text)
      .font('Helvetica-Bold')
      .fontSize(8)
      .text(`${nombre(t.tauxEncaissement, 1)} %`, MX, y, { width: W, align: 'right', lineBreak: false });
    y += 13;
    doc.roundedRect(MX, y, W, 8, 4).fill(COLORS.border);
    if (t.tauxEncaissement > 0)
      doc.roundedRect(MX, y, Math.max(8, (W * t.tauxEncaissement) / 100), 8, 4).fill(COLORS.green);
    y += 16;
    if (t.nbAFacturer > 0) {
      doc
        .fillColor(COLORS.emberDark)
        .font('Helvetica')
        .fontSize(8)
        .text(
          tr(
            '{0} colis pas encore facturé{1} : {2} estimés, non compris dans le facturé{3}.',
            t.nbAFacturer,
            t.nbAFacturer > 1 ? 's' : '',
            m(t.aFacturer),
            r.suiviDepenses ? ' ' + tr('ni dans la marge') : '',
          ),
          MX,
          y,
          { width: W, lineBreak: false },
        );
      y += 14;
    }
    y += 10;

    if (r.suiviDepenses) y = resultatEtDepenses(y);
    else {
      y = titreSection(doc, tr('Dépenses et marge'), y);
      doc
        .fillColor(COLORS.muted)
        .font('Helvetica')
        .fontSize(9)
        .text(
          tr(
            'Les dépenses maritimes (fret, dédouanement, transport...) sont enregistrées par période, pas par conteneur. La marge se lit donc dans la page Rentabilité de l’onglet Maritime.',
          ),
          MX,
          y,
          { width: W },
        );
    }

    // ─── Synthèse par client ─────────────────────────────────────────────
    doc.addPage();
    y = 50;
    y = titreSection(doc, tr('Synthèse par client'), y);
    y = tableau(
      doc,
      y,
      [
        { titre: tr('Client'), largeur: 0.24 },
        { titre: tr('Colis'), largeur: 0.07, align: 'right' },
        { titre: maritime ? tr('Volume') : tr('Poids'), largeur: 0.1, align: 'right' },
        { titre: r.avecTaxe ? tr('Facturé TTC') : tr('Facturé'), largeur: 0.165, align: 'right' },
        { titre: tr('Payé'), largeur: 0.155, align: 'right' },
        { titre: tr('Reste'), largeur: 0.155, align: 'right' },
        { titre: tr('Statut'), largeur: 0.115, align: 'center' },
      ],
      r.clients.map((c) => ({
        cellules: [
          `${c.clientCode} · ${c.client}`,
          String(c.nbColis),
          maritime ? `${nombre(c.volumeM3, 3)} m³` : `${nombre(c.poidsKg)} kg`,
          m(c.facture),
          m(c.paye),
          m(c.reste),
          '',
        ],
        pastille: pastillePaiement(c.statut),
        couleurs: { 5: c.reste > 0.005 ? COLORS.red : undefined },
      })),
      [
        tr('Total'),
        String(t.nbColis),
        maritime ? `${nombre(t.volumeM3, 3)} m³` : `${nombre(t.poidsKg)} kg`,
        m(t.facture),
        m(t.encaisse),
        m(t.reste),
        '',
      ],
      tr('Aucun client sur {0}.', ceLot),
    );
    if (t.nbAFacturer > 0) {
      doc
        .fillColor(COLORS.faint)
        .font('Helvetica')
        .fontSize(7)
        .text(
          tr(
            'À facturer (estimation) : {0}.',
            r.clients
              .filter((c) => c.aFacturer > 0)
              .map((c) => `${propre(c.client)} ${m(c.aFacturer)}`)
              .join(', '),
          ),
          MX,
          y + 4,
          { width: W, height: 26, ellipsis: true },
        );
      y = doc.y + 4;
    }
    y += 22;

    // ─── Liste des colis ─────────────────────────────────────────────────
    if (y > doc.page.height - BAS - 80) {
      doc.addPage();
      y = 50;
    }
    y = titreSection(doc, tr('Liste des colis ({0})', t.nbColis), y);
    y = tableau(
      doc,
      y,
      [
        { titre: tr('N° de suivi'), largeur: 0.15 },
        { titre: tr('Client'), largeur: 0.2 },
        { titre: tr('Désignation'), largeur: 0.2 },
        { titre: maritime ? tr('Volume') : tr('Poids'), largeur: 0.1, align: 'right' },
        { titre: tr('Montant'), largeur: 0.13, align: 'right' },
        { titre: tr('Étape'), largeur: 0.11 },
        { titre: 'Paiement', largeur: 0.11, align: 'center' },
      ],
      r.colis.map((c) => ({
        cellules: [
          c.trackingId,
          c.client,
          c.description || '—',
          maritime && c.volumeM3 !== null ? `${nombre(c.volumeM3, 3)} m³` : `${nombre(c.poidsKg)} kg`,
          m(c.montant),
          tr(LIBELLES_COLIS[c.statut]?.[i] ?? c.statut),
          '',
        ],
        pastille: pastillePaiement(c.statutPaiement),
        police: { 0: 'Helvetica-Bold' },
      })),
      null,
      tr('Aucun colis dans {0}.', ceLot),
    );
    y += 22;

    if (r.suiviDepenses) {
      // ─── Détail des dépenses ─────────────────────────────────────────────
      if (y > doc.page.height - BAS - 80) {
        doc.addPage();
        y = 50;
      }
      y = titreSection(doc, tr('Détail des dépenses ({0})', r.depenses.length), y);
      tableau(
        doc,
        y,
        [
          { titre: 'Date', largeur: 0.12 },
          { titre: tr('Catégorie'), largeur: 0.17 },
          { titre: tr('Libellé'), largeur: 0.25 },
          { titre: tr('Bénéficiaire'), largeur: 0.16 },
          { titre: tr('N° de reçu'), largeur: 0.13 },
          { titre: tr('Montant'), largeur: 0.17, align: 'right' },
        ],
        r.depenses.map((d) => ({
          cellules: [
            new Date(d.date).toLocaleDateString(locale(), { timeZone: fuseau }),
            tr(LIBELLES_CATEGORIE[d.categorie] ?? d.categorie),
            d.libelle,
            d.beneficiaire ?? '—',
            d.reference ?? '—',
            m(d.montant),
          ],
        })),
        r.depenses.length ? [tr('Total'), '', '', '', '', m(t.totalDepenses)] : null,
        tr('Aucune dépense enregistrée sur {0}.', ceLot),
      );
    }

    drawFooters(doc, MX, [
      tr(
        '{0} · Rapport {1} {2} · Document interne, confidentiel (marges)',
        COMPANY.name,
        maritime ? tr('du conteneur') : tr('du lot'),
        r.lot.numero,
      ),
      `${COMPANY.addressCourte} · WhatsApp ${COMPANY.whatsapp} · ${COMPANY.website}`,
    ]);
    doc.end();
  });
}

// Les polices standard des PDF (WinAnsi) ne connaissent pas certains caractères saisis (flèches,
// « ≈ », emoji…) : ils s'afficheraient en signes parasites. Remplacés ou retirés.
const REMPLACEMENTS: [RegExp, string][] = [
  [/[\u2192\u21D2\u2794\u279C\u27A1]/g, '-'],
  [/\u2190/g, '-'],
  [/\u2248/g, '~'],
  [/[\u2264]/g, '<='],
  [/[\u2265]/g, '>='],
  [/[\u202F\u00A0]/g, ' '],
];
const WINANSI_HORS_LATIN1 = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');
function propre(texte: string): string {
  let s = texte;
  for (const [motif, par] of REMPLACEMENTS) s = s.replace(motif, par);
  return [...s].filter((c) => c.charCodeAt(0) <= 0xff || WINANSI_HORS_LATIN1.has(c)).join('');
}

// Taille de police réduite juste assez pour que le texte tienne : un montant n'est jamais coupé
function ajuster(doc: Doc, texte: string, largeur: number, taille: number, min = 5.5): number {
  let t = taille;
  while (t > min && doc.fontSize(t).widthOfString(texte) > largeur) t -= 0.25;
  return t;
}

// Titre de section : petit libellé ambre souligné ; renvoie la position sous le titre
function titreSection(doc: Doc, titre: string, y: number) {
  doc
    .fillColor(COLORS.emberDark)
    .font('Helvetica-Bold')
    .fontSize(8)
    .text(titre.toUpperCase(), MX, y, { characterSpacing: 1.2, lineBreak: false });
  doc.rect(MX, y + 13, 28, 1.6).fill(COLORS.ember);
  return y + 24;
}

interface Colonne {
  titre: string;
  largeur: number; // part de la largeur utile
  align?: 'left' | 'right' | 'center';
}
interface Ligne {
  cellules: string[];
  // Pastille de statut dans la dernière colonne : [libellé, texte, fond]
  pastille?: [string, string, string];
  couleurs?: Record<number, string | undefined>;
  police?: Record<number, string>;
}

// Tableau sur plusieurs pages : en-tête sombre répété à chaque page, lignes alternées, total en bas
function tableau(doc: Doc, y: number, colonnes: Colonne[], lignes: Ligne[], total: string[] | null, vide: string) {
  const W = doc.page.width - MX * 2;
  const H_ENTETE = 20;
  const H_LIGNE = 20;
  const xs: number[] = [];
  let acc = MX;
  for (const c of colonnes) {
    xs.push(acc);
    acc += c.largeur * W;
  }
  const largeurs = colonnes.map((c) => c.largeur * W);

  // Montants, n° de reçu et autres textes courts : réduits plutôt que coupés ; textes longs : « … »
  const tailleCellule = (police: string, texte: string, k: number) =>
    texte.length > 24 ? 8 : ajuster(doc.font(police), propre(texte), largeurs[k] - 14, 8);

  const entete = () => {
    doc.roundedRect(MX, y, W, H_ENTETE, 4).fill(COLORS.ink);
    colonnes.forEach((c, k) => {
      doc
        .fillColor(COLORS.white)
        .font('Helvetica-Bold')
        .fontSize(7)
        .text(c.titre.toUpperCase(), xs[k] + 6, y + 7, {
          width: largeurs[k] - 12,
          height: 9,
          align: c.align ?? 'left',
          characterSpacing: 0.4,
          lineBreak: false,
          ellipsis: true,
        });
    });
    y += H_ENTETE;
  };

  if (lignes.length === 0) {
    entete();
    doc
      .fillColor(COLORS.muted)
      .font('Helvetica')
      .fontSize(8.5)
      .text(vide, MX + 6, y + 7, { lineBreak: false });
    return y + H_LIGNE;
  }

  entete();
  lignes.forEach((ligne, n) => {
    if (y + H_LIGNE > doc.page.height - BAS) {
      doc.addPage();
      y = 50;
      entete();
    }
    if (n % 2 === 1) doc.rect(MX, y, W, H_LIGNE).fill(COLORS.soft);
    ligne.cellules.forEach((texte, k) => {
      if (k === colonnes.length - 1 && ligne.pastille) return;
      doc
        .fillColor(ligne.couleurs?.[k] ?? COLORS.text)
        .font(ligne.police?.[k] ?? 'Helvetica')
        .fontSize(tailleCellule(ligne.police?.[k] ?? 'Helvetica', texte, k))
        .text(propre(texte), xs[k] + 6, y + 6.5, {
          width: largeurs[k] - 12,
          height: 10,
          align: colonnes[k].align ?? 'left',
          ellipsis: true,
          lineBreak: false,
        });
    });
    if (ligne.pastille) {
      const k = colonnes.length - 1;
      const [label, couleur, fond] = ligne.pastille;
      doc.font('Helvetica-Bold').fontSize(6.8);
      const wp = doc.widthOfString(label) + 12;
      const px = xs[k] + (largeurs[k] - wp) / 2;
      doc.roundedRect(px, y + 4, wp, 12, 6).fill(fond);
      doc.fillColor(couleur).text(label, px, y + 7.2, { width: wp, align: 'center', lineBreak: false });
    }
    y += H_LIGNE;
  });
  doc.rect(MX, y, W, 0.6).fill(COLORS.border);

  if (total) {
    if (y + H_LIGNE > doc.page.height - BAS) {
      doc.addPage();
      y = 50;
    }
    doc.rect(MX, y, W, H_LIGNE + 2).fill('#F1EFE9');
    total.forEach((texte, k) => {
      if (!texte) return;
      doc
        .fillColor(COLORS.text)
        .font('Helvetica-Bold')
        .fontSize(tailleCellule('Helvetica-Bold', texte, k))
        .text(propre(texte), xs[k] + 6, y + 7.5, {
          width: largeurs[k] - 12,
          height: 10,
          align: colonnes[k].align ?? 'left',
          lineBreak: false,
          ellipsis: true,
        });
    });
    y += H_LIGNE + 2;
  }
  return y;
}
