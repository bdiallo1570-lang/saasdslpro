-- Corridor Guinée (GN) : la valeur doit exister avant d'être utilisée comme valeur par défaut
-- (migration séparée : PostgreSQL n'accepte pas une valeur d'enum ajoutée dans la même transaction)
ALTER TYPE "CorridorCode" ADD VALUE IF NOT EXISTS 'GN' BEFORE 'EU';
