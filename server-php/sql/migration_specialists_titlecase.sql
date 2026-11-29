-- Normalizar especialistas existentes: reescribe nombres creados TODO en MAYÚSCULAS
-- a Title Case (Mayúscula inicial por palabra) para evitar descompaginar (ambos perfiles).
-- Idempotente: solo afecta filas cuyo nombre está completamente en mayúsculas.

SET NAMES utf8mb4;

DROP FUNCTION IF EXISTS to_title_case;
DELIMITER //
CREATE FUNCTION to_title_case(p VARCHAR(255)) RETURNS VARCHAR(255) DETERMINISTIC NO SQL
BEGIN
    DECLARE s VARCHAR(255) DEFAULT TRIM(p);
    DECLARE result VARCHAR(255) DEFAULT '';
    DECLARE word VARCHAR(255);
    DECLARE len INT;
    DECLARE i INT DEFAULT 1;
    DECLARE in_word BOOLEAN DEFAULT FALSE;
    DECLARE word_start INT DEFAULT 1;

    SET s = REPLACE(s, '  ', ' ');
    SET s = REPLACE(s, '  ', ' ');
    SET s = REPLACE(s, '  ', ' ');
    SET len = CHAR_LENGTH(s);

    WHILE i <= len DO
        IF SUBSTRING(s, i, 1) = ' ' THEN
            IF in_word THEN
                SET word = LOWER(SUBSTRING(s, word_start, i - word_start));
                SET result = CONCAT(result, UPPER(SUBSTRING(word, 1, 1)), SUBSTRING(word, 2), ' ');
                SET in_word = FALSE;
            END IF;
        ELSE
            IF NOT in_word THEN
                SET word_start = i;
                SET in_word = TRUE;
            END IF;
        END IF;
        SET i = i + 1;
    END WHILE;

    IF in_word THEN
        SET word = LOWER(SUBSTRING(s, word_start));
        SET result = CONCAT(result, UPPER(SUBSTRING(word, 1, 1)), SUBSTRING(word, 2));
    ELSE
        SET result = TRIM(TRAILING ' ' FROM result);
    END IF;

    RETURN result;
END//
DELIMITER ;

-- Solo reescribe si el nombre fue creado TODO en MAYÚSCULAS
UPDATE specialist_catalog
SET name = to_title_case(name)
WHERE name <> ''
  AND name = UPPER(name)
  AND name <> LOWER(name);

SELECT CONCAT('Actualizados: ', ROW_COUNT()) AS msg;
SELECT id, name, clinic_profile FROM specialist_catalog ORDER BY name;

DROP FUNCTION to_title_case;