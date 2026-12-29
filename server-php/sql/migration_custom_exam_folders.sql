-- Existing studies start in Sem Pasta. Deleting a folder only clears membership.
CREATE TABLE IF NOT EXISTS custom_exam_folders (
  id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  name VARCHAR(120) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

SET @folder_column_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'custom_exams' AND COLUMN_NAME = 'folder_id'
);
SET @folder_migration := IF(@folder_column_exists = 0,
  'ALTER TABLE custom_exams ADD COLUMN folder_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL, ADD CONSTRAINT fk_custom_exam_folder FOREIGN KEY (folder_id) REFERENCES custom_exam_folders(id) ON DELETE SET NULL',
  'DO 0');
PREPARE folder_migration_stmt FROM @folder_migration;
EXECUTE folder_migration_stmt;
DEALLOCATE PREPARE folder_migration_stmt;
