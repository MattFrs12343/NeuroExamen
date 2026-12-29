# NeuroExamenes — Backend PHP (hosting compartido)

Backend reescrito en PHP puro + MySQL para funcionar en cualquier hosting compartido con cPanel/Hostinger.

## Estructura

```
server-php/
├── .env                   ← Credenciales MySQL y JWT_SECRET
├── .htaccess              ← Rewrite rules (mod_rewrite Apache)
├── index.php              ← Front controller / router
│
├── config/
│   └── database.php       ← Conexión PDO a MySQL
│
├── middleware/
│   ├── cors.php           ← Headers CORS
│   └── auth.php           ← JWT HS256 (sin dependencias)
│
├── api/
│   ├── auth/
│   │   ├── register.php
│   │   ├── login.php
│   │   ├── me.php
│   │   ├── profile.php
│   │   └── password.php
│   ├── patients/
│   │   └── index.php
│   ├── exams/
│   │   └── index.php
│   └── orders/
│       ├── index.php
│       └── pdf.php
│
├── lib/
│   └── fpdf/
│       ├── README.txt     ← Instrucciones para descargar fpdf.php
│       └── fpdf.php       ← Descargar desde http://www.fpdf.org/
│
├── setup/
│   └── seed.php           ← Crear usuario titular (ejecutar 1 vez)
│
└── sql/
    └── schema.sql         ← Tablas MySQL + catálogo de exámenes
```

---

## Despliegue en hosting compartido (cPanel / Hostinger)

### 1. Crear la base de datos MySQL
En **phpMyAdmin**:
- Crear base de datos `neuroexamenes` (utf8mb4_unicode_ci)
- Crear un usuario MySQL con todos los permisos sobre esa DB
- Importar `sql/schema.sql` (crea tablas + seed de exámenes)

### 1b. Aplicar migraciones complementarias (en orden)
Si la base ya tiene las tablas creadas por `sql/migration_*.sql` anterior
(no por `schema.sql`), ejecutar las siguientes para habilitar clínicas de
Atestados y Recetas. Son idempotentes (se pueden correr varias veces).

```bash
mysql --default-character-set=utf8mb4 -u USUARIO -p neuroexamenes < sql/migration_atestado_clinic.sql
mysql --default-character-set=utf8mb4 -u USUARIO -p neuroexamenes < sql/migration_receta_clinic_doutor.sql
mysql --default-character-set=utf8mb4 -u USUARIO -p neuroexamenes < sql/migration_formula_leite.sql
```

> La primera (`migration_atestado_clinic.sql`) es **obligatoria** para que la
> clínica seleccionada en un Atestado se guarde en la BD e imprima
> (`clinic_name`, `clinic_secretaria`, ... en la tabla `atestados`).
>
> La tercera (`migration_formula_leite.sql`) crea las tablas `formula_leite`
> y `formula_leite_counter` para el módulo "Fórmulas Infantis" (ficha de
> avaliação para fornecimento de fórmulas infantis especiais). Es
> **obligatoria** para que ese módulo funcione.

### 2. Subir los archivos PHP
Subir todo el contenido de `server-php/` a una carpeta en el hosting,
por ejemplo:
```
public_html/api/
```
O en un subdominio como `api.tudominio.com`.

### 3. Configurar `.env`
Editar `server-php/.env` con los datos reales:
```
DB_HOST=localhost
DB_NAME=neuroexamenes
DB_USER=tu_usuario_mysql
DB_PASS=tu_password_mysql
JWT_SECRET=cambia_esto_por_un_secreto_seguro
```

### 4. FPDF (solo para descarga de PDF de Pedidos)
El archivo `lib/fpdf/fpdf.php` está **incluido en este repositorio** (FPDF 1.9,
repositorio oficial Setasign). Solo verificar que se suba al hosting junto con
el resto del backend:

```
public_html/api/lib/fpdf/fpdf.php
```

Si por política no se sube la carpeta `lib/`, el endpoint
`GET /api/orders/{id}/pdf` devolverá un error. Descarga manual alternativa:
http://www.fpdf.org/ (versión 1.86+) y colocar `fpdf.php` en esa carpeta.

