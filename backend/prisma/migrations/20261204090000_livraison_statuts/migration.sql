-- Livraison à domicile (Europe, États-Unis, Canada) : statut « en livraison » des colis et message
-- WhatsApp de départ en livraison. Migration séparée : une valeur d'énumération ajoutée ne peut pas
-- servir dans la même transaction.
ALTER TYPE "ColisStatus" ADD VALUE IF NOT EXISTS 'EN_LIVRAISON' BEFORE 'LIVRE';
ALTER TYPE "WhatsAppMessageType" ADD VALUE IF NOT EXISTS 'DEPART_LIVRAISON';
