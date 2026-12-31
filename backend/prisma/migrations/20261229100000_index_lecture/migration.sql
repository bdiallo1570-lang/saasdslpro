-- CreateIndex
CREATE INDEX "audit_logs_entity_type_entity_id_idx" ON "audit_logs"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "cash_transactions_closure_id_idx" ON "cash_transactions"("closure_id");

-- CreateIndex
CREATE INDEX "colis_client_id_idx" ON "colis"("client_id");

-- CreateIndex
CREATE INDEX "colis_lot_id_idx" ON "colis"("lot_id");

-- CreateIndex
CREATE INDEX "colis_facture_id_idx" ON "colis"("facture_id");

-- CreateIndex
CREATE INDEX "corridor_paiements_facture_id_idx" ON "corridor_paiements"("facture_id");

-- CreateIndex
CREATE INDEX "factures_client_id_idx" ON "factures"("client_id");

-- CreateIndex
CREATE INDEX "paiements_facture_id_idx" ON "paiements"("facture_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_user_id_idx" ON "refresh_tokens"("user_id");

-- CreateIndex
CREATE INDEX "weight_discrepancies_colis_id_idx" ON "weight_discrepancies"("colis_id");

