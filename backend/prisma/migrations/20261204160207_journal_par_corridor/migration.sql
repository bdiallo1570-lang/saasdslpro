-- AlterTable
ALTER TABLE "audit_logs" ADD COLUMN     "corridor" "CorridorCode" NOT NULL DEFAULT 'GN';

-- CreateIndex
CREATE INDEX "audit_logs_corridor_created_at_idx" ON "audit_logs"("corridor", "created_at");

-- Historique : chaque action reprend le corridor du document concerné (les actions sans document
-- rattaché à un corridor — comptes, clients, taux — restent à la Guinée, l'espace d'origine)
UPDATE "audit_logs" a SET "corridor" = c."corridor" FROM "colis" c WHERE a."entity_type" = 'Colis' AND a."entity_id" = c."id";
UPDATE "audit_logs" a SET "corridor" = l."corridor" FROM "lots" l WHERE a."entity_type" = 'Lot' AND a."entity_id" = l."id";
UPDATE "audit_logs" a SET "corridor" = d."corridor" FROM "depenses_lot" d WHERE a."entity_type" = 'DepenseLot' AND a."entity_id" = d."id";
UPDATE "audit_logs" a SET "corridor" = f."corridor" FROM "factures" f WHERE a."entity_type" = 'Facture' AND a."entity_id" = f."id";
UPDATE "audit_logs" a SET "corridor" = p."corridor" FROM "paiements" p WHERE a."entity_type" = 'Paiement' AND a."entity_id" = p."id";
UPDATE "audit_logs" a SET "corridor" = d."corridor" FROM "devis" d WHERE a."entity_type" = 'Devis' AND a."entity_id" = d."id";
UPDATE "audit_logs" a SET "corridor" = f."corridor" FROM "corridor_factures" f WHERE a."entity_type" = 'CorridorFacture' AND a."entity_id" = f."id";
UPDATE "audit_logs" a SET "corridor" = p."corridor" FROM "corridor_paiements" p WHERE a."entity_type" = 'CorridorPaiement' AND a."entity_id" = p."id";
UPDATE "audit_logs" a SET "corridor" = d."corridor" FROM "corridor_devis" d WHERE a."entity_type" = 'CorridorDevis' AND a."entity_id" = d."id";
UPDATE "audit_logs" SET "corridor" = "entity_id"::"CorridorCode" WHERE "entity_type" IN ('CorridorProfil', 'CorridorTarif') AND "entity_id" IN ('GN', 'EU', 'US', 'CA');
