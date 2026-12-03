-- Tarifs au kilo des corridors Europe, États-Unis et Canada repris dans la table des tarifs des
-- colis (la réception d'un colis pour ces destinations y lit son prix). Insertion seulement, pour
-- les tarifs déjà saisis dans les Réglages des corridors ; les suivants sont copiés à chaque
-- enregistrement (voir corridors.service.ts, setTarif). Aucune donnée existante n'est modifiée.
INSERT INTO "pricing_rules" ("id", "category_name", "label", "price_per_kg", "currency", "effective_from", "is_active", "created_at", "updated_at", "corridor")
SELECT
  md5(t."id" || clock_timestamp()::text),
  CASE t."type" WHEN 'AERIEN_STANDARD' THEN 'STANDARD'::"PricingCategory" ELSE 'RISQUE'::"PricingCategory" END,
  CASE t."type" WHEN 'AERIEN_STANDARD' THEN 'Colis standard' ELSE 'Colis à risque' END,
  t."prix",
  p."devise",
  t."effective_from",
  true,
  NOW(),
  NOW(),
  t."corridor"
FROM "corridor_tarifs" t
JOIN "corridor_profils" p ON p."code" = t."corridor"
WHERE t."is_active" = true
  AND t."type" IN ('AERIEN_STANDARD', 'AERIEN_SENSIBLE')
  AND NOT EXISTS (
    SELECT 1 FROM "pricing_rules" r
    WHERE r."corridor" = t."corridor"
      AND r."is_active" = true
      AND r."category_name" = CASE t."type" WHEN 'AERIEN_STANDARD' THEN 'STANDARD'::"PricingCategory" ELSE 'RISQUE'::"PricingCategory" END
  );
