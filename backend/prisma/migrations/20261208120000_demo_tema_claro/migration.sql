-- Las cuentas de demostración arrancan todas con el mismo diseño (tema claro). Cada usuario
-- puede elegir otro en su perfil (HU-24).
UPDATE "Profile" SET "tema" = 'claro'
WHERE "tema" = 'sol'
  AND "userId" IN (SELECT "id" FROM "User" WHERE "codigo" IN ('OP003', 'OP007', 'SUP003'));
