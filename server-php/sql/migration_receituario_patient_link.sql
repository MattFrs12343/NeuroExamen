-- Future receituários may be linked explicitly to a registered patient.
-- Existing free-text documents retain their original data.
SET @receituario_has_patient := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'receituarios' AND COLUMN_NAME = 'patient_id'
);
SET @receituario_patient_sql := IF(@receituario_has_patient = 0,
  'ALTER TABLE receituarios ADD COLUMN patient_id CHAR(36) NULL, ADD CONSTRAINT fk_receituario_patient FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE SET NULL',
  'DO 0');
PREPARE receituario_patient_stmt FROM @receituario_patient_sql;
EXECUTE receituario_patient_stmt;
DEALLOCATE PREPARE receituario_patient_stmt;
