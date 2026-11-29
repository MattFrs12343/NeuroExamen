-- Normaliza todos los nombres de pacientes a MAYÚSCULAS.
-- Incluye el registro maestro (patients) y los campos de nombre libre
-- almacenados en documentos que no dependen de JOIN con patients.
-- Idempotente: UPPER() sobre texto ya en mayúsculas no lo modifica.

SET NAMES utf8mb4;

UPDATE patients
SET name = UPPER(TRIM(name))
WHERE name IS NOT NULL AND name <> '' AND name <> BINARY UPPER(TRIM(name));

UPDATE laudos
SET patient_name = UPPER(TRIM(patient_name))
WHERE patient_name IS NOT NULL AND patient_name <> '' AND patient_name <> BINARY UPPER(TRIM(patient_name));

UPDATE receituarios
SET patient_name = UPPER(TRIM(patient_name))
WHERE patient_name IS NOT NULL AND patient_name <> '' AND patient_name <> BINARY UPPER(TRIM(patient_name));
