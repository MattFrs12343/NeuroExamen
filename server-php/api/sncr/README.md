# Integración con la API SNCR (ANVISA) — estado

Prueba de conectividad con el **Sistema Nacional de Controle de Receituários**
de ANVISA (Brasil), el sistema oficial que asigna la numeración real de
recetas electrónicas (incluida "Receita de Controle Especial"). Documentado
en detalle en el manual que compartió el Dr. (`file.pdf` en la raíz del repo
al momento de esta prueba — "SNCR Manual da API", 3ª edição, 2026).

## Qué se construyó

- `server-php/lib/sncr.php` — cliente cURL (auth/token, notificacao-receita,
  receita-especial-retencao).
- `server-php/api/sncr/callback.php` — recibe el `session_id` que devuelve
  ANVISA tras el login gov.br, canjea el token y llama a la API. Sin
  `requireAuth()` propio (ver comentario en el archivo). No guarda nada en
  la base de datos — es solo diagnóstico.
- Ruta registrada en `server-php/index.php`: `/sncr/callback`.
- Variables en `.env` / `.env.example`: `SNCR_BASE_URL`, `SNCR_CLIENT_URL`,
  `SNCR_CONSELHO`, `SNCR_UF`, `SNCR_DOCUMENTO`, `SNCR_CNPJ`.

Datos de identificación usados (de `CARTAO CNPJ.pdf` y el certificado
CREMESP que compartió el Dr.):
- CNPJ: `23420313000102` (JUAN MARCELO CABELLO MERIDA LTDA)
- Conselho/UF/documento: `CRM` / `SP` / `161792` (Dr. Juan Marcelo Cabello
  Merida — coincide con `DOCTOR_CRM`/`DOCTOR_CPF` en `lib/doctor.php`)

## Resultado de la prueba (2026-10-31, ambiente homologação)

**El flujo OAuth2/OIDC completo funciona de punta a punta:**

