-- DropForeignKey
ALTER TABLE "corridor_paiements" DROP CONSTRAINT "corridor_paiements_facture_id_fkey";

-- AlterTable
ALTER TABLE "corridor_paiements" ADD COLUMN     "colis_id" TEXT,
ALTER COLUMN "facture_id" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "corridor_paiements_colis_id_idx" ON "corridor_paiements"("colis_id");

-- AddForeignKey
ALTER TABLE "corridor_paiements" ADD CONSTRAINT "corridor_paiements_facture_id_fkey" FOREIGN KEY ("facture_id") REFERENCES "corridor_factures"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "corridor_paiements" ADD CONSTRAINT "corridor_paiements_colis_id_fkey" FOREIGN KEY ("colis_id") REFERENCES "colis"("id") ON DELETE SET NULL ON UPDATE CASCADE;
