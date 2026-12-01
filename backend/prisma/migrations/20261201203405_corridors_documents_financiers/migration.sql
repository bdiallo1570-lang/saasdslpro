-- CreateEnum
CREATE TYPE "CorridorCode" AS ENUM ('EU', 'US');

-- CreateEnum
CREATE TYPE "CorridorTarifType" AS ENUM ('AERIEN_STANDARD', 'AERIEN_SENSIBLE', 'MARITIME');

-- CreateEnum
CREATE TYPE "CorridorFactureStatut" AS ENUM ('IMPAYEE', 'PARTIELLE', 'PAYEE', 'ANNULEE');

-- CreateEnum
CREATE TYPE "CorridorMethodePaiement" AS ENUM ('ESPECES', 'VIREMENT', 'CARTE', 'CHEQUE', 'AUTRE');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "SequenceType" ADD VALUE 'DEVIS_EU';
ALTER TYPE "SequenceType" ADD VALUE 'DEVIS_US';
ALTER TYPE "SequenceType" ADD VALUE 'FACTURE_EU';
ALTER TYPE "SequenceType" ADD VALUE 'FACTURE_US';
ALTER TYPE "SequenceType" ADD VALUE 'RECU_EU';
ALTER TYPE "SequenceType" ADD VALUE 'RECU_US';

