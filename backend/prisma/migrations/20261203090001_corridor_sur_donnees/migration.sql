-- Système multi-corridors : chaque lot, colis, facture, paiement, dépense, caisse, tarif et entrepôt
-- porte son corridor. Purement additif : toutes les lignes existantes reçoivent 'GN' (Guinée),
-- aucune donnée n'est modifiée ni supprimée.

ALTER TABLE "lots" ADD COLUMN "corridor" "CorridorCode" NOT NULL DEFAULT 'GN';
ALTER TABLE "colis" ADD COLUMN "corridor" "CorridorCode" NOT NULL DEFAULT 'GN';
ALTER TABLE "factures" ADD COLUMN "corridor" "CorridorCode" NOT NULL DEFAULT 'GN';
ALTER TABLE "paiements" ADD COLUMN "corridor" "CorridorCode" NOT NULL DEFAULT 'GN';
ALTER TABLE "depenses_lot" ADD COLUMN "corridor" "CorridorCode" NOT NULL DEFAULT 'GN';
ALTER TABLE "cash_transactions" ADD COLUMN "corridor" "CorridorCode" NOT NULL DEFAULT 'GN';
ALTER TABLE "cash_register_closures" ADD COLUMN "corridor" "CorridorCode" NOT NULL DEFAULT 'GN';
ALTER TABLE "pricing_rules" ADD COLUMN "corridor" "CorridorCode" NOT NULL DEFAULT 'GN';
ALTER TABLE "warehouse_locations" ADD COLUMN "corridor" "CorridorCode" NOT NULL DEFAULT 'GN';
ALTER TABLE "devis" ADD COLUMN "corridor" "CorridorCode" NOT NULL DEFAULT 'GN';

CREATE INDEX "lots_corridor_idx" ON "lots"("corridor");
CREATE INDEX "colis_corridor_idx" ON "colis"("corridor");
CREATE INDEX "factures_corridor_idx" ON "factures"("corridor");
CREATE INDEX "paiements_corridor_idx" ON "paiements"("corridor");
CREATE INDEX "depenses_lot_corridor_idx" ON "depenses_lot"("corridor");
CREATE INDEX "cash_transactions_corridor_idx" ON "cash_transactions"("corridor");
CREATE INDEX "cash_register_closures_corridor_idx" ON "cash_register_closures"("corridor");
CREATE INDEX "pricing_rules_corridor_idx" ON "pricing_rules"("corridor");
CREATE INDEX "warehouse_locations_corridor_idx" ON "warehouse_locations"("corridor");
CREATE INDEX "devis_corridor_idx" ON "devis"("corridor");

-- Une caisse par corridor, par jour et par devise (les caisses existantes sont toutes GN : la
-- nouvelle règle est déjà respectée). Nouvelle contrainte créée avant le retrait de l'ancienne.
CREATE UNIQUE INDEX "cash_register_closures_corridor_date_currency_key" ON "cash_register_closures"("corridor", "date", "currency");
DROP INDEX "cash_register_closures_date_currency_key";

-- Rattachement des comptes aux corridors
CREATE TABLE "user_corridors" (
    "user_id" TEXT NOT NULL,
    "corridor" "CorridorCode" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "user_corridors_pkey" PRIMARY KEY ("user_id","corridor")
);
ALTER TABLE "user_corridors" ADD CONSTRAINT "user_corridors_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Rôle « Agent destination » : mêmes droits que l'Agent Guinée, limités aux corridors rattachés
INSERT INTO "roles" ("id", "role_name", "permissions_json", "created_at", "updated_at")
VALUES (
  'role-agent-destination',
  'Agent destination',
  '{"clients:read":true,"colis:read":true,"colis:update_status":true,"colis:read_pricing":true,"colis:report_weight_discrepancy":true,"entrepot:read":true,"entrepot:write":true,"lots:read":true,"lots:update_status":true,"lots:read_costs":true,"lots:write_costs":true,"finance:read_margins":true,"factures:read":true,"paiements:write":true,"caisse:read":true,"caisse:write":true,"whatsapp:send":true,"audit:read":true}'::jsonb,
  NOW(),
  NOW()
)
ON CONFLICT ("role_name") DO NOTHING;
