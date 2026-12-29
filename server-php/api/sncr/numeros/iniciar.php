<?php
/**
 * POST /api/sncr/numeros/iniciar
 *
 * Primer paso del flujo de producción para pedir un bloque de numerações
 * ANVISA (RCE/RET): el médico, ya logueado en la app, pide iniciar la
 * solicitud. Acá solo generamos un req_id de correlación (porque el resto
 * del flujo es una navegación de página completa a gov.br — no se puede
 * hacer con fetch) y devolvemos la URL de login para que el frontend la
 * abra en una pestaña nueva. Ver sncr/numeros/callback.php para el resto.
 */
require_once __DIR__ . '/../../../config/database.php';
require_once __DIR__ . '/../../../middleware/cors.php';
require_once __DIR__ . '/../../../middleware/auth.php';
require_once __DIR__ . '/../../../lib/sncr.php';

setCorsHeaders();
header('Content-Type: application/json');

$userId = requireAuth();
$pdo    = getDB();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Método no permitido.']);
    exit;
}

$reqId = bin2hex(random_bytes(20));

$pdo->prepare('INSERT INTO sncr_pool_requests (req_id, user_id) VALUES (?, ?)')
    ->execute([$reqId, $userId]);

$loginUrl = sncrLoginUrl(sncrNumerosCallbackUrl() . '?req_id=' . urlencode($reqId));

echo json_encode(['loginUrl' => $loginUrl]);
