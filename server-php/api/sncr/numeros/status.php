<?php
/**
 * GET /api/sncr/numeros/status
 *
 * Estado del pool local de numerações ANVISA (RCE/RET): cuántas quedan
 * disponibles y cuántas solicitudes ya se hicieron este mes (límite de
 * ANVISA: 3/mes). Usado por el chip en RecetasEspeciaisList.
 */
require_once __DIR__ . '/../../../config/database.php';
require_once __DIR__ . '/../../../middleware/cors.php';
require_once __DIR__ . '/../../../middleware/auth.php';
require_once __DIR__ . '/../../../lib/sncr.php';

setCorsHeaders();
header('Content-Type: application/json');

requireAuth();
$pdo = getDB();

echo json_encode(sncrPoolStatus($pdo));