### 5. Crear usuario médico titular
Abrir en el navegador (una sola vez):
```
https://tudominio.com/api/setup/seed.php
```
Luego **eliminar o renombrar** `setup/seed.php` por seguridad.

### 6. Configurar el frontend
En el proyecto React, crear `.env` (o `.env.local`):
```
VITE_API_URL=https://tudominio.com/api
```
Luego compilar:
```bash
npm run build
```
Subir el contenido de `dist/` a `public_html/`.

---

## API — mismos endpoints que el backend Node.js

```
POST   /api/auth/register
POST   /api/auth/login
GET    /api/auth/me
PUT    /api/auth/profile
PUT    /api/auth/password

GET    /api/patients
POST   /api/patients
PUT    /api/patients/{id}
DELETE /api/patients/{id}

GET    /api/exams

GET    /api/orders
POST   /api/orders
PUT    /api/orders/{id}
DELETE /api/orders/{id}
GET    /api/orders/{id}/pdf
```

Todos los endpoints (excepto login y register) requieren:
```
Authorization: Bearer <token>
```

---

## Notas técnicas

- JWT implementado manualmente en HS256 — sin dependencias externas
- Contraseñas con `password_hash()` / `password_verify()` (bcrypt nativo de PHP)
- Consultas con PDO + prepared statements (seguro contra SQL injection)
- Campos JSON (`customExams`, `examDescriptions`) almacenados como JSON en MySQL 5.7+
- El `.htaccess` requiere que Apache tenga `mod_rewrite` activado (estándar en cPanel)

## Registro del despliegue de recetas del 14 de diciembre de 2026

- **Rama:** `codex/mejoras-panel-pedidos-laudos`. **Commit que reproduce el código publicado:** `ff32667882a27835e61af311a5d900fa4cf1d311`. Incluye el ajuste de firma digital que ya estaba activo y la corrección de dos vías, orden y búsqueda de recetas. Este registro se agregó después.
- **Compilación:** dependencias del lockfile, TypeScript y Vite con la API de producción. El bundle publicado es `assets/index-C-vIf09c.js`.
- **Pruebas:** pasaron 17 pruebas de formulario y plantillas de recetas. Se comprobó por SHA-256 la coincidencia del HTML, el service worker y los recursos compilados (152 archivos en total), además de los siete PHP de recetas y de firma reconciliados. También se verificaron por HTTPS el HTML, el service worker y el bundle. Las rutas de recetas y firma respondieron HTTP 401 sin sesión.
- **Migración:** `sql/migration_receta_especial_via2.sql`. Se verificó que ambas tablas de recetas tienen `via2` con valor predeterminado `0`. Las recetas antiguas requieren guardar la preferencia si se desean dos vías. El cambio de esquema agrega una columna y conserva los campos existentes.
- **Respaldo de archivos:** `~/neuro-vias.MrNfnX/backup/` en el servidor. Contiene `index.html`, `sw.js`, `api/recetas/index.php` y `api/recetas-especiais/{index,signed-pdf}.php`. Se comprobó que los cinco archivos existen y son legibles. El SHA-256 del `index.html` previo es `5976ef91705805a0b1bca3d94791db042050b56a9ddfa2dd16cd79d12ae0a755`.
- **Recuperación:** restaurar `index.html` y `sw.js` en `public_html/` y los tres PHP, con sus rutas relativas, en `public_html/api/`. Conservar la columna adicional `via2` para preservar las preferencias que ya se hayan guardado. Después de restaurar, verificar la versión servida y comprobar guardado y reimpresión con una sesión autorizada.
- **Prueba en Chrome con API simulada:** con una sesión ficticia, el formulario no controlado envió el primer guardado y mostró el error HTTP 422 simulado. El reintento inmediato no envió un segundo POST. El efecto de inicialización del formulario vuelve a limpiar la prescripción cuando cambian sus dependencias de pacientes y recetas durante la actualización de la lista. Queda pendiente corregir y repetir el reintento, y probar el mismo flujo con sesión real autorizada.
- **Pendiente:** no quedó evidencia de un respaldo de base de datos anterior a la migración. Tampoco se emitieron recetas reales ni se verificó una firma con el certificado del médico para esta auditoría.

