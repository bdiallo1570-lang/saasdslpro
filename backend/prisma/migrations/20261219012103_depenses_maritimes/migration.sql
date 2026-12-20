-- CreateEnum
CREATE TYPE "CategorieDepenseMaritime" AS ENUM ('FRET_MARITIME', 'DEDOUANEMENT', 'TRANSPORT_PORT', 'MANUTENTION', 'STOCKAGE', 'DOCUMENTATION', 'DIVERS');

-- CreateTable
CREATE TABLE "corridor_depenses_maritimes" (
    "id" TEXT NOT NULL,
    "corridor" "CorridorCode" NOT NULL,
    "categorie" "CategorieDepenseMaritime" NOT NULL,
    "libelle" TEXT NOT NULL,
    "montant" DECIMAL(18,2) NOT NULL,
    "devise" TEXT NOT NULL,
    "montant_saisi" DECIMAL(18,2),
    "devise_saisie" TEXT,
    "date_depense" TIMESTAMP(3) NOT NULL,
    "beneficiaire" TEXT,
    "reference_recu" TEXT,
    "created_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "corridor_depenses_maritimes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "corridor_depenses_maritimes_corridor_date_depense_idx" ON "corridor_depenses_maritimes"("corridor", "date_depense");
