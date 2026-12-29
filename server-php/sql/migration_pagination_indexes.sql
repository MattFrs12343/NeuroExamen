-- --------------------------------------------------------
-- Migración: índices para listados, filtros por paciente y paginación
--
-- Motivo: los listados ordenan por `created_at DESC` y filtran por
-- `patient_id`, fechas, estado o búsqueda de paciente. Sin índices
-- secundarios MySQL hace full table scan + filesort en cada consulta y,
-- con la paginación (LIMIT/OFFSET), el costo igual aparecía al contar y
-- ordenar toda la tabla.
--
-- Qué agrega:
--   * (patient_id, created_at) en cada tabla de documentos: cubre tanto el
--     historial de un paciente (?patientId=) como el orden por fecha.
--   * (created_at) para el listado general paginado.
--   * (date) en las tablas que filtran por fecha del documento.
--   * (status, created_at) en `orders`.
--   * (token) para la verificación pública (/api/verificar/{kind}/{token}).
--   * índices en las pivotes (`order_exams.exam_id`,
--     `encaminhamento_specialists.specialist_id`).
--   * `patients.name` / `patients.identity_card` para ORDER BY name y
--     búsqueda exacta por documento.
--
-- Es idempotente: verifica en information_schema si la tabla/columna existe
-- y si el índice ya está creado antes de ejecutar cada ALTER TABLE. Se puede
-- correr varias veces sin duplicar índices ni romper bases parciales.
--
-- IMPORTANTE: si se corre por consola, usar charset utf8mb4 (por acentos en
-- nombres de índices/tablas si se agregan a futuro; hoy son ASCII):
--   mysql --default-character-set=utf8mb4 -u USER -p DB < migration_pagination_indexes.sql
-- --------------------------------------------------------

SET NAMES utf8mb4;

-- patients: idx_patients_name
SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'patients') = 1
  AND (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'patients' AND INDEX_NAME = 'idx_patients_name') = 0,
  'ALTER TABLE `patients` ADD INDEX `idx_patients_name` (name)',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- patients: idx_patients_identity_card
SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'patients') = 1
  AND (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'patients' AND INDEX_NAME = 'idx_patients_identity_card') = 0,
  'ALTER TABLE `patients` ADD INDEX `idx_patients_identity_card` (identity_card)',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- orders: idx_orders_patient_created
SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders') = 1
  AND (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND INDEX_NAME = 'idx_orders_patient_created') = 0,
  'ALTER TABLE `orders` ADD INDEX `idx_orders_patient_created` (patient_id, created_at)',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- orders: idx_orders_created
SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders') = 1
  AND (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND INDEX_NAME = 'idx_orders_created') = 0,
  'ALTER TABLE `orders` ADD INDEX `idx_orders_created` (created_at)',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- orders: idx_orders_date
SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders') = 1
  AND (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND INDEX_NAME = 'idx_orders_date') = 0,
  'ALTER TABLE `orders` ADD INDEX `idx_orders_date` (date)',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- orders: idx_orders_status_created
SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders') = 1
  AND (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND INDEX_NAME = 'idx_orders_status_created') = 0,
  'ALTER TABLE `orders` ADD INDEX `idx_orders_status_created` (status, created_at)',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- orders: idx_orders_token
SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders') = 1
  AND (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND INDEX_NAME = 'idx_orders_token') = 0
  AND (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'token') = 1,
  'ALTER TABLE `orders` ADD INDEX `idx_orders_token` (token)',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- order_exams: idx_order_exams_exam
SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'order_exams') = 1
  AND (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'order_exams' AND INDEX_NAME = 'idx_order_exams_exam') = 0,
  'ALTER TABLE `order_exams` ADD INDEX `idx_order_exams_exam` (exam_id)',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- recetas: idx_recetas_patient_created
SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recetas') = 1
  AND (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recetas' AND INDEX_NAME = 'idx_recetas_patient_created') = 0,
  'ALTER TABLE `recetas` ADD INDEX `idx_recetas_patient_created` (patient_id, created_at)',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- recetas: idx_recetas_created
SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recetas') = 1
  AND (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recetas' AND INDEX_NAME = 'idx_recetas_created') = 0,
  'ALTER TABLE `recetas` ADD INDEX `idx_recetas_created` (created_at)',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- recetas: idx_recetas_date
SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recetas') = 1
  AND (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recetas' AND INDEX_NAME = 'idx_recetas_date') = 0,
  'ALTER TABLE `recetas` ADD INDEX `idx_recetas_date` (date)',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- recetas: idx_recetas_token
SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recetas') = 1
  AND (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recetas' AND INDEX_NAME = 'idx_recetas_token') = 0
  AND (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recetas' AND COLUMN_NAME = 'token') = 1,
  'ALTER TABLE `recetas` ADD INDEX `idx_recetas_token` (token)',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- laudos: idx_laudos_patient_created
SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'laudos') = 1
  AND (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'laudos' AND INDEX_NAME = 'idx_laudos_patient_created') = 0,
  'ALTER TABLE `laudos` ADD INDEX `idx_laudos_patient_created` (patient_id, created_at)',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- laudos: idx_laudos_created
SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'laudos') = 1
  AND (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'laudos' AND INDEX_NAME = 'idx_laudos_created') = 0,
  'ALTER TABLE `laudos` ADD INDEX `idx_laudos_created` (created_at)',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- laudos: idx_laudos_date
SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'laudos') = 1
  AND (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'laudos' AND INDEX_NAME = 'idx_laudos_date') = 0,
  'ALTER TABLE `laudos` ADD INDEX `idx_laudos_date` (date)',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- laudos: idx_laudos_token
SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'laudos') = 1
  AND (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'laudos' AND INDEX_NAME = 'idx_laudos_token') = 0
  AND (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'laudos' AND COLUMN_NAME = 'token') = 1,
  'ALTER TABLE `laudos` ADD INDEX `idx_laudos_token` (token)',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- atestados: idx_atestados_patient_created
SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'atestados') = 1
  AND (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'atestados' AND INDEX_NAME = 'idx_atestados_patient_created') = 0,
  'ALTER TABLE `atestados` ADD INDEX `idx_atestados_patient_created` (patient_id, created_at)',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- atestados: idx_atestados_created
SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'atestados') = 1
  AND (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'atestados' AND INDEX_NAME = 'idx_atestados_created') = 0,
  'ALTER TABLE `atestados` ADD INDEX `idx_atestados_created` (created_at)',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- atestados: idx_atestados_token
SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'atestados') = 1
  AND (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'atestados' AND INDEX_NAME = 'idx_atestados_token') = 0
  AND (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'atestados' AND COLUMN_NAME = 'token') = 1,
  'ALTER TABLE `atestados` ADD INDEX `idx_atestados_token` (token)',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- encaminhamentos: idx_encaminhamentos_patient_created
SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'encaminhamentos') = 1
  AND (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'encaminhamentos' AND INDEX_NAME = 'idx_encaminhamentos_patient_created') = 0,
  'ALTER TABLE `encaminhamentos` ADD INDEX `idx_encaminhamentos_patient_created` (patient_id, created_at)',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- encaminhamentos: idx_encaminhamentos_created
SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'encaminhamentos') = 1
  AND (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'encaminhamentos' AND INDEX_NAME = 'idx_encaminhamentos_created') = 0,
  'ALTER TABLE `encaminhamentos` ADD INDEX `idx_encaminhamentos_created` (created_at)',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- encaminhamentos: idx_encaminhamentos_date
SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'encaminhamentos') = 1
  AND (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'encaminhamentos' AND INDEX_NAME = 'idx_encaminhamentos_date') = 0,
  'ALTER TABLE `encaminhamentos` ADD INDEX `idx_encaminhamentos_date` (date)',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- encaminhamentos: idx_encaminhamentos_token
SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'encaminhamentos') = 1
  AND (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'encaminhamentos' AND INDEX_NAME = 'idx_encaminhamentos_token') = 0
  AND (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'encaminhamentos' AND COLUMN_NAME = 'token') = 1,
  'ALTER TABLE `encaminhamentos` ADD INDEX `idx_encaminhamentos_token` (token)',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- encaminhamento_specialists: idx_es_specialist
SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'encaminhamento_specialists') = 1
  AND (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'encaminhamento_specialists' AND INDEX_NAME = 'idx_es_specialist') = 0,
  'ALTER TABLE `encaminhamento_specialists` ADD INDEX `idx_es_specialist` (specialist_id)',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- encaminhamentos: idx_encaminhamentos_template_created
SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'encaminhamentos') = 1
  AND (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'encaminhamentos' AND INDEX_NAME = 'idx_encaminhamentos_template_created') = 0
  AND (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'encaminhamentos' AND COLUMN_NAME = 'template_id') = 1,
  'ALTER TABLE `encaminhamentos` ADD INDEX `idx_encaminhamentos_template_created` (template_id, created_at)',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- formula_leite: idx_formula_leite_patient_created
SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'formula_leite') = 1
  AND (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'formula_leite' AND INDEX_NAME = 'idx_formula_leite_patient_created') = 0,
  'ALTER TABLE `formula_leite` ADD INDEX `idx_formula_leite_patient_created` (patient_id, created_at)',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- formula_leite: idx_formula_leite_created
SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'formula_leite') = 1
  AND (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'formula_leite' AND INDEX_NAME = 'idx_formula_leite_created') = 0,
  'ALTER TABLE `formula_leite` ADD INDEX `idx_formula_leite_created` (created_at)',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- receituarios: idx_receituarios_patient_created
SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'receituarios') = 1
  AND (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'receituarios' AND INDEX_NAME = 'idx_receituarios_patient_created') = 0
  AND (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'receituarios' AND COLUMN_NAME = 'patient_id') = 1,
  'ALTER TABLE `receituarios` ADD INDEX `idx_receituarios_patient_created` (patient_id, created_at)',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- receituarios: idx_receituarios_created
SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'receituarios') = 1
  AND (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'receituarios' AND INDEX_NAME = 'idx_receituarios_created') = 0,
  'ALTER TABLE `receituarios` ADD INDEX `idx_receituarios_created` (created_at)',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- receituarios: idx_receituarios_date
SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'receituarios') = 1
  AND (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'receituarios' AND INDEX_NAME = 'idx_receituarios_date') = 0
  AND (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'receituarios' AND COLUMN_NAME = 'date') = 1,
  'ALTER TABLE `receituarios` ADD INDEX `idx_receituarios_date` (date)',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- receituarios: idx_receituarios_token
SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'receituarios') = 1
  AND (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'receituarios' AND INDEX_NAME = 'idx_receituarios_token') = 0
  AND (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'receituarios' AND COLUMN_NAME = 'token') = 1,
  'ALTER TABLE `receituarios` ADD INDEX `idx_receituarios_token` (token)',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- recetas_especiais: idx_recetas_especiais_patient_created
SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recetas_especiais') = 1
  AND (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recetas_especiais' AND INDEX_NAME = 'idx_recetas_especiais_patient_created') = 0,
  'ALTER TABLE `recetas_especiais` ADD INDEX `idx_recetas_especiais_patient_created` (patient_id, created_at)',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- recetas_especiais: idx_recetas_especiais_created
SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recetas_especiais') = 1
  AND (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recetas_especiais' AND INDEX_NAME = 'idx_recetas_especiais_created') = 0,
  'ALTER TABLE `recetas_especiais` ADD INDEX `idx_recetas_especiais_created` (created_at)',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- recetas_especiais: idx_recetas_especiais_token
SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recetas_especiais') = 1
  AND (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recetas_especiais' AND INDEX_NAME = 'idx_recetas_especiais_token') = 0
  AND (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recetas_especiais' AND COLUMN_NAME = 'token') = 1,
  'ALTER TABLE `recetas_especiais` ADD INDEX `idx_recetas_especiais_token` (token)',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Los índices nuevos quedan disponibles de inmediato; ANALYZE TABLE actualiza
-- las estadísticas del optimizador (opcional, no bloqueante en InnoDB).
-- ANALYZE TABLE patients, orders, order_exams, recetas, laudos, atestados,
--   encaminhamentos, encaminhamento_specialists, formula_leite, receituarios,
--   recetas_especiais;