## Reintento de recetas no controladas del 14 de diciembre de 2026

- **Rama y versión publicada.** `codex/mejoras-panel-pedidos-laudos`, commit `7d1802a3e9067d7c61caa12d0923e15d5547457d`, bundle `assets/index-Bknj19V3.js`. La compilación de ese commit con las dependencias fijadas coincidió por SHA-256 con la compilación probada.
- **Pruebas.** TypeScript y 17 pruebas de formularios y plantillas. Google Chrome verificó el flujo local y el sitio publicado con sesión ficticia y API simulada. El primer POST recibió HTTP 422, el formulario conservó los datos y ambos intentos enviaron exactamente los mismos campos. Se intentó pulsar Guardar durante el reintento en curso. Hubo dos POST en total y una sola receta guardada y visible, con la opción de dos vías. La API real devolvió HTTP 401 sin sesión. Queda pendiente la prueba con sesión real autorizada. El caso probado corresponde a un rechazo explícito, antes de guardar.
- **Verificación y diferencias.** Se cotejaron 163 archivos en el servidor. Por HTTPS coincidieron con la compilación el HTML, el service worker y el bundle. Se conservaron las variantes CRLF de `cid10.json` e `icons.svg` y el bloque de cPanel que selecciona PHP 8.4 en el `.htaccess` activo.
- **Respaldo y recuperación.** Los archivos reemplazados `index.html` y `sw.js` están en `/home1/juanma88/neuro-retry.iNIL8U/backup/` y se cotejaron con la versión anterior. Para revertir, restaurarlos en `public_html/` y verificar por HTTPS que el HTML vuelva a referenciar `assets/index-C-vIf09c.js`. El despliegue conserva los recursos anteriores y no cambia el backend ni la base de datos.

## Logo de recetas no controladas del 14 de diciembre de 2026

- **Rama y versión publicada.** `codex/mejoras-panel-pedidos-laudos`, commit `49f4678b228aa2c8f623de73e3fbe9778e939f55`, bundle `assets/index-F1AkspFf.js`. La plantilla de recetas no controladas quedó en `assets/PrintRecetaTemplate-9BDlxQW6.js`.
- **Compilación.** `npm ci` con el lockfile y `npm run build` con `VITE_API_URL=https://examenes-neuro.com.br/api`.
- **Pruebas.** Pasaron 95 de 96 pruebas. La única falla (`Sidebar.test.tsx > se cierra al seleccionar otra sección`) es previa a este cambio y pertenece al submenú de recetas, no al logo. En Google Chrome, con la plantilla aislada, el logo de la clínica quedó centrado en el encabezado (máximo 55×20 mm) tanto en impresión normal como en el PDF capturado que se envía a firmar; sin logo se muestra el cerebro. Por HTTPS coincidieron el HTML, el bundle, el chunk de la plantilla y el service worker; las rutas de API respondieron HTTP 401 sin sesión.
- **Respaldo y recuperación.** `index.html` y `sw.js` anteriores están en `/home1/juanma88/neuro-logo.20261214_131020/backup/` (SHA-256 `a926f9f4d6488f98abcaf15c0fb2be155292ba0a4a1c7d1fa4dfb3a34224c679` y `41b024bdbd0110d7b017a039c52d6671490f5021fbe726b879a9c438609ac044`). Para revertir, restaurarlos en `public_html/` y verificar que el HTML vuelva a referenciar `assets/index-Bknj19V3.js`.
- **Alcance.** Solo frontend. No hubo cambios de backend ni de base de datos en este despliegue.

## Despliegue del ajuste de NeuroMobius del 15 de diciembre de 2026

