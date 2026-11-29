-- --------------------------------------------------------
-- Migración: Receita de Controle Especial (Recetas no controladas)
--
-- Crea las tablas `recetas_especiais` y `receta_especial_counter`.
-- Documento nuevo y totalmente independiente de `recetas` (recetas
-- controladas) — ninguna tabla/endpoint existente se modifica. Sigue el
-- mismo patrón que `atestados` (tabla + counter para IDs secuenciales sin
-- race condition).
--
-- Ejecutar una vez en la base de producción (phpMyAdmin o consola).
-- Es idempotente: se puede correr de nuevo sin duplicar datos.
--
-- IMPORTANTE: si se corre por consola, usar charset utf8mb4 para no
-- corromper los acentos:
--   mysql --default-character-set=utf8mb4 -u USER -p DB < migration_recetas_especiais.sql
-- --------------------------------------------------------

SET NAMES utf8mb4;

-- --------------------------------------------------------
-- Tabla: recetas_especiais
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS recetas_especiais (
  id                       VARCHAR(30)   NOT NULL PRIMARY KEY,
  patient_id               CHAR(36)      NOT NULL,
  user_id                  CHAR(36)      NOT NULL,
  patient_address          TEXT          NULL,
  patient_phone            VARCHAR(40)   NULL,
  medication_name          VARCHAR(255)  NULL,
  medication_concentration VARCHAR(100)  NULL,
  medication_form          VARCHAR(100)  NULL,
  medication_quantity      VARCHAR(100)  NULL,
  medication_posology      TEXT          NULL,
  token                    VARCHAR(64)   NULL,
  access_code              VARCHAR(64)   NULL,
  validation_url           VARCHAR(255)  NULL,
  qr_content                TEXT          NULL,
  signed_at                VARCHAR(40)   NULL,
  created_at               DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_recetas_especiais_patient FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
  CONSTRAINT fk_recetas_especiais_user    FOREIGN KEY (user_id)    REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------
-- Tabla: receta_especial_counter  (IDs secuenciales sin race condition)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS receta_especial_counter (
  year INT  NOT NULL PRIMARY KEY,
  seq  INT  NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
