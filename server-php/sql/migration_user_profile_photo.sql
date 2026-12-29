-- Existing users start with initials until they choose a profile photo.
SET @ddl := IF(
    EXISTS (
        SELECT 1 FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'users'
          AND COLUMN_NAME = 'profile_photo'
    ),
    'DO 0',
    'ALTER TABLE users ADD COLUMN profile_photo MEDIUMTEXT NULL'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