- **Versión publicada.** Rama `codex/mejoras-panel-pedidos-laudos`, commit `ef3b4df775032251e85c3b66b7d4120c308e1a4c`, bundle `assets/index-Dsmm82_9.js`. La compilación del commit coincidió por SHA-256 con la versión probada.
- **Pruebas.** TypeScript y nueve pruebas de perfiles. En Chrome, tanto en local como sobre producción con API simulada, la impresión normal y el PDF enviado a firma ocuparon una hoja A4 cada uno. Se revisaron las imágenes renderizadas de ambos PDF en local. Falta verificar la firma con un certificado real. Se comprobaron los archivos publicados por SHA-256 y se cotejaron por HTTPS el HTML, el service worker y el bundle. La API real devolvió HTTP 401 sin sesión.
- **Respaldo y recuperación.** `/home1/juanma88/neuro-mobius.VARQqh/backup/` contiene `index.html` y `sw.js`. Para volver a la versión anterior, restaurar ambos archivos en `public_html/` y verificar que el HTML sirva `assets/index-F1AkspFf.js`. El despliegue conserva los archivos de configuración del servidor y no modifica el backend ni la base de datos.

## Ajuste de los datos de clínica en pedidos impresos del 15 de diciembre de 2026

- **Versión publicada.** Commit `0d9b972` de `codex/mejoras-panel-pedidos-laudos`, bundle `assets/index-DVe0Cf8N.js`. Se comprobó por SHA-256 el contenido desplegado y por HTTPS el HTML, el service worker y el bundle.
- **Pruebas.** TypeScript y 15 pruebas de paginación. En Chrome se comprobó en local y sobre producción con API simulada un pedido con dirección larga. La impresión normal y el PDF que se envía a firma quedaron en una sola hoja A4. El nombre, la dirección y el teléfono se leen en líneas independientes. Queda pendiente verificar la firma con un certificado real.
- **Respaldo.** `/home1/juanma88/neuro-order.SZLEFX/backup/` contiene `index.html` y `sw.js`. Para recuperar la versión anterior, restaurar ambos en `public_html/` y verificar que el HTML sirva `assets/index-Dsmm82_9.js`.

## Ajuste del espaciado de recetas no controladas del 15 de diciembre de 2026

- **Versión publicada.** Commit `e9252fd` de `codex/mejoras-panel-pedidos-laudos`, bundle `assets/index-D-d5aZCF.js`. Se verificaron los archivos por SHA-256 y se cotejaron el HTML, el service worker y el bundle por HTTPS.
- **Pruebas.** TypeScript y 13 pruebas de recetas. En Chrome, tanto en local como en producción con API simulada, la impresión y el PDF enviado a firma conservaron dos páginas A4 para una receta ficticia con dos vías y saltos consecutivos. Queda pendiente verificar la firma con un certificado real.
- **Respaldo.** `/home1/juanma88/neuro-spacing.Cf5svo/backup/` contiene `index.html` y `sw.js`. Para recuperar la versión anterior, restaurar ambos archivos en `public_html/` y verificar que el HTML sirva `assets/index-DVe0Cf8N.js`.

## Ajuste del marco exterior de recetas no controladas del 15 de diciembre de 2026

- **Versión publicada.** Commit `6221171` de `codex/mejoras-panel-pedidos-laudos`, bundle `assets/index-DwItE-x6.js`. Se verificaron los archivos por SHA-256 y se cotejaron el HTML, el service worker y el bundle por HTTPS.
- **Pruebas.** TypeScript y 13 pruebas de recetas. En Chrome con API simulada, la impresión y el PDF enviado a firma ocuparon dos páginas A4 para dos vías. Se comprobó el blanco de los márgenes laterales en ambas páginas de la captura de firma. Falta verificar la salida con un certificado real.
- **Respaldo.** `/home1/juanma88/neuro-margin.y41SDf/backup/` contiene `index.html` y `sw.js`. Para recuperar la versión anterior, restaurar ambos en `public_html/` y verificar que el HTML sirva `assets/index-D-d5aZCF.js`.

## Limpieza del marco en la captura para firma del 15 de diciembre de 2026

