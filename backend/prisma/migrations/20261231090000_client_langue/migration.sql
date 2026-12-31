-- Langue des documents et messages remis au client (français par défaut)
ALTER TABLE "clients" ADD COLUMN "langue" TEXT NOT NULL DEFAULT 'fr';
