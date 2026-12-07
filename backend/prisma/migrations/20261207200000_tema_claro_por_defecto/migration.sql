-- El tema claro pasa a ser el predeterminado (HU-24).
ALTER TABLE "Profile" ALTER COLUMN "tema" SET DEFAULT 'claro';

-- Los perfiles existentes tenían "oscuro" porque era el valor por defecto: pasan a claro.
UPDATE "Profile" SET "tema" = 'claro' WHERE "tema" = 'oscuro';