- **Versión publicada.** Commit `22f0f79`, bundle `assets/index-CFoeXYeA.js`. Se verificaron los archivos por SHA-256 y por HTTPS.
- **Pruebas.** TypeScript y 13 pruebas de recetas. En Chrome, en local y sobre producción, el PDF de dos vías se generó sin el marco gris reproducido en una captura de más de 297 mm. Se usaron datos ficticios, un marco de prueba y un servicio de firma simulado. Queda pendiente verificar con el certificado real.
- **Respaldo y recuperación.** Restaurar `index.html` y `sw.js` desde `/home1/juanma88/neuro-frame.fBZlM3/backup/` a `public_html/`. La versión anterior usa `assets/index-DwItE-x6.js`.

## Ajuste de detección del marco en la firma de recetas del 15 de diciembre de 2026

- **Versión publicada.** Commit `4ff8497`, bundle `assets/index-Cioh3AOH.js`, cotejado por SHA-256 y HTTPS.
- **Pruebas.** En el PDF firmado del reporte, la línea superior era más oscura que los laterales. En Chrome se reprodujeron esos tonos y se verificó la eliminación del marco en dos vías, en local y sobre producción con firma simulada. Pasaron 13 pruebas de recetas. Queda pendiente verificar con certificado real.
- **Respaldo.** `/home1/juanma88/neuro-frame-tone.GC2BF5/backup/` conserva el HTML y el service worker de la versión previa, cuyo bundle es `assets/index-CFoeXYeA.js`.

## Limpieza individual de líneas grises en recetas del 15 de diciembre de 2026

- Se publicó el commit `433efe8` y se verificó el bundle `assets/index-CIu4P-5B.js` por HTTPS y SHA-256 junto con el HTML y el service worker.
- Pasaron 13 pruebas de recetas. Chrome verificó en local y sobre producción que se blanquean los píxeles grises de las líneas laterales reproducidas en dos vías, aunque falte la línea superior. La firma se simuló.
- El respaldo `/home1/juanma88/neuro-line.kSZa3p/backup/` contiene el HTML y el service worker anteriores. Para recuperar esa versión, restaurarlos en `public_html/` y verificar que se sirva el bundle `assets/index-Cioh3AOH.js`.

## Corrección de navegación desde enlaces QR

- Se publicó el service worker del commit `dee934f` de `codex/mejoras-panel-pedidos-laudos`. Se cotejó por SHA-256 y HTTPS con la compilación probada.
- En Chrome se reprodujo que el service worker anterior devolvía el inicio al navegar a la ruta pública. Después de publicar se comprobó que el enlace de laudo del reporte devuelve HTTP 200 y abre la página de verificación con el service worker activo. Una ruta normal de la aplicación siguió usando el fallback del service worker.
- El respaldo del service worker anterior está en `/home1/juanma88/neuro-qr.bok0l8/backup/sw.js`. Si se necesita revertir, restaurarlo en `public_html/sw.js` y verificar la navegación por HTTPS.

## Detección de tramos grises interrumpidos en recetas

- Se publicó el commit `142abec` y se cotejaron por SHA-256 y HTTPS el HTML, el service worker y el bundle `assets/index-Bue2VkBE.js`.
- Pasaron 13 pruebas de recetas. Se aplicó la limpieza a la imagen extraída de un PDF firmado del reporte y se verificaron las tres líneas exteriores. En producción se comprobaron dos vías en Chrome con firma simulada. Falta comprobar un PDF nuevo generado con el certificado real.
- El respaldo de `index.html` y `sw.js` está en `/home1/juanma88/neuro-edge.ZCYkzX/backup/`. La versión anterior usa `assets/index-CIu4P-5B.js`.

## Logo y marca de agua de Clínica da Cidade del 18 de diciembre de 2026

- Se publicó el commit `5d48419` en `codex/mejoras-panel-pedidos-laudos`. Se cotejaron el HTML, el service worker y el bundle `assets/index-CtnXeXI9.js` por HTTPS y SHA-256.
- Pasaron TypeScript y 13 pruebas de recetas. En Chrome se comprobó en local y producción, con datos ficticios, la impresión y la captura para firma en dos vías con logo y marca de agua al 16 %. Una respuesta fallida y una imagen inválida bloquearon el envío a firma. El reintento completó un solo envío y reutilizó la receta guardada. Quedan por verificar el certificado real y el contraste en papel.
- El respaldo de `index.html` y `sw.js` está en `/home1/juanma88/neuro-cidade.AO0vZQ/backup/`. Para recuperar la versión anterior, restaurar ambos en `public_html/` y comprobar que se sirva `assets/index-Bue2VkBE.js`.

