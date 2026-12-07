-- AlterTable
ALTER TABLE "corridor_profils" ADD COLUMN     "couverture" TEXT,
ADD COLUMN     "delai_aerien" TEXT,
ADD COLUMN     "delai_maritime" TEXT,
ADD COLUMN     "moyens_paiement" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- Pays couverts déjà affichés sur l'accueil, repris pour ne pas publier de page vide
UPDATE "corridor_profils" SET "couverture" = 'France · Belgique' WHERE "code" = 'EU' AND "couverture" IS NULL;
UPDATE "corridor_profils" SET "couverture" = 'Amérique du Nord' WHERE "code" IN ('US', 'CA') AND "couverture" IS NULL;
