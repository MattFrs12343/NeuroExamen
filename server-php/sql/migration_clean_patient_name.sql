-- Limpia caracteres de puntuación al inicio de nombres de pacientes.
-- Ejemplo: ':BENEDITO MORENO' -> 'BENEDITO MORENO'.
-- La función elimina espacios y caracteres que no sean letras al principio.
-- Los triggers la aplican automáticamente al guardar pacientes y los nombres
-- de paciente en laudos y receituarios. El barrido final corrige los datos
-- existentes y es idempotente.

SET NAMES utf8mb4;

DROP FUNCTION IF EXISTS clean_patient_name;
DELIMITER //
CREATE FUNCTION clean_patient_name(p VARCHAR(255)) RETURNS VARCHAR(255)
DETERMINISTIC NO SQL
BEGIN
    DECLARE s VARCHAR(255) DEFAULT TRIM(p);
    WHILE CHAR_LENGTH(s) > 0 AND s NOT REGEXP '^[[:alpha:]]' DO
        SET s = TRIM(SUBSTRING(s, 2));
    END WHILE;
    RETURN TRIM(s);
END//
DELIMITER ;

DROP TRIGGER IF EXISTS patients_bi_clean_name;
DROP TRIGGER IF EXISTS patients_bu_clean_name;
DROP TRIGGER IF EXISTS laudos_bi_clean_patient_name;
DROP TRIGGER IF EXISTS laudos_bu_clean_patient_name;
DROP TRIGGER IF EXISTS receituarios_bi_clean_patient_name;
DROP TRIGGER IF EXISTS receituarios_bu_clean_patient_name;

DELIMITER //
CREATE TRIGGER patients_bi_clean_name BEFORE INSERT ON patients
FOR EACH ROW SET NEW.name = clean_patient_name(NEW.name)//
CREATE TRIGGER patients_bu_clean_name BEFORE UPDATE ON patients
FOR EACH ROW SET NEW.name = clean_patient_name(NEW.name)//

CREATE TRIGGER laudos_bi_clean_patient_name BEFORE INSERT ON laudos
FOR EACH ROW SET NEW.patient_name = clean_patient_name(NEW.patient_name)//
CREATE TRIGGER laudos_bu_clean_patient_name BEFORE UPDATE ON laudos
FOR EACH ROW SET NEW.patient_name = clean_patient_name(NEW.patient_name)//

CREATE TRIGGER receituarios_bi_clean_patient_name BEFORE INSERT ON receituarios
FOR EACH ROW SET NEW.patient_name = clean_patient_name(NEW.patient_name)//
CREATE TRIGGER receituarios_bu_clean_patient_name BEFORE UPDATE ON receituarios
FOR EACH ROW SET NEW.patient_name = clean_patient_name(NEW.patient_name)//
DELIMITER ;

UPDATE patients
SET name = clean_patient_name(name)
WHERE name <> clean_patient_name(name);

UPDATE laudos
SET patient_name = clean_patient_name(patient_name)
WHERE patient_name IS NOT NULL AND patient_name <> clean_patient_name(patient_name);

UPDATE receituarios
SET patient_name = clean_patient_name(patient_name)
WHERE patient_name IS NOT NULL AND patient_name <> clean_patient_name(patient_name);
