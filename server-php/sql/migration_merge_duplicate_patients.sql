-- Fusiona pacientes duplicados y consolida todos sus documentos en un único registro.
--
-- Criterios aplicados en la auditoría previa (sin conflictos de CPF/edad/fecha de nacimiento):
--   1) mismo nombre normalizado (sin distinguir mayúsculas, acentos ni espacios repetidos);
--   2) misma clave de nombre tras quitar sufijos de convenio (- BENEFICIAR / - PARTICULAR)
--      y puntuación en los extremos;
--   3) mismos tokens de nombre reordenados o con/sin conectores (de/da/do/das/dos/e);
--   4) mismo CPF/IC de 11 dígitos aunque el nombre tenga una variante menor (RIAN/RYAN).
--
-- El paciente canónico conserva el ID existente; se completan datos faltantes desde
-- los duplicados cuando no hay conflicto. Los documentos vinculados se reasignan antes
-- de borrar los duplicados; también se vinculan los laudos/receituarios huérfanos que
-- coinciden de forma unívoca con alguno de los grupos fusionados.
--
-- Alcance auditado (2026-12-30): 93 grupos de fusión, 140 pacientes duplicados
-- eliminados y 14 pacientes canónicos completados con datos faltantes. Además se
-- vinculan 10 documentos huérfanos (6 laudos y 4 receituarios) que coinciden con
-- alguno de los grupos fusionados.
--
-- Compatible con MySQL 5.7 (sin CTE, window functions ni funciones de MySQL 8).
-- Uso: mysql --defaults-extra-file=... -D <base> < migration_merge_duplicate_patients.sql
-- No usar --force: las salvaguardas abortan la ejecución y la transacción se revierte.

SET NAMES utf8mb4;

DROP TEMPORARY TABLE IF EXISTS tmp_merge_patient_map;
DROP TEMPORARY TABLE IF EXISTS tmp_merge_guard;
DROP TEMPORARY TABLE IF EXISTS tmp_merge_meta;
DROP TEMPORARY TABLE IF EXISTS tmp_merge_doc_counts;
DROP TEMPORARY TABLE IF EXISTS tmp_merge_orphan_laudos;
DROP TEMPORARY TABLE IF EXISTS tmp_merge_orphan_receituarios;

