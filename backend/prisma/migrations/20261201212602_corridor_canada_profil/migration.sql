-- Profil de départ du corridor Canada (sans prix ni taxe : l'Admin complète dans l'application)
-- et nom de taxe adapté aux États-Unis.
INSERT INTO "corridor_profils" ("code", "nom", "devise", "fuseau", "raison_sociale", "taux_tva", "libelle_taxe", "updated_at")
VALUES ('CA', 'Chine - Canada', 'CAD', 'America/Toronto', 'DSL Air Cargo', 0, 'TPS/TVH', NOW())
ON CONFLICT ("code") DO NOTHING;

UPDATE "corridor_profils" SET "libelle_taxe" = 'Sales tax' WHERE "code" = 'US' AND "libelle_taxe" = 'TVA';
