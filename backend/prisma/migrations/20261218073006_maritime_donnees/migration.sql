-- Section maritime des corridors : données de départ

-- Documents existants qui facturent du fret maritime : rangés dans la section maritime
UPDATE "corridor_devis" d SET "transport" = 'MARITIME'
WHERE EXISTS (SELECT 1 FROM "corridor_devis_lignes" l WHERE l."devis_id" = d."id" AND l."type" = 'MARITIME');
UPDATE "corridor_factures" f SET "transport" = 'MARITIME'
WHERE EXISTS (SELECT 1 FROM "corridor_facture_lignes" l WHERE l."facture_id" = f."id" AND l."type" = 'MARITIME');

-- Guinée : profil des documents maritimes (en USD), à compléter dans les Réglages
INSERT INTO "corridor_profils" ("code", "nom", "devise", "fuseau", "raison_sociale", "taux_tva", "libelle_taxe", "whatsapp", "updated_at")
VALUES ('GN', 'Chine - Guinée', 'USD', 'Africa/Conakry', 'DSL Air Cargo', 0, 'TVA', '+224628674895', NOW())
ON CONFLICT ("code") DO NOTHING;

-- Guinée : tarif maritime au m³ repris du prix publié sur le site (réglage prix_maritime_usd_m3)
INSERT INTO "corridor_tarifs" ("id", "corridor", "type", "prix", "effective_from", "is_active")
SELECT gen_random_uuid(), 'GN', 'MARITIME', (s."value")::text::numeric, NOW(), true
FROM "settings" s
WHERE s."key" = 'prix_maritime_usd_m3'
  AND jsonb_typeof(s."value"::jsonb) = 'number'
  AND NOT EXISTS (SELECT 1 FROM "corridor_tarifs" t WHERE t."corridor" = 'GN' AND t."type" = 'MARITIME');
