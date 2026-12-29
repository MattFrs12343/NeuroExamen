-- --------------------------------------------------------
-- Migración: Prescrição de recetas_especiais sin límite de caracteres
--
-- El Dr. reportó que no podía escribir todo lo que necesitaba en los
-- campos de Prescrição — las columnas medication_concentration/form/
-- quantity eran VARCHAR(100) y medication_name era VARCHAR(255). El
-- frontend nunca tuvo un límite propio (ningún maxLength en los <Input>);
-- el límite real estaba en estas columnas, que MySQL trunca o rechaza
-- silenciosamente al superarse. Se amplían a TEXT, igual que ya es
-- medication_posology.
--
-- Idempotente: MODIFY COLUMN no falla si ya está en TEXT.
-- --------------------------------------------------------

SET NAMES utf8mb4;

ALTER TABLE recetas_especiais MODIFY COLUMN medication_name          TEXT NULL;
ALTER TABLE recetas_especiais MODIFY COLUMN medication_concentration TEXT NULL;
ALTER TABLE recetas_especiais MODIFY COLUMN medication_form          TEXT NULL;
ALTER TABLE recetas_especiais MODIFY COLUMN medication_quantity      TEXT NULL;
