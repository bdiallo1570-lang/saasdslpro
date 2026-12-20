-- AlterEnum
ALTER TYPE "PricingCategory" ADD VALUE 'MARITIME';

-- AlterEnum
ALTER TYPE "SequenceType" ADD VALUE 'CONTENEUR';

-- DropForeignKey
ALTER TABLE "colis" DROP CONSTRAINT "colis_pricing_rule_id_fkey";

-- DropIndex
DROP INDEX "colis_corridor_idx";

-- DropIndex
DROP INDEX "lots_corridor_idx";

-- AlterTable
ALTER TABLE "colis" ADD COLUMN     "transport" "ModeTransport" NOT NULL DEFAULT 'AERIEN',
ADD COLUMN     "volume_facture_m3" DECIMAL(10,4),
ADD COLUMN     "volume_m3" DECIMAL(10,4),
ALTER COLUMN "pricing_rule_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "corridor_profils" ADD COLUMN     "minimum_m3" DECIMAL(10,3);

-- AlterTable
ALTER TABLE "lots" ADD COLUMN     "navire" TEXT,
ADD COLUMN     "numero_bl" TEXT,
ADD COLUMN     "numero_conteneur" TEXT,
ADD COLUMN     "transport" "ModeTransport" NOT NULL DEFAULT 'AERIEN';

-- CreateIndex
CREATE INDEX "colis_corridor_transport_idx" ON "colis"("corridor", "transport");

-- CreateIndex
CREATE INDEX "lots_corridor_transport_idx" ON "lots"("corridor", "transport");

-- AddForeignKey
ALTER TABLE "colis" ADD CONSTRAINT "colis_pricing_rule_id_fkey" FOREIGN KEY ("pricing_rule_id") REFERENCES "pricing_rules"("id") ON DELETE SET NULL ON UPDATE CASCADE;