-- CreateTable
CREATE TABLE "corridor_profils" (
    "code" "CorridorCode" NOT NULL,
    "nom" TEXT NOT NULL,
    "devise" "Currency" NOT NULL,
    "fuseau" TEXT NOT NULL,
    "raison_sociale" TEXT NOT NULL,
    "adresse" TEXT,
    "numero_entreprise" TEXT,
    "numero_tva" TEXT,
    "taux_tva" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "mention_sans_tva" TEXT,
    "coordonnees_bancaires" TEXT,
    "conditions_paiement" TEXT,
    "mentions_legales" TEXT,
    "whatsapp" TEXT,
    "email" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "corridor_profils_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "corridor_tarifs" (
    "id" TEXT NOT NULL,
    "corridor" "CorridorCode" NOT NULL,
    "type" "CorridorTarifType" NOT NULL,
    "prix" DECIMAL(18,2) NOT NULL,
    "effective_from" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "corridor_tarifs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "corridor_devis" (
    "id" TEXT NOT NULL,
    "numero" TEXT NOT NULL,
    "corridor" "CorridorCode" NOT NULL,
    "devise" "Currency" NOT NULL,
    "client_id" TEXT NOT NULL,
    "status" "DevisStatus" NOT NULL DEFAULT 'BROUILLON',
    "valid_until" TIMESTAMP(3) NOT NULL,
    "taux_tva" DECIMAL(5,2) NOT NULL,
    "sous_total" DECIMAL(18,2) NOT NULL,
    "remise" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "total_ht" DECIMAL(18,2) NOT NULL,
    "montant_tva" DECIMAL(18,2) NOT NULL,
    "total_ttc" DECIMAL(18,2) NOT NULL,
    "note" TEXT,
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "corridor_devis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "corridor_devis_lignes" (
    "id" TEXT NOT NULL,
    "devis_id" TEXT NOT NULL,
    "ordre" INTEGER NOT NULL,
    "type" "DevisLigneType" NOT NULL,
    "libelle" TEXT NOT NULL,
    "quantite" DECIMAL(18,3) NOT NULL,
    "unite" TEXT NOT NULL,
    "prix_unitaire" DECIMAL(18,2) NOT NULL,
    "montant" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "corridor_devis_lignes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "corridor_factures" (
    "id" TEXT NOT NULL,
    "numero" TEXT NOT NULL,
    "corridor" "CorridorCode" NOT NULL,
    "devise" "Currency" NOT NULL,
    "client_id" TEXT NOT NULL,
    "devis_id" TEXT,
    "status" "CorridorFactureStatut" NOT NULL DEFAULT 'IMPAYEE',
    "date_echeance" TIMESTAMP(3),
    "taux_tva" DECIMAL(5,2) NOT NULL,
    "sous_total" DECIMAL(18,2) NOT NULL,
    "remise" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "total_ht" DECIMAL(18,2) NOT NULL,
    "montant_tva" DECIMAL(18,2) NOT NULL,
    "total_ttc" DECIMAL(18,2) NOT NULL,
    "note" TEXT,
    "motif_annulation" TEXT,
    "annulee_at" TIMESTAMP(3),
    "annulee_par_id" TEXT,
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "corridor_factures_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "corridor_facture_lignes" (
    "id" TEXT NOT NULL,
    "facture_id" TEXT NOT NULL,
    "ordre" INTEGER NOT NULL,
    "type" "DevisLigneType" NOT NULL,
    "libelle" TEXT NOT NULL,
    "quantite" DECIMAL(18,3) NOT NULL,
    "unite" TEXT NOT NULL,
    "prix_unitaire" DECIMAL(18,2) NOT NULL,
    "montant" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "corridor_facture_lignes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "corridor_paiements" (
    "id" TEXT NOT NULL,
    "numero" TEXT NOT NULL,
    "facture_id" TEXT NOT NULL,
    "corridor" "CorridorCode" NOT NULL,
    "devise" "Currency" NOT NULL,
    "montant" DECIMAL(18,2) NOT NULL,
    "methode" "CorridorMethodePaiement" NOT NULL,
    "reference" TEXT,
    "date_paiement" TIMESTAMP(3) NOT NULL,
    "commentaire" TEXT,
    "received_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "corridor_paiements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "corridor_tarifs_corridor_type_is_active_idx" ON "corridor_tarifs"("corridor", "type", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "corridor_devis_numero_key" ON "corridor_devis"("numero");

-- CreateIndex
CREATE INDEX "corridor_devis_corridor_created_at_idx" ON "corridor_devis"("corridor", "created_at");

-- CreateIndex
CREATE INDEX "corridor_devis_client_id_idx" ON "corridor_devis"("client_id");

-- CreateIndex
CREATE UNIQUE INDEX "corridor_factures_numero_key" ON "corridor_factures"("numero");

-- CreateIndex
CREATE UNIQUE INDEX "corridor_factures_devis_id_key" ON "corridor_factures"("devis_id");

-- CreateIndex
CREATE INDEX "corridor_factures_corridor_created_at_idx" ON "corridor_factures"("corridor", "created_at");

-- CreateIndex
CREATE INDEX "corridor_factures_client_id_idx" ON "corridor_factures"("client_id");

-- CreateIndex
CREATE UNIQUE INDEX "corridor_paiements_numero_key" ON "corridor_paiements"("numero");

-- CreateIndex
CREATE INDEX "corridor_paiements_corridor_date_paiement_idx" ON "corridor_paiements"("corridor", "date_paiement");

-- AddForeignKey
ALTER TABLE "corridor_devis" ADD CONSTRAINT "corridor_devis_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "corridor_devis_lignes" ADD CONSTRAINT "corridor_devis_lignes_devis_id_fkey" FOREIGN KEY ("devis_id") REFERENCES "corridor_devis"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "corridor_factures" ADD CONSTRAINT "corridor_factures_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "corridor_factures" ADD CONSTRAINT "corridor_factures_devis_id_fkey" FOREIGN KEY ("devis_id") REFERENCES "corridor_devis"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "corridor_facture_lignes" ADD CONSTRAINT "corridor_facture_lignes_facture_id_fkey" FOREIGN KEY ("facture_id") REFERENCES "corridor_factures"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "corridor_paiements" ADD CONSTRAINT "corridor_paiements_facture_id_fkey" FOREIGN KEY ("facture_id") REFERENCES "corridor_factures"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Profils de départ des deux corridors : identité minimale, sans prix ni TVA. L'Admin complète
-- les mentions légales et saisit les tarifs dans l'application (rien n'est écrit dans le code).
INSERT INTO "corridor_profils" ("code", "nom", "devise", "fuseau", "raison_sociale", "taux_tva", "mention_sans_tva", "updated_at")
VALUES
  ('EU', 'Chine - Europe', 'EUR', 'Europe/Paris', 'DSL Air Cargo', 0, 'TVA non applicable', NOW()),
  ('US', 'Chine - États-Unis', 'USD', 'America/New_York', 'DSL Air Cargo', 0, NULL, NOW())
ON CONFLICT ("code") DO NOTHING;