CREATE TEMPORARY TABLE tmp_merge_patient_map (
  old_id CHAR(36) NOT NULL PRIMARY KEY,
  new_id CHAR(36) NOT NULL,
  KEY idx_tmp_merge_new (new_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

INSERT INTO tmp_merge_patient_map (old_id, new_id) VALUES
  ('4126fea1-81ca-4717-abab-ad4ae97b1dbd', '3cfbdf8a-5fe5-465d-b9b3-0208789cf473'),
  ('0883b978-cc55-426f-b22f-5b10820de1b5', '12b2f6f3-d96c-40ac-a42a-8c1e96b03166'),
  ('00cfaf7a-4ece-400c-ab5a-aaf516829847', '1b99dad5-93be-43ce-b542-847b23399701'),
  ('d3a1ba4c-8010-445e-ac9b-a95d9336e9e4', '1ac08c00-abf0-4c04-9e12-273aa2450e8f'),
  ('eaed8102-9d99-4651-b6c9-e448ce08aba3', '1ac08c00-abf0-4c04-9e12-273aa2450e8f'),
  ('6ad6b39c-aa7e-46c1-94bb-96f0e7def797', '8f5dd93c-d9d5-42e8-84ec-fd6c2e509e4c'),
  ('9509bb09-4e7c-46d4-8fca-0e5266845a4b', '3fe7aed0-9bb2-48ab-b0e8-52c652b5ee6b'),
  ('d7cbebcb-4757-4711-8db5-fb0a1164163c', '1a490f1a-fd1f-4c06-ae03-e783aa570038'),
  ('5ebd0300-d2a7-4348-a182-0178647d43d3', 'a4e9ebe6-5333-42a4-b695-dc0a05c2fb45'),
  ('5d8886b8-d6de-443e-8430-6a4d0e14d7c9', '0d191e62-0e0c-44b0-8d85-b2c8eb961d0f'),
  ('7885ccc7-30a7-4675-8976-402758273d30', '56b91925-981c-4986-b2d2-e476b8f12876'),
  ('5e3ed3fe-5ace-4c01-9c62-18f031c7321d', '4e268c77-af72-4e85-935f-c1186bda4e13'),
  ('e6b7ee1d-eac8-4957-90a6-4c02f622010f', '94ba5659-55d2-4e3d-81cf-047967a2285e'),
  ('b602d610-c4d2-4a6b-8ec4-4696df17cd57', '72bb4ce6-32c9-4b4d-b8b0-e7944927b508'),
  ('99473d10-0019-46d5-a2b1-b7f69c67328c', 'd8b0f1bf-a523-42a2-ad31-3db52458d1c3'),
  ('c70ce617-7bbb-4cfa-aafa-772e8e1150c9', '6295dc4e-2f87-4cb2-a144-1d2bfe6bd8e2'),
  ('c83aef52-1587-4a8e-87ee-c4eb0985be9a', '6295dc4e-2f87-4cb2-a144-1d2bfe6bd8e2'),
  ('f97ef78f-b8fc-4b6c-ad47-769dd8291df8', '94167860-f96c-4459-9e1f-4cec0bd2612a'),
  ('0b67d575-e8aa-4573-b5e4-e10aa77b2434', 'fa3885ba-f1a9-4b1e-990f-626e75a97140'),
  ('200bf987-bf93-4c2c-a87d-40f86a043754', '6fdb2cdc-06d0-410b-a676-69ef137f86aa'),
  ('858c75c8-2ecf-4990-8004-cf02444430ae', '5e47083f-d727-4360-94b0-835d3a0509b7'),
  ('11a34be6-8688-4c0e-a93b-90f3773dbcab', '756cf685-ec41-4a42-b400-b1b6dc741132'),
  ('660746f9-efd4-4f7b-bcea-c285b41c8e0e', '23fb856b-b6be-43dd-9071-be606f94af14'),
  ('d1a13f2b-1eca-4a9c-886a-192143539574', '09b6e4e4-9e02-4ac1-909f-52d5297f2c7b'),
  ('1dc63ab6-5ec4-48f8-a9ff-015740543e6c', '5192cccc-564f-4a92-bcf8-a6ced1b1633f'),
  ('59af5938-d058-424c-9418-80ec32094080', '3db3e0a9-b5b1-42e5-ad97-936bb8c84596'),
  ('9c038b74-405e-4857-afee-572fd4f674b9', '5a8311de-9d43-4f84-9aec-1552c23fc663'),
  ('c25ed38b-4d52-41b6-97d9-089f4f79418d', '150443a5-fff2-418d-985f-d0177fc1d4df'),
  ('e4e5dc91-03ff-45c6-88d1-27255f2c8e6b', '150443a5-fff2-418d-985f-d0177fc1d4df'),
  ('0754aad5-ceb7-41de-b411-ecde27b840a0', 'd2f027b9-59e0-4c9b-a7e9-70e2357478ee'),
  ('1ae71628-fa07-4574-b87b-013809c37ca0', 'ddcb3773-64c8-44c6-911f-60f2f133afe9'),
  ('611e513a-7dc1-4fac-94f1-ad9491e16744', 'd65c01e6-b02f-4b1d-9846-70fc00e7e43a'),
  ('5e43ba8e-e68b-428a-a43f-ff2711273979', 'a632a2b6-5fa0-49f1-bdba-d7c1d4c0b3c7'),
  ('1a62132b-1ecc-4526-b691-d1d826e4e0f0', '6d4233c2-b1a4-4cb9-893a-d04976e393ce'),
  ('9a11067a-d726-4855-8c39-3fa1cbbcabb2', '6d4233c2-b1a4-4cb9-893a-d04976e393ce'),
  ('fc659504-fe39-43b2-a64e-060f688b8fc9', 'aef0ff10-00db-4709-9e9c-f78d14b906a5'),
  ('bc8feccd-1be5-4848-911a-dcbedde310d5', 'fba3e6f4-c419-4ac4-ab55-2a017709d9c2'),
  ('6aba230c-689d-4a74-b7e9-8c4ced29c68e', '0ce1c97b-9561-42df-a466-a0000e93710f'),
  ('d5bf6076-0c48-4e2a-bd95-f06ac1c7fa42', '0da7c71a-2094-4a45-bce0-c91a8ab1c208'),
  ('ff2dbb2c-298c-4197-937c-c5f73d0d78b0', '0da7c71a-2094-4a45-bce0-c91a8ab1c208'),
  ('5737c1ac-a55d-4a00-b3ba-24ff340b75db', 'f2b5eabd-24d7-48db-86d1-e4ecc1a93a62'),
  ('410771a6-5254-468f-9ac0-6152879d2d4b', '34425e80-6d5e-4a06-b40a-66797f137a2c'),
  ('fde6dead-c04e-4060-a7c4-bcdef5d53789', '34425e80-6d5e-4a06-b40a-66797f137a2c'),
  ('6bb2f240-02fe-4a74-a726-300193ef0bf9', '63e70cfa-3159-4af4-a955-b999c9b5bc3a'),
  ('2b133e45-0b95-4eb3-85b2-13c5ffbcae74', 'a397004a-5696-4e81-9547-6c1e8c35bd51'),
  ('3cf1706a-fedf-4b61-8c6c-17b46d6a7f29', '226d7d8d-d0d0-4cd6-ab72-4512e6386658'),
  ('68989bd1-961a-4562-aca9-0ea0cb26a29f', '226d7d8d-d0d0-4cd6-ab72-4512e6386658'),
  ('6d953da3-854b-45d2-9f4b-ba2ef29621ee', '226d7d8d-d0d0-4cd6-ab72-4512e6386658'),
  ('83fe53a3-4e0c-43da-ac45-b0db0e154123', '226d7d8d-d0d0-4cd6-ab72-4512e6386658'),
  ('9981bbcf-0f82-48a7-bb0f-210df56b819d', '226d7d8d-d0d0-4cd6-ab72-4512e6386658'),
  ('9fd95212-0742-4c8f-9677-1e2b90d1fff2', '226d7d8d-d0d0-4cd6-ab72-4512e6386658'),
  ('b59ac291-48a0-41e0-9014-2af3ad8c40a7', '226d7d8d-d0d0-4cd6-ab72-4512e6386658'),
  ('c52af2f5-6b50-40e3-b0ac-134f9d9549e4', '226d7d8d-d0d0-4cd6-ab72-4512e6386658'),
  ('ce5943fc-7a5f-4edc-9633-ce4f2505b956', '226d7d8d-d0d0-4cd6-ab72-4512e6386658'),
  ('066d7fd9-0d00-4930-a192-1258691b4861', '25fec2a9-a5c8-4164-9c11-07a643a76607'),
  ('b6b50ce5-b228-43a9-b701-5cc93fbcc767', 'ca8f5b7c-a61d-4570-ba0e-ff4075e6db4a'),
  ('c089b030-627f-428e-8084-a097ab46092d', '12804415-bbf0-4d37-b0eb-956b30f9e4ad'),
  ('6b5f3b67-9230-4b16-b464-45a322506b30', '141210fc-ab83-4f4c-b0bf-745814d23e19'),
  ('b7a4a6f9-998b-47bb-9e71-5092e155ac86', '2e060697-065f-43ae-937a-20df23d2061e'),
  ('f383de5c-bb97-49e1-bd22-1262c97210b1', 'a140a59c-56a8-4299-9433-e6d3b03f1b5e'),
  ('7ce4d659-9ef8-4497-bc84-1ceccef6b322', '9a90c7dd-8e7f-4683-b486-21cc14040e01'),
  ('2403ae47-8c1a-431a-b1d1-9097ee8ef13f', '0fcbd36d-a0e0-448a-b45a-5be2af184f7d'),
  ('7845cce2-b8d9-488b-8d8c-44333808f0bf', '933ea921-9dba-46d0-bfba-322b452d5af6'),
  ('1f05fd5c-bea7-4e58-99e5-37d17e285455', 'f647894e-b86e-48a1-957d-5ba4be15cf6a'),
  ('8c588a60-7371-43bf-a164-e9024faf72b5', 'f647894e-b86e-48a1-957d-5ba4be15cf6a'),
  ('92cbbdba-5ead-4d5e-8dfc-2c9c8c6a32cd', '3c0a2b9e-0713-4a53-acd8-96f94d04d3f9'),
  ('e17a540c-aaf8-46cc-82b5-08169f7677c2', '969126a5-6b3e-4e3a-982e-aca1ee9420f9'),
  ('e1b42255-866b-411a-9566-ef0981299bd6', '969126a5-6b3e-4e3a-982e-aca1ee9420f9'),
  ('1d16a363-e15f-4d48-94a9-caac59151291', '1300bb45-f921-43b6-8817-fc90825ddd1b'),
  ('f52797f2-71b6-43ba-aa26-036be8baaa30', '83bcd8c4-5d50-48da-a614-d0a0938b4a71'),
  ('3b6224ae-28db-4037-9bf7-fff0b070c3c2', '4d9ca0c0-c378-4168-b9c2-20c07c32da90'),
  ('4d076801-c585-4659-95e3-4058d859a577', '4d9ca0c0-c378-4168-b9c2-20c07c32da90'),
  ('384fd08c-cfa6-4f90-880d-3a79871dd383', '4fba13b2-8f73-4b36-815e-6b8251976e09'),
  ('fa9fb89a-613c-4b4d-8ec7-70cec25a19e2', '3d4e348d-c76c-4b3b-9fda-21313b7682d7'),
  ('902bc324-77a9-4699-aeb3-634efb77b8b3', '1191f730-8502-4263-b1c8-f4eaa44d7d9d'),
  ('d84cc023-29c6-42fa-b791-de20ca1cbc7e', '5b06e9a8-79a5-4d5b-abd4-6460fb72d679'),
  ('36c50ce4-818d-4263-814e-13a312904b2f', '03611b1a-ca5b-4f1c-bdd0-8f4e94a78983'),
  ('e075f19f-c72d-4112-aaab-5cd2a2064e9d', '3044ee64-d523-4852-8c14-ae32b05a892b'),
  ('6559d112-09f1-4645-8e18-cbfaea56c173', '635e7509-2c4f-4b75-9392-8f3afc5aa317'),
  ('716d1171-df10-4607-b0d8-9bf386f2ada7', 'df69e2b6-8f12-4ed1-b7cb-d5704deb4dc9'),
  ('125447aa-0446-4d1a-abfc-31bfc02e0663', 'fcfca134-ec4d-4f72-915a-1d0efbd82566'),
  ('6f6fba99-2f53-48f8-ba8d-83a4486ff1f2', '3f73bccb-22e5-4887-aab7-48ea00ec424f'),
  ('c6a9abc2-8220-4d3b-b832-6f84f4d9ee41', '3f73bccb-22e5-4887-aab7-48ea00ec424f'),
  ('f93a411d-12c4-4222-adbf-e5d0a8160da9', '3f73bccb-22e5-4887-aab7-48ea00ec424f'),
  ('ece13db4-d8b8-4849-bd11-8a60dcd293c5', '3f73bccb-22e5-4887-aab7-48ea00ec424f'),
  ('2e405d0d-096d-4c66-9a4a-c1b0a8cdb9c2', '32516488-984a-4ef9-ba47-278337de0a36'),
  ('355ec94b-42b6-472c-bfbd-ab5f15afaaf0', '32516488-984a-4ef9-ba47-278337de0a36'),
  ('6d00a45b-8683-46c8-a6f3-8d07338b2912', '32516488-984a-4ef9-ba47-278337de0a36'),
  ('86143c85-20dd-43a0-a3e4-ff854365e378', '32516488-984a-4ef9-ba47-278337de0a36'),
  ('93ac9262-fd34-4b07-8494-ddb0c027ff72', '32516488-984a-4ef9-ba47-278337de0a36'),
  ('975dbd34-724f-4c7d-885c-e3010ad63a46', '32516488-984a-4ef9-ba47-278337de0a36'),
  ('b7964c98-c073-4ff5-9fd3-d1dadd24279e', '32516488-984a-4ef9-ba47-278337de0a36'),
  ('bbda57b0-f323-454b-a5f9-f4b3536bb6d5', '32516488-984a-4ef9-ba47-278337de0a36'),
  ('c8e4ef8d-4fdf-4ff8-8efc-f33222262c63', '32516488-984a-4ef9-ba47-278337de0a36'),
  ('0b180923-9e7f-4528-9541-41a8f000b5dc', '0384ab72-89f4-4825-9bb9-15beae984226'),
  ('97efbded-8aa6-4a53-b28e-5bcce1bbf991', '0384ab72-89f4-4825-9bb9-15beae984226'),
  ('41070143-56bf-422e-a41b-ed605cb52c3f', '20f59ab7-f929-4328-8cce-bfe46d014082'),
  ('5a9f9499-e81b-40c8-921b-b25ffc89d141', '8e30d48f-e807-4014-a7f5-4bf39ad50ae2'),
  ('96fbb606-af4b-4c1e-b2b2-421e77e0550e', '2bc22433-fa4f-40cd-af0d-03f7e63a9019'),
  ('6dc96abf-7f36-491c-b3ed-59708cc226d0', '0d12de5c-c4c4-4995-b2da-3fe271ffd398'),
  ('d92038a8-3f87-49c3-99ca-5f35a4b756f4', '0d12de5c-c4c4-4995-b2da-3fe271ffd398'),
  ('e4c4d69a-2ec4-4424-bdc3-cd32e17865f9', '11d93f95-356b-4100-b8a5-00b639a40646'),
  ('e42a3cf4-5246-4983-afb5-a41ad927c1c5', '11d93f95-356b-4100-b8a5-00b639a40646'),
  ('4bb30f5d-ca47-4b3e-9444-7deca4174dff', '3ada1080-5910-4608-bde5-53a1ea0f1a31'),
  ('86ab980c-b215-45ea-8f29-35fe97e0ebc2', '3ada1080-5910-4608-bde5-53a1ea0f1a31'),
  ('a012d2d4-8f59-48ae-b935-77013352362e', '3ada1080-5910-4608-bde5-53a1ea0f1a31'),
  ('ae40f42a-1b90-4398-b9e4-bfd4b9101144', '3ada1080-5910-4608-bde5-53a1ea0f1a31'),
  ('e219d995-deb7-47e8-9ae9-cde7e6ec47ec', '3ada1080-5910-4608-bde5-53a1ea0f1a31'),
  ('4516047a-42af-4ccd-b875-8d86ed513790', 'df0f2e27-f660-4b94-abe7-2351a8aa7f02'),
  ('56c7905e-6831-40a0-ac3e-d96de9ecdac0', 'df0f2e27-f660-4b94-abe7-2351a8aa7f02'),
  ('5d1b4b2a-8ba3-421f-b3e4-6541950cdf57', 'df0f2e27-f660-4b94-abe7-2351a8aa7f02'),
  ('b6721179-dd1d-403b-8b38-7ad44c92c924', 'df0f2e27-f660-4b94-abe7-2351a8aa7f02'),
  ('1589cc80-7990-4e15-ac3d-83782bc443a5', '832414f6-cad4-463c-bf59-e85fea7862e1'),
  ('672e1c8a-7dfd-4e22-b0db-a916278806ba', '832414f6-cad4-463c-bf59-e85fea7862e1'),
  ('9a7765b8-f6d7-4583-844e-d0057c423a5a', '832414f6-cad4-463c-bf59-e85fea7862e1'),
  ('beeb6bf0-8d2a-4c74-bc41-5b8ba25c7b7c', '832414f6-cad4-463c-bf59-e85fea7862e1'),
  ('c22f1c63-970d-451c-a77f-0e263d58cbea', '832414f6-cad4-463c-bf59-e85fea7862e1'),
  ('ba73e784-8287-4d6f-8027-a10b8fd501bb', '832414f6-cad4-463c-bf59-e85fea7862e1'),
  ('fb351da5-8e58-405a-b214-cfb6b91a8601', '8520841c-6430-4f41-b8e9-adee29daa883'),
  ('33eb9067-67cd-4de7-aceb-a27fa3d3b711', '727e9928-c408-4d78-8a5a-7b81be3d5a52'),
  ('1bf0eae4-9d1a-4465-acbb-eb069244e6e7', '0a6621c9-2008-4e94-97e4-e47ce97ef554'),
  ('90ed33cd-4062-4f39-9768-b6466db1df19', '8e8f50d0-eb39-4d98-960c-f9af7f582743'),
  ('75d186b4-37ff-4846-9c78-2e7e196b3f62', 'fb5cee89-9b46-4cd5-a0c9-bba6fcfa06d4'),
  ('d707bb9d-7aca-4a2d-8fd5-2c007e8c85a0', 'f2ad928d-18ab-49f4-a8af-8d18210139ef'),
  ('fc3c2ed5-697c-40df-a13f-3c761a8d680c', '140fcaa6-8eac-4b01-8831-2d9e0b14231b'),
  ('1c1d5fd0-cf63-4dfb-87ff-2b6180cdee9f', '151b7de5-d9dc-46e3-9c0e-f6e2ba3c2a6f'),
  ('2cc5850f-6f1b-43b2-a1be-0f7648860781', '2492bcb4-a44b-42f1-ba02-42377b89d603'),
  ('6807011d-c468-409a-b3cc-9a333717a919', '2492bcb4-a44b-42f1-ba02-42377b89d603'),
  ('f5696b18-4e1f-479b-a051-7449fdce5325', '2492bcb4-a44b-42f1-ba02-42377b89d603'),
  ('a3302de5-aabc-4e3f-aa6a-d5d2acb7041e', '67ef0723-d8ac-4cd8-953b-4873a72cbf8b'),
  ('97550362-8ba0-41ab-b374-fcabdee8abe6', '71d87e24-f9a6-4a90-9b8a-b2dfab8b02a5'),
  ('5a2bad8c-192f-4a74-9753-351b59d687b6', 'b1f6bc89-68c5-456f-89a3-f154539d8da9'),
  ('6392832d-9fa4-4f7b-aa48-34a8f963142d', 'b1f6bc89-68c5-456f-89a3-f154539d8da9'),
  ('4c31d298-2c9a-4513-a989-0f6118d80a33', '62514549-fcc9-48f5-aaf0-c8b1e6d8abba'),
  ('93c81ccd-22dc-4767-a759-277ea9e07ecf', 'd057bb4a-2848-4220-840e-f7e6bce506af'),
  ('80835817-f8f0-4d4b-b721-33d614bdfa20', '13ab979c-0c15-450e-ba5d-e3ccf3d698ee'),
  ('d14d6216-fb1a-435d-bfbc-5027f76735a9', '13ab979c-0c15-450e-ba5d-e3ccf3d698ee'),
  ('ff9fd3f1-11ee-44d7-b65e-79d89a438430', '907121a8-bcfc-4d66-9a5d-7913cc0fc500'),
  ('606ca302-8d79-49e9-b4e2-9e036c2a68b3', '5128a5b7-0660-4b4e-896a-36ff29be1425'),
  ('7800f037-dba6-44c1-afd6-00cca516c277', '59f4550d-7755-49ac-9339-0ac801dab414');

CREATE TEMPORARY TABLE tmp_merge_guard (ok TINYINT NOT NULL PRIMARY KEY) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
INSERT INTO tmp_merge_guard VALUES (1);

CREATE TEMPORARY TABLE tmp_merge_meta (k VARCHAR(40) NOT NULL PRIMARY KEY, v BIGINT NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
INSERT INTO tmp_merge_meta (k, v)
SELECT 'patients_before', COUNT(*) FROM patients;

CREATE TEMPORARY TABLE tmp_merge_doc_counts (tbl VARCHAR(40) NOT NULL PRIMARY KEY, before_count BIGINT NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
INSERT INTO tmp_merge_doc_counts (tbl, before_count) SELECT 'orders', COUNT(*) FROM `orders`;
INSERT INTO tmp_merge_doc_counts (tbl, before_count) SELECT 'recetas', COUNT(*) FROM `recetas`;
INSERT INTO tmp_merge_doc_counts (tbl, before_count) SELECT 'recetas_especiais', COUNT(*) FROM `recetas_especiais`;
INSERT INTO tmp_merge_doc_counts (tbl, before_count) SELECT 'encaminhamentos', COUNT(*) FROM `encaminhamentos`;
INSERT INTO tmp_merge_doc_counts (tbl, before_count) SELECT 'atestados', COUNT(*) FROM `atestados`;
INSERT INTO tmp_merge_doc_counts (tbl, before_count) SELECT 'formula_leite', COUNT(*) FROM `formula_leite`;
INSERT INTO tmp_merge_doc_counts (tbl, before_count) SELECT 'laudos', COUNT(*) FROM `laudos`;
INSERT INTO tmp_merge_doc_counts (tbl, before_count) SELECT 'receituarios', COUNT(*) FROM `receituarios`;

CREATE TEMPORARY TABLE tmp_merge_orphan_laudos (doc_id VARCHAR(30) NOT NULL PRIMARY KEY, patient_id CHAR(36) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
INSERT INTO tmp_merge_orphan_laudos (doc_id, patient_id) VALUES
  ('LAU-2026-0042', '6d4233c2-b1a4-4cb9-893a-d04976e393ce'),
  ('LAU-2026-0058', 'f2b5eabd-24d7-48db-86d1-e4ecc1a93a62'),
  ('LAU-2026-0043', '141210fc-ab83-4f4c-b0bf-745814d23e19'),
  ('LAU-2026-0044', '141210fc-ab83-4f4c-b0bf-745814d23e19'),
  ('LAU-2026-0045', '141210fc-ab83-4f4c-b0bf-745814d23e19'),
  ('LAU-2026-0046', '141210fc-ab83-4f4c-b0bf-745814d23e19');

CREATE TEMPORARY TABLE tmp_merge_orphan_receituarios (doc_id VARCHAR(30) NOT NULL PRIMARY KEY, patient_id CHAR(36) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
INSERT INTO tmp_merge_orphan_receituarios (doc_id, patient_id) VALUES
  ('RCT-2026-0206', 'd65c01e6-b02f-4b1d-9846-70fc00e7e43a'),
  ('RCT-2026-0185', '9a90c7dd-8e7f-4683-b486-21cc14040e01'),
  ('RCT-2026-0069', '0fcbd36d-a0e0-448a-b45a-5be2af184f7d'),
  ('RCT-2026-0110', '969126a5-6b3e-4e3a-982e-aca1ee9420f9');

START TRANSACTION;

-- Salvaguardas: todos los IDs del mapping deben existir y ser distintos entre sí.
INSERT INTO tmp_merge_guard (ok)
SELECT 1 FROM tmp_merge_patient_map m
LEFT JOIN patients p ON p.id = m.old_id
WHERE p.id IS NULL OR m.old_id = m.new_id LIMIT 1;
INSERT INTO tmp_merge_guard (ok)
SELECT 1 FROM tmp_merge_patient_map m
LEFT JOIN patients p ON p.id = m.new_id
WHERE p.id IS NULL LIMIT 1;

-- Bloquea las filas de los pacientes duplicados para impedir que se creen documentos
-- nuevos apuntando a ellos entre la reasignación y el borrado (evita cascadas inesperadas).
SELECT p.id
FROM patients p
JOIN tmp_merge_patient_map m ON m.old_id = p.id
ORDER BY p.id
FOR UPDATE;

-- 1) Completar datos faltantes del paciente canónico (sin sobrescribir datos existentes).
-- BERNARDO CAMARA COSTA (94167860-f96c-4459-9e1f-4cec0bd2612a)
UPDATE patients SET
  `origin` = 'neuroisbe'
WHERE id = '94167860-f96c-4459-9e1f-4cec0bd2612a';
-- DAVI LUCCA ALMEIDA DUARTE (5192cccc-564f-4a92-bcf8-a6ced1b1633f)
UPDATE patients SET
  `origin` = 'neuromobius'
WHERE id = '5192cccc-564f-4a92-bcf8-a6ced1b1633f';
-- FREDERICO XAVIER BATISTA (aef0ff10-00db-4709-9e9c-f78d14b906a5)
UPDATE patients SET
  `origin` = 'neuroisbe'
WHERE id = 'aef0ff10-00db-4709-9e9c-f78d14b906a5';
-- JOAO FELIPE CARIA ROSA (ca8f5b7c-a61d-4570-ba0e-ff4075e6db4a)
UPDATE patients SET
  `origin` = 'neuromobius'
WHERE id = 'ca8f5b7c-a61d-4570-ba0e-ff4075e6db4a';
-- Joao Vitor Rosa Alves (141210fc-ab83-4f4c-b0bf-745814d23e19)
UPDATE patients SET
  `origin` = 'neuroisbe'
WHERE id = '141210fc-ab83-4f4c-b0bf-745814d23e19';
-- JUAN  MARCELO  CABELLO MERIDA (9a90c7dd-8e7f-4683-b486-21cc14040e01)
UPDATE patients SET
  `name` = 'JUAN MARCELO CABELLO MERIDA'
WHERE id = '9a90c7dd-8e7f-4683-b486-21cc14040e01';
-- LARA FERNANDA MÉLO DE SANTANA (933ea921-9dba-46d0-bfba-322b452d5af6)
UPDATE patients SET
  `origin` = 'neuroisbe'
WHERE id = '933ea921-9dba-46d0-bfba-322b452d5af6';
-- MANUELA MORALES LEITE (4fba13b2-8f73-4b36-815e-6b8251976e09)
UPDATE patients SET
  `origin` = 'neuromobius'
WHERE id = '4fba13b2-8f73-4b36-815e-6b8251976e09';
-- MELISSA MONIQUE BARBOSA (3f73bccb-22e5-4887-aab7-48ea00ec424f)
UPDATE patients SET
  `origin` = 'neuromobius'
WHERE id = '3f73bccb-22e5-4887-aab7-48ea00ec424f';
-- NEIVA CAMARGO SOARES (8e30d48f-e807-4014-a7f5-4bf39ad50ae2)
UPDATE patients SET
  `origin` = 'neuromobius'
WHERE id = '8e30d48f-e807-4014-a7f5-4bf39ad50ae2';
-- RONNI ROBERTE MAMEDE BEZERRA (727e9928-c408-4d78-8a5a-7b81be3d5a52)
UPDATE patients SET
  `origin` = 'neuroisbe'
WHERE id = '727e9928-c408-4d78-8a5a-7b81be3d5a52';
-- SUELI RAMOS LEITE (b1f6bc89-68c5-456f-89a3-f154539d8da9)
UPDATE patients SET
  `identity_card` = '05235222822'
WHERE id = 'b1f6bc89-68c5-456f-89a3-f154539d8da9';
-- TERESINHA ELIZIE DE MORAIS LIMA (d057bb4a-2848-4220-840e-f7e6bce506af)
UPDATE patients SET
  `origin` = 'neuroisbe'
WHERE id = 'd057bb4a-2848-4220-840e-f7e6bce506af';
-- THEO WILLIAM SANTANA SANTOS (13ab979c-0c15-450e-ba5d-e3ccf3d698ee)
UPDATE patients SET
  `origin` = 'neuromobius'
WHERE id = '13ab979c-0c15-450e-ba5d-e3ccf3d698ee';

-- 2) Reasignar todos los documentos existentes de los duplicados al canónico.
UPDATE `orders` o
JOIN tmp_merge_patient_map m ON m.old_id = o.patient_id
SET o.patient_id = m.new_id;
UPDATE `recetas` r
JOIN tmp_merge_patient_map m ON m.old_id = r.patient_id
SET r.patient_id = m.new_id;
UPDATE `recetas_especiais` re
JOIN tmp_merge_patient_map m ON m.old_id = re.patient_id
SET re.patient_id = m.new_id;
UPDATE `encaminhamentos` e
JOIN tmp_merge_patient_map m ON m.old_id = e.patient_id
SET e.patient_id = m.new_id;
UPDATE `atestados` a
JOIN tmp_merge_patient_map m ON m.old_id = a.patient_id
SET a.patient_id = m.new_id;
UPDATE `formula_leite` f
JOIN tmp_merge_patient_map m ON m.old_id = f.patient_id
SET f.patient_id = m.new_id;
UPDATE `laudos` l
JOIN tmp_merge_patient_map m ON m.old_id = l.patient_id
SET l.patient_id = m.new_id;
UPDATE `receituarios` rc
JOIN tmp_merge_patient_map m ON m.old_id = rc.patient_id
SET rc.patient_id = m.new_id;

-- 3) Vincular documentos huérfanos que coinciden con los grupos fusionados.
UPDATE laudos l
JOIN tmp_merge_orphan_laudos o ON o.doc_id = l.id
SET l.patient_id = o.patient_id
WHERE l.patient_id IS NULL;
UPDATE receituarios rc
JOIN tmp_merge_orphan_receituarios o ON o.doc_id = rc.id
SET rc.patient_id = o.patient_id
WHERE rc.patient_id IS NULL;

-- Salvaguarda: ningún documento puede seguir apuntando a un ID duplicado antes de borrarlo.
INSERT INTO tmp_merge_guard (ok)
SELECT 1 FROM `orders` x JOIN tmp_merge_patient_map m ON m.old_id = x.patient_id LIMIT 1;
INSERT INTO tmp_merge_guard (ok)
SELECT 1 FROM `recetas` x JOIN tmp_merge_patient_map m ON m.old_id = x.patient_id LIMIT 1;
INSERT INTO tmp_merge_guard (ok)
SELECT 1 FROM `recetas_especiais` x JOIN tmp_merge_patient_map m ON m.old_id = x.patient_id LIMIT 1;
INSERT INTO tmp_merge_guard (ok)
SELECT 1 FROM `encaminhamentos` x JOIN tmp_merge_patient_map m ON m.old_id = x.patient_id LIMIT 1;
INSERT INTO tmp_merge_guard (ok)
SELECT 1 FROM `atestados` x JOIN tmp_merge_patient_map m ON m.old_id = x.patient_id LIMIT 1;
INSERT INTO tmp_merge_guard (ok)
SELECT 1 FROM `formula_leite` x JOIN tmp_merge_patient_map m ON m.old_id = x.patient_id LIMIT 1;
INSERT INTO tmp_merge_guard (ok)
SELECT 1 FROM `laudos` x JOIN tmp_merge_patient_map m ON m.old_id = x.patient_id LIMIT 1;
INSERT INTO tmp_merge_guard (ok)
SELECT 1 FROM `receituarios` x JOIN tmp_merge_patient_map m ON m.old_id = x.patient_id LIMIT 1;

-- 4) Borrar únicamente los pacientes duplicados ya consolidados.
DELETE p FROM patients p JOIN tmp_merge_patient_map m ON m.old_id = p.id;

-- Salvaguardas finales: duplicados eliminados, total de pacientes y documentos intactos.
INSERT INTO tmp_merge_guard (ok)
SELECT 1 FROM patients p JOIN tmp_merge_patient_map m ON m.old_id = p.id LIMIT 1;
INSERT INTO tmp_merge_guard (ok)
SELECT 1 FROM tmp_merge_meta
WHERE k = 'patients_before' AND v <> (SELECT COUNT(*) FROM patients) + (SELECT COUNT(*) FROM tmp_merge_patient_map);
INSERT INTO tmp_merge_guard (ok)
SELECT 1 FROM tmp_merge_doc_counts c
WHERE c.before_count <> CASE c.tbl
  WHEN 'orders' THEN (SELECT COUNT(*) FROM `orders`)
  WHEN 'recetas' THEN (SELECT COUNT(*) FROM `recetas`)
  WHEN 'recetas_especiais' THEN (SELECT COUNT(*) FROM `recetas_especiais`)
  WHEN 'encaminhamentos' THEN (SELECT COUNT(*) FROM `encaminhamentos`)
  WHEN 'atestados' THEN (SELECT COUNT(*) FROM `atestados`)
  WHEN 'formula_leite' THEN (SELECT COUNT(*) FROM `formula_leite`)
  WHEN 'laudos' THEN (SELECT COUNT(*) FROM `laudos`)
  WHEN 'receituarios' THEN (SELECT COUNT(*) FROM `receituarios`)
END
LIMIT 1;

COMMIT;

DROP TEMPORARY TABLE IF EXISTS tmp_merge_patient_map;
DROP TEMPORARY TABLE IF EXISTS tmp_merge_guard;
DROP TEMPORARY TABLE IF EXISTS tmp_merge_meta;
DROP TEMPORARY TABLE IF EXISTS tmp_merge_doc_counts;
DROP TEMPORARY TABLE IF EXISTS tmp_merge_orphan_laudos;
DROP TEMPORARY TABLE IF EXISTS tmp_merge_orphan_receituarios;
