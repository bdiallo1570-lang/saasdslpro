-- Corridor Chine → Canada (CAD) et nom de taxe paramétrable par corridor. Valeurs d'enum ajoutées
-- seules dans cette migration : PostgreSQL interdit de les utiliser dans la même transaction.
ALTER TYPE "Currency" ADD VALUE IF NOT EXISTS 'CAD';
ALTER TYPE "CorridorCode" ADD VALUE IF NOT EXISTS 'CA';
ALTER TYPE "SequenceType" ADD VALUE IF NOT EXISTS 'DEVIS_CA';
ALTER TYPE "SequenceType" ADD VALUE IF NOT EXISTS 'FACTURE_CA';
ALTER TYPE "SequenceType" ADD VALUE IF NOT EXISTS 'RECU_CA';

ALTER TABLE "corridor_profils" ADD COLUMN "libelle_taxe" TEXT NOT NULL DEFAULT 'TVA';