1. Login en `sso.staging.acesso.gov.br` (gov.br homologação) con el CPF del
   Dr. — no existía cuenta en ese sandbox, así que se creó una cuenta de
   prueba vía **"Banco Teste"** (una de las opciones de "Login com seu
   banco" en el asistente de creación de cuenta gov.br). Nivel PRATA.
   - Nota: en el primer intento, al tardar varios minutos en el proceso de
     creación de cuenta, el `state` expiró (timeout de 5 min documentado) y
     el callback de ANVISA devolvió `{"error": "Acesso Negado"}`. Reintentar
     rápido (sin crear cuenta de nuevo, ya que ya existe) lo resolvió.
2. `GET auth/token?session_id=...` → **HTTP 200**, `access_token` JWT válido
   (emitido por `acesso.dev.apps.anvisa.gov.br`, rol `SNCR_RECEITA`,
   `preferred_username=74863231172`).
3. `POST numeracoes/notificacao-receita` (tipo NRA, qty 10) → **HTTP 400**:
   ```json
   {"codigo": "ERRO_NEGOCIO", "mensagem": "Prescritor não possui saldo disponível. Favor gerar novos números de receita."}
   ```
   Este es un error de **regla de negocio**, no de conexión/autenticación —
   confirma que conselho/UF/documento se validaron correctamente contra la
   base de ANVISA (si hubiesen estado mal, el error habría sido distinto,
   p.ej. "Inscrição fornecida é diferente da autenticada"). El bloqueo es
   que la cuenta de prueba recién creada no tiene numerações pre-asignadas.

## Respuesta de ANVISA (2026-11-10)

Contestaron el mail del 2026-10-31. Puntos clave:

- **NRA/NRB/NRB2/NRR/NRT** (notificação de receita): el saldo de prueba se
  pide manualmente entrando a `sncr-treinamento.anvisa.gov.br` con el
  prescriptor — se libera al instante. Eso es solo para homologação; en
  producción hay que pedirlo a la vigilância sanitária local. **No aplica a
  nuestro caso** (no usamos este endpoint).
- **RCE/RET (Receita de Controle Especial/Retenção)** — el que nos
  interesa: **no requiere saldo previo ni gestión en SNCR ni en vigilância
  sanitária**, ni en homologação ni en producción. Mientras los datos del
  profesional sean válidos, la propia llamada al endpoint devuelve la
  numeração directamente, "on demand".

**Conclusión:** el error `ERRO_NEGOCIO: Prescritor não possui saldo
disponível` que se obtuvo el 2026-10-31 fue probando
`notificacao-receita` (NRA), que no es el endpoint que necesitamos. Falta
repetir la prueba pero contra `receita-especial-retencao` directamente
(agregando `?tipo=especial` al `client_url`, ver abajo) — ese debería
devolver la numeração sin el bloqueo de saldo. Ojo: ese endpoint tiene
límite de 3 solicitudes/mes, así que probar con cuidado.

## Prueba contra RCE/RET (2026-11-10) — ÉXITO

Se repitió el flujo OAuth2/OIDC completo con `?tipo=especial`, esta vez
apuntando directo a `receita-especial-retencao`:

1. `GET auth/token?session_id=...` → **HTTP 200**, access_token válido.
2. `POST numeracoes/receita-especial-retencao` → **HTTP 201**:
   ```json
   {
     "inicio": "2611.6-35.000031001",
     "fim": "2611.6-35.000032000",
     "quantidade": 1000,
     "mensagem": "Numeração gerada com sucesso."
   }
   ```

Confirma lo que dijo ANVISA: el endpoint devolvió un bloque de 1000
numerações reales **sin necesidad de saldo previo**, a diferencia de
`notificacao-receita` (NRA) que sí lo requiere. Esta llamada consumió 1 de
las 3 solicitudes mensuales permitidas para este endpoint — quedan 2 este
mes (2026-11).

Nota: en el primer intento de este día se volvió a repetir el timeout de 5
min del `state` (CAPTCHA + verificación "Entrar com Banco Teste" tardaron
demasiado → `{"error": "Acesso Negado"}` en el callback de ANVISA, antes de
llegar a nuestro servidor). El segundo intento, más rápido, funcionó.

## Integración real — pool de numerações (2026-11-10, implementado y probado)

Se reemplazó el flujo de diagnóstico puro por una integración de producción
completa:

- **`server-php/lib/sncr.php`**: `sncrParseBloco()` (separa prefijo fijo +
  rango numérico de un bloque `inicio`/`fim`), `sncrPoolStatus()`,
  `sncrConsumeNumero()` (consume atómicamente dentro de la transacción del
  caller, `SELECT ... FOR UPDATE`), `sncrLoginUrl()`, `sncrNumerosCallbackUrl()`.
- **Endpoints nuevos** bajo `server-php/api/sncr/numeros/`:
  `POST iniciar` (autenticado — genera `req_id`, devuelve `loginUrl`),
  `GET callback` (sin auth propia, destino del redirect de ANVISA — valida
  `req_id`, intercambia token, llama RCE/RET, guarda el bloque en
  `sncr_numero_pool`), `GET status` (autenticado — pool disponible +
  solicitudes del mes).
- **Tablas nuevas** (`server-php/sql/migration_sncr_numeracao.sql`):
  `sncr_numero_pool` (bloques obtenidos), `sncr_pool_requests` (nonce del
  round-trip OAuth), columna `recetas_especiais.anvisa_numero`.
- **`recetas-especiais/index.php` POST**: consume un número del pool antes
  de crear la receita; si no hay disponible, **bloquea con HTTP 422** (no
  se emite un documento legal de substância controlada sin numeração real).
- **Frontend**: chip "N numerações disponíveis · X/3 usadas este mês" +
  botón "Solicitar números ANVISA" en Receitas → Não controladas (abre el
  login gov.br en pestaña nueva, ya que el CAPTCHA no se puede automatizar);
  el campo "Nº" del documento impreso ahora muestra `anvisaNumero` real.

**Prueba end-to-end en local (2026-11-10):** se pidió un bloque nuevo (la
sesión gov.br seguía activa de pruebas previas, no hizo falta repetir el
login) → ANVISA devolvió `2611.6-35.000032001`–`...000033000` (1000
números) → el chip pasó a "1000 disponíveis · 1/3 usadas este mês" → se
creó una receita de prueba (RCE-2026-0004, paciente Matias Franco
Salvatierra) → consumió `2611.6-35.000032001` del pool → chip bajó a "999
disponíveis", confirmado en base de datos. También se confirmó el bloqueo:
con el pool en 0, crear una receita devuelve 422 y no inserta fila.

**Ojo con la cuenta de solicitudes:** el contador "X/3 usadas este mês" del
chip solo cuenta pedidos hechos por el flujo de producción (tabla
`sncr_numero_pool`) — las pruebas hechas con el callback de diagnóstico
(`/sncr/callback`, sección de arriba) consumen el límite real de ANVISA
pero no quedan reflejadas ahí. A esta fecha se gastaron 2 de las 3
solicitudes mensuales reales (1 diagnóstico + 1 de producción), aunque el
chip muestre "1/3".

**Pendiente:** dominio `.br` para producción (ver "Pendientes conocidos"
abajo) — todo lo anterior se probó únicamente en local
(`127.0.0.1:8899` + `localhost:5173`), no se deployó nada todavía.

## Cómo volver a correr la prueba

```bash
cd server-php
php -S 127.0.0.1:8899 index.php
```

Y abrir en el navegador (con el server corriendo):
```
https://api-gateway.hmg.apps.anvisa.gov.br/api-sncr/api/v1/auth/login?client_url=http%3A%2F%2F127.0.0.1%3A8899%2Fapi%2Fsncr%2Fcallback
```

Agregar `?tipo=especial` al `client_url` antes de encodearlo si se quiere
probar `receita-especial-retencao` en vez de `notificacao-receita` (ojo: esa
consume una de las 3 solicitudes mensuales).

## Pendientes conocidos (no bloquean la prueba de conectividad)

- **Dominio `.br` para producción**: el manual exige que `client_url` termine
  en `.br` (sección 2.2.4.4). El dominio de deploy actual
  (`pedidos.examenes-neuro.com`, ver `scripts/deploy-hostgator.ps1`) no
  califica — hay que resolverlo antes de habilitar este flujo en producción.
- **Certificado CREMESP desactualizado**: el "Certificado de Regularidade"
  que compartió el Dr. muestra validade 31/07/2025 pero fue emitido
  07/08/2026 — conviene uno más reciente, por si la validación de inscrição
  ativa contra o conselho llega a fallar por eso en algún momento.
- **Integración real en el flujo de recetas**: hoy `recetas-especiais`
  sigue generando IDs locales (`RCE-YYYY-NNNN` vía `receta_especial_counter`,
  ver `api/recetas-especiais/index.php`) — reemplazar eso por un pool de
  números reales de ANVISA es trabajo aparte, a empezar una vez resuelto el
  tema del saldo.
