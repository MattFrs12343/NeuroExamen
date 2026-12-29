-- Additive migration. Existing laudos keep their structure and their title.
SET @laudo_has_modalidade := (
    SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'laudos' AND COLUMN_NAME = 'modalidade'
);
SET @laudo_add_modalidade := IF(@laudo_has_modalidade = 0,
    'ALTER TABLE laudos ADD COLUMN modalidade ENUM(''estruturado'', ''livre'') NOT NULL DEFAULT ''estruturado''',
    'DO 0');
PREPARE laudo_modalidade_stmt FROM @laudo_add_modalidade;
EXECUTE laudo_modalidade_stmt;
DEALLOCATE PREPARE laudo_modalidade_stmt;
