-- Livraison à domicile : forfait et transporteurs dans les Réglages de chaque corridor, et suivi de
-- chaque livraison (déblocage, départ, remise). Purement additif.
ALTER TABLE "corridor_profils" ADD COLUMN "frais_livraison" DECIMAL(18,2),
ADD COLUMN "transporteurs" TEXT[] DEFAULT ARRAY[]::TEXT[];

CREATE TABLE "livraisons_domicile" (
    "id" TEXT NOT NULL,
    "colis_id" TEXT NOT NULL,
    "corridor" "CorridorCode" NOT NULL,
    "transporteur" TEXT,
    "numero_suivi" TEXT,
    "adresse" TEXT,
    "frais" DECIMAL(18,2),
    "devise" "Currency",
    "debloquee_manuel" BOOLEAN NOT NULL DEFAULT false,
    "deblocage_motif" TEXT,
    "deblocage_par_id" TEXT,
    "deblocage_at" TIMESTAMP(3),
    "depart_at" TIMESTAMP(3),
    "depart_par_id" TEXT,
    "livre_at" TIMESTAMP(3),
    "livre_par_id" TEXT,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "livraisons_domicile_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "livraisons_domicile_colis_id_key" ON "livraisons_domicile"("colis_id");
CREATE INDEX "livraisons_domicile_corridor_idx" ON "livraisons_domicile"("corridor");
ALTER TABLE "livraisons_domicile" ADD CONSTRAINT "livraisons_domicile_colis_id_fkey" FOREIGN KEY ("colis_id") REFERENCES "colis"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
