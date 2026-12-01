-- CreateTable
CREATE TABLE "corridor_facture_modifications" (
    "id" TEXT NOT NULL,
    "facture_id" TEXT NOT NULL,
    "motif" TEXT NOT NULL,
    "avant" JSONB NOT NULL,
    "apres" JSONB NOT NULL,
    "user_id" TEXT,
    "auteur" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "corridor_facture_modifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "corridor_facture_modifications_facture_id_created_at_idx" ON "corridor_facture_modifications"("facture_id", "created_at");

-- AddForeignKey
ALTER TABLE "corridor_facture_modifications" ADD CONSTRAINT "corridor_facture_modifications_facture_id_fkey" FOREIGN KEY ("facture_id") REFERENCES "corridor_factures"("id") ON DELETE CASCADE ON UPDATE CASCADE;
