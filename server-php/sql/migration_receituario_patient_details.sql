-- --------------------------------------------------------
-- Migração: idade e endereço do paciente em receituários
--
-- Adiciona `patient_age` e `patient_address` a `receituarios` para o
-- novo layout de Receita Médica (Identificação do paciente: Nome, Idade,
-- Endereço), conforme especificação visual.
--
-- Idempotente: pode executar várias vezes sem erro.
-- --------------------------------------------------------

SET NAMES utf8mb4;

SET @has_age := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME   = 'receituarios'
    AND COLUMN_NAME  = 'patient_age'
);

SET @ddl := IF(@has_age = 0,
  'ALTER TABLE receituarios ADD COLUMN patient_age VARCHAR(20) NULL AFTER patient_name',
  'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has_address := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME   = 'receituarios'
    AND COLUMN_NAME  = 'patient_address'
);

SET @ddl := IF(@has_address = 0,
  'ALTER TABLE receituarios ADD COLUMN patient_address VARCHAR(255) NULL AFTER patient_age',
  'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
