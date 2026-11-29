-- --------------------------------------------------------
-- Migración: Pool de numerações ANVISA (SNCR) para Receita
-- de Controle Especial / Retenção (RCE/RET)
--
-- Crea las tablas `sncr_numero_pool` (bloques de numerações
-- obtenidos de ANVISA) y `sncr_pool_requests` (correlación del
-- round-trip OAuth2/OIDC con gov.br), y agrega la columna
-- `anvisa_numero` a `recetas_especiais` para guardar el número
-- real consumido del pool en cada receita.
--
-- Idempotente: se puede correr de nuevo sin duplicar datos.
--
--   mysql --default-character-set=utf8mb4 -u USER -p DB < migration_sncr_numeracao.sql
-- --------------------------------------------------------

SET NAMES utf8mb4;

-- --------------------------------------------------------
-- Tabla: sncr_numero_pool
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS sncr_numero_pool (
  id            INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  tipo          VARCHAR(10)  NOT NULL DEFAULT 'RCE',
  inicio        VARCHAR(40)  NOT NULL,
  fim           VARCHAR(40)  NOT NULL,
  prefixo       VARCHAR(40)  NOT NULL,
  start_num     BIGINT       NOT NULL,
  end_num       BIGINT       NOT NULL,
  digit_width   TINYINT      NOT NULL,
  used_count    INT          NOT NULL DEFAULT 0,
  fetched_by    CHAR(36)     NOT NULL,
  fetched_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  raw_response  TEXT         NULL,
  CONSTRAINT fk_sncr_pool_user FOREIGN KEY (fetched_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------
-- Tabla: sncr_pool_requests  (nonce del round-trip OAuth)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS sncr_pool_requests (
  req_id        CHAR(40)    NOT NULL PRIMARY KEY,
  user_id       CHAR(36)    NOT NULL,
  status        ENUM('pending','done','error') NOT NULL DEFAULT 'pending',
  error_message VARCHAR(255) NULL,
  created_at    DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at   DATETIME    NULL,
  CONSTRAINT fk_sncr_req_user FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------
-- Columna: recetas_especiais.anvisa_numero
-- --------------------------------------------------------
SET @db = DATABASE();

SET @sql = IF(
  (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = @db AND table_name = 'recetas_especiais' AND column_name = 'anvisa_numero') = 0,
  'ALTER TABLE recetas_especiais ADD COLUMN anvisa_numero VARCHAR(40) NULL AFTER id',
  'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
