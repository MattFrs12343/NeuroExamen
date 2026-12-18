<?php
/**
 * /api/receituarios/{id}/signed-pdf
 *
 * GET  → retorna {token, qrContent} (JSON) para o frontend desenhar o QR na
 *        própria plantilla de impressão antes de capturar (fluxo capture-based,
 *        mesmo padrão de Encaminhamento/Pedido novo layout).
 * POST → recebe o PDF capturado pelo navegador (html2canvas + jsPDF) e devolve
 *        assinado digitalmente. O rodapé de assinatura digital já vem
 *        renderizado na plantilla capturada (novo layout spec Receita Médica),
 *        então o servidor não desenha texto/QR por cima.
 */
require_once __DIR__ . '/../../config/database.php';
require_once __DIR__ . '/../../middleware/cors.php';
require_once __DIR__ . '/../../middleware/auth.php';
require_once __DIR__ . '/../../lib/signing.php';
require_once __DIR__ . '/../../lib/doctor.php';
require_once __DIR__ . '/../../lib/orderWatermarkPdf.php';

setCorsHeaders();

header_register_callback(function () {
    header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
    header('Pragma: no-cache');
});

requireAuth();

$path  = trim(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH), '/');
$parts = explode('/', $path);
$idx   = array_search('receituarios', $parts);
$id    = ($idx !== false && isset($parts[$idx + 1])) ? $parts[$idx + 1] : null;

if (!$id) {
    header('Content-Type: application/json');
    http_response_code(400);
    echo json_encode(['error' => 'ID de receituário não especificado.']);
    exit;
}

$pdo  = getDB();
$stmt = $pdo->prepare('
    SELECT r.*, u.name AS user_name
    FROM receituarios r
    JOIN users u ON u.id = r.user_id
    WHERE r.id = ?
');
$stmt->execute([$id]);
$r = $stmt->fetch();

if (!$r) {
    header('Content-Type: application/json');
    http_response_code(404);
    echo json_encode(['error' => 'Receituário não encontrado.']);
    exit;
}

resolveVerificationUrl($pdo, 'receituarios', 'receituarios', $id, $r);

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    respondVerificationInfo($r, [
        'clinicLogo' => getOrderClinicLogoDataUri($pdo, $r['clinic_name'] ?? null),
    ]);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $clinicWatermark = getUncapturedClinicWatermark($pdo, $r['clinic_name'] ?? null);
    // O QR fica na captura; o servidor completa os dados no bloco reservado.
    signUploadedPdf(
        'receituario_' . $id . '_assinado.pdf',
        DOCTOR_NAME,
        false,
        null,
        drawFooterText: false,
        footerFromBottomMm: 50.0,
        footerBoxWidthMm: 125.0,
        footerFontPt: 6.5,
        footerBoxAlign: 'left',
        table: 'receituarios',
        id: $id,
        clinicWatermarkOpacity: clinicWatermarkOpacity($r['clinic_name'] ?? null, 0.06),
        clinicWatermark: $clinicWatermark,
        verification: capturedSignatureDetails($r)
    );
    exit;
}

header('Content-Type: application/json');
http_response_code(405);
echo json_encode(['error' => 'Método não permitido.']);
