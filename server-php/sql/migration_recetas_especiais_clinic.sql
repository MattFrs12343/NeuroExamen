-- --------------------------------------------------------
-- Migração: clínica emissora em recetas_especiais
--
-- Adiciona clinic_name / clinic_address / clinic_phone / clinic_cnpj a
-- `recetas_especiais` para o novo cabeçalho membretado (logo + endereço da
-- clínica) da Receita de Controle Especial. O logo NÃO se guarda aqui: é
-- resolvido por nome da clínica a partir de server-php/assets/logo-*.png
-- (ver getOrderClinicLogoDataUri / api/clinic-logo).
--
-- Idempotente: pode executar várias vezes sem erro.
-- --------------------------------------------------------

SET NAMES utf8mb4;

SET @has_clinic_name := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME   = 'recetas_especiais'
    AND COLUMN_NAME  = 'clinic_name'
);
SET @ddl := IF(@has_clinic_name = 0,
  'ALTER TABLE recetas_especiais ADD COLUMN clinic_name VARCHAR(160) NULL AFTER patient_phone',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_clinic_address := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME   = 'recetas_especiais'
    AND COLUMN_NAME  = 'clinic_address'
);
SET @ddl := IF(@has_clinic_address = 0,
  'ALTER TABLE recetas_especiais ADD COLUMN clinic_address TEXT NULL AFTER clinic_name',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_clinic_phone := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME   = 'recetas_especiais'
    AND COLUMN_NAME  = 'clinic_phone'
);
SET @ddl := IF(@has_clinic_phone = 0,
  'ALTER TABLE recetas_especiais ADD COLUMN clinic_phone VARCHAR(60) NULL AFTER clinic_address',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_clinic_cnpj := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME   = 'recetas_especiais'
    AND COLUMN_NAME  = 'clinic_cnpj'
);
SET @ddl := IF(@has_clinic_cnpj = 0,
  'ALTER TABLE recetas_especiais ADD COLUMN clinic_cnpj VARCHAR(40) NULL AFTER clinic_phone',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
