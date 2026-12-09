<?php
/**
 * GET /api/sncr/callback?session_id=...&tipo=notificacao|especial
 *
 * Punto de llegada del flujo OAuth2/OIDC de la API SNCR (ANVISA) — ver
 * manual SNCR sección 2.2.3/2.2.4. ANVISA redirige acá el navegador del
 * médico después de que inició sesión en gov.br, con ?session_id=xxx
 * (de un solo uso, vence en 30s). No lleva header Authorization propio
 * porque es una navegación top-level del navegador, no un fetch — la
 * protección real es que el session_id lo emite ANVISA y se consume una
 * sola vez.
 *
 * Solo prueba de conectividad: no guarda nada en la base de datos.
 * Por defecto llama numeracoes/notificacao-receita (límite 50/día). Pasar
 * ?tipo=especial para ejercitar numeracoes/receita-especial-retencao en su
 * lugar — esa está limitada a 3 solicitudes mensuales, así que no debe ser
 * el default de una prueba.
 */
require_once __DIR__ . '/../../config/database.php';
require_once __DIR__ . '/../../lib/sncr.php';

header('Content-Type: text/html; charset=utf-8');

function renderResult(string $title, bool $ok, array $steps): void {
    $esc = fn($v) => htmlspecialchars((string) $v, ENT_QUOTES, 'UTF-8');
    echo '<!doctype html><meta charset="utf-8"><title>' . $esc($title) . '</title>';
    echo '<body style="font:14px/1.5 system-ui,sans-serif;max-width:720px;margin:40px auto;padding:0 16px;color:#111">';
    echo '<h1 style="font-size:18px">' . ($ok ? '✅ ' : '❌ ') . $esc($title) . '</h1>';
    foreach ($steps as $step) {
        echo '<h2 style="font-size:13px;color:#555;margin-top:24px">' . $esc($step['label']) . '</h2>';
        echo '<pre style="background:#f5f5f5;border:1px solid #ddd;border-radius:8px;padding:12px;overflow:auto;white-space:pre-wrap">'
            . $esc(json_encode($step['data'], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE)) . '</pre>';
    }
    echo '</body>';
}

$sessionId = $_GET['session_id'] ?? '';
$tipo      = $_GET['tipo'] ?? 'notificacao';

if (!$sessionId) {
    http_response_code(400);
    renderResult('Falta session_id', false, [
        ['label' => 'Query recibida', 'data' => $_GET],
    ]);
    exit;
}

[$tokenStatus, $tokenBody] = sncrFetchAccessToken($sessionId);
$steps = [
    ['label' => "GET auth/token  →  HTTP $tokenStatus", 'data' => $tokenBody],
];

$accessToken = $tokenBody['access_token'] ?? null;
if ($tokenStatus !== 200 || !$accessToken) {
    http_response_code(502);
    renderResult('No se pudo obtener el access_token', false, $steps);
    exit;
}

if ($tipo === 'especial') {
    [$status, $body] = sncrReceitaEspecialRetencao($accessToken, 'RCE');
    $steps[] = ['label' => "POST numeracoes/receita-especial-retencao  →  HTTP $status", 'data' => $body];
} else {
    [$status, $body] = sncrNotificacaoReceita($accessToken, 'NRA', 10);
    $steps[] = ['label' => "POST numeracoes/notificacao-receita  →  HTTP $status", 'data' => $body];
}

$ok = in_array($status, [200, 201], true);
renderResult($ok ? 'Conexión con la API SNCR confirmada' : 'La API SNCR respondió con error', $ok, $steps);