## Despliegue de membretes y encabezado de Receituário del 18 de diciembre de 2026

- Se publicó el commit `dfa76b0` de `codex/mejoras-panel-pedidos-laudos`. Se comprobó la sintaxis de los 12 PHP, se cotejaron sus SHA-256 y se verificó por HTTPS el HTML, el service worker y el bundle `assets/index-IxMyKfZG.js`.
- Pasaron TypeScript y 30 pruebas de recetas y perfiles, incluidas 17 repetidas tras el ajuste de Receituário. En Chrome sobre producción, con firma simulada, se verificaron el logo en Receituário, las dos vías de No controladas, el encabezado genérico de una clínica sin logo y la marca de agua al 16 % en Pedidos. El PHP publicado resolvió el logo y la opacidad para las dos escrituras de Clínica da Cidade. Quedan por verificar el certificado real y el contraste en papel.
- El respaldo está en `/home1/juanma88/neuro-membretes.ary3xC/backup/`. Para revertir, restaurar primero `index.html` y `sw.js` en `public_html/`, luego los endpoints y, por último, las bibliotecas del subdirectorio `api/` con sus rutas relativas en `public_html/api/`. El bundle anterior es `assets/index-CtnXeXI9.js`.

## Optimización de carga por sección y consultas de Pedidos del 18 de diciembre de 2026

- Se publicó el commit `a0718ec` de `codex/mejoras-panel-pedidos-laudos`. Se verificaron por SHA-256 los archivos servidos y la API de Pedidos. Se cotejaron también por HTTPS el HTML, el service worker y el bundle `assets/index-4PIy9gk7.js`.
- En Chrome se verificó en local y sobre producción con API simulada que Recetas abre mientras Pedidos y un catálogo siguen pendientes, que el detalle de Pedidos conserva sus exámenes y que un HTTP 503 libera el indicador de la sección. PHP verificó con datos ficticios que 1.002 pedidos usan tres lotes y que una lista vacía no ejecuta consultas. TypeScript y 37 pruebas pasaron. Una prueba del submenú de Recetas falló igual en la versión anterior. Queda pendiente medir latencia de solicitudes autenticadas con sesiones reales.
- El respaldo en `/home1/juanma88/neuro-load.81zAWs/backup/` contiene `index.html`, `sw.js` y `api/api/orders/index.php`. Para revertir, restaurar esos archivos en las mismas rutas relativas bajo `public_html/` y verificar el bundle `assets/index-IxMyKfZG.js`. No hubo migración de base de datos.

## Paginación del listado de Pedidos del 18 de diciembre de 2026

- Se publicó `2445d61` y se verificaron por SHA-256 la API y los archivos desplegados. HTML, service worker y bundle `assets/index--EKXI4Vw.js` se cotejaron por HTTPS.
- Pedidos pide 15 resultados por página. La API cuenta y filtra por nombre, CPF, fechas y estado antes del límite. El historial de pacientes conserva el endpoint sin paginar y la vista sin conexión sigue usando la caché.
- Pasaron TypeScript y 33 pruebas. Se ejecutó la lógica PHP con 35 pedidos ficticios en SQLite, incluido un pedido antiguo fuera de la página inicial. En Chrome sobre producción, con API simulada, pasaron paginación, filtros, detalle con exámenes y reintento tras HTTP 503. Queda pendiente medir tiempos con una sesión autenticada real.
- EXPLAIN en producción mostró que el lote de exámenes usa la clave primaria. Las búsquedas con comodín inicial y el orden cronológico siguen requiriendo trabajo adicional. No se aplicó ninguna migración.
- Respaldo en `/home1/juanma88/neuro-orders-page.QWv4Q8/backup/`. Para revertir, restaurar primero `index.html` y `sw.js` y luego `api/api/orders/index.php` bajo `public_html/`. El bundle anterior es `assets/index-4PIy9gk7.js`.
