-- CreateEnum
CREATE TYPE "ModeTransport" AS ENUM ('AERIEN', 'MARITIME');

-- AlterEnum
ALTER TYPE "CorridorTarifType" ADD VALUE 'DEDOUANEMENT';

-- AlterEnum
ALTER TYPE "DevisLigneType" ADD VALUE 'DEDOUANEMENT';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "SequenceType" ADD VALUE 'DEVIS_GN';
ALTER TYPE "SequenceType" ADD VALUE 'FACTURE_GN';
ALTER TYPE "SequenceType" ADD VALUE 'RECU_GN';

-- AlterTable
ALTER TABLE "corridor_devis" ADD COLUMN     "transport" "ModeTransport" NOT NULL DEFAULT 'AERIEN';

-- AlterTable
ALTER TABLE "corridor_factures" ADD COLUMN     "transport" "ModeTransport" NOT NULL DEFAULT 'AERIEN';
