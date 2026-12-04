-- Argent des corridors Europe, États-Unis, Canada : moyens de paiement (Interac, Zelle, mobile
-- money), dépenses de livraison à domicile, message WhatsApp d'arrivée. Valeurs d'énumération
-- seules (migration séparée : elles ne peuvent pas servir dans la même transaction).
ALTER TYPE "CorridorMethodePaiement" ADD VALUE IF NOT EXISTS 'INTERAC';
ALTER TYPE "CorridorMethodePaiement" ADD VALUE IF NOT EXISTS 'ZELLE';
ALTER TYPE "CorridorMethodePaiement" ADD VALUE IF NOT EXISTS 'MOBILE_MONEY';
ALTER TYPE "CategorieDepenseLot" ADD VALUE IF NOT EXISTS 'LIVRAISON_DOMICILE';
ALTER TYPE "WhatsAppMessageType" ADD VALUE IF NOT EXISTS 'ARRIVEE_CORRIDOR';
