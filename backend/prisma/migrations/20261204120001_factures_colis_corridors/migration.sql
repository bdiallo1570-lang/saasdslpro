-- Factures des colis des corridors hors Guinée : chaque colis pointe vers la facture qui le couvre
-- (une facture par client et par lot, émise à l'arrivée), et la facture vers son lot. Colonnes
-- facultatives ajoutées : aucune donnée existante n'est modifiée.
ALTER TABLE "colis" ADD COLUMN "corridor_facture_id" TEXT;
ALTER TABLE "corridor_factures" ADD COLUMN "lot_id" TEXT;
CREATE INDEX "colis_corridor_facture_id_idx" ON "colis"("corridor_facture_id");
CREATE INDEX "corridor_factures_lot_id_idx" ON "corridor_factures"("lot_id");
ALTER TABLE "colis" ADD CONSTRAINT "colis_corridor_facture_id_fkey" FOREIGN KEY ("corridor_facture_id") REFERENCES "corridor_factures"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "corridor_factures" ADD CONSTRAINT "corridor_factures_lot_id_fkey" FOREIGN KEY ("lot_id") REFERENCES "lots"("id") ON DELETE SET NULL ON UPDATE CASCADE;
