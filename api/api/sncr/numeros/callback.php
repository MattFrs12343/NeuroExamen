<?php
/**
 * GET /api/sncr/numeros/callback?req_id=...&session_id=...
 *
 * Callback de producción del flujo de numerações ANVISA (RCE/RET) — punto
 * de llegada tras el login en gov.br, iniciado por iniciar.php. A
 * diferencia de api/sncr/callback.php (solo diagnóstico), este guarda el
 * bloque obtenido en el pool local (sncr_numero_pool).
 *
 * Es una navegación top-level del navegador (ANVISA redirige acá), no un
 * fetch — por eso no lleva header Authorization ni pasa por requireAuth().
 * La identidad del médico viene del req_id, generado por iniciar.php
 * mientras el médico SÍ estaba autenticado en la app.
 */
require_once __DIR__ . '/../../../config/database.php';
require_once __DIR__ . '/../../../lib/sncr.php';

header('Content-Type: text/html; charset=utf-8');

function renderNumerosResult(string $title, bool $ok, string $detail): void {
    $esc = fn($v) => htmlspecialchars($v, ENT_QUOTES, 'UTF-8');
    echo '<!doctype html><meta charset="utf-8"><title>' . $esc($title) . '</title>';
    echo '<body style="font:14px/1.5 system-ui,sans-serif;max-width:560px;margin:60px auto;padding:0 16px;color:#111;text-align:center">';
    echo '<h1 style="font-size:20px">' . ($ok ? '✅ ' : '❌ ') . $esc($title) . '</h1>';
    echo '<p style="color:#555">' . $esc($detail) . '</p>';
    echo '</body>';
}

$reqId     = $_GET['req_id'] ?? '';
$sessionId = $_GET['session_id'] ?? '';

if (!$reqId || !$sessionId) {
    http_response_code(400);
    renderNumerosResult('Solicitação inválida', false, 'Faltam parâmetros req_id/session_id.');
    exit;
}

$pdo = getDB();

$stmt = $pdo->prepare(
    "SELECT user_id, status FROM sncr_pool_requests
     WHERE req_id = ? AND created_at >= NOW() - INTERVAL 15 MINUTE"
);
$stmt->execute([$reqId]);
$req = $stmt->fetch();

if (!$req || $req['status'] !== 'pending') {
    http_response_code(410);
    renderNumerosResult(
        'Solicitação expirada ou inválida',
        false,
        'Feche esta aba e clique novamente em "Solicitar números ANVISA" no sistema.'
    );
    exit;
}

[$tokenStatus, $tokenBody] = sncrFetchAccessToken($sessionId);
$accessToken = $tokenBody['access_token'] ?? null;

if ($tokenStatus !== 200 || !$accessToken) {
    $pdo->prepare("UPDATE sncr_pool_requests SET status='error', error_message=?, resolved_at=NOW() WHERE req_id=?")
        ->execute(['Falha ao obter access_token (HTTP ' . $tokenStatus . ')', $reqId]);
    http_response_code(502);
    renderNumerosResult('Falha na autenticação com a ANVISA', false, 'Não foi possível obter o token de acesso. Tente novamente.');
    exit;
}

[$status, $body] = sncrReceitaEspecialRetencao($accessToken, 'RCE');
$inicio = $body['inicio'] ?? null;
$fim    = $body['fim']    ?? null;

if (!in_array($status, [200, 201], true) || !$inicio || !$fim) {
    $msg = $body['mensagem'] ?? ('HTTP ' . $status);
    $pdo->prepare("UPDATE sncr_pool_requests SET status='error', error_message=?, resolved_at=NOW() WHERE req_id=?")
        ->execute([$msg, $reqId]);
    http_response_code(502);
    renderNumerosResult('A ANVISA respondeu com erro', false, (string) $msg);
    exit;
}

$bloco = sncrParseBloco($inicio, $fim);

$pdo->beginTransaction();
try {
    $pdo->prepare(
        'INSERT INTO sncr_numero_pool (tipo, inicio, fim, prefixo, start_num, end_num, digit_width, fetched_by, raw_response)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )->execute([
        'RCE', $inicio, $fim,
        $bloco['prefixo'], $bloco['start_num'], $bloco['end_num'], $bloco['digit_width'],
        $req['user_id'], json_encode($body, JSON_UNESCAPED_UNICODE),
    ]);

    $pdo->prepare("UPDATE sncr_pool_requests SET status='done', resolved_at=NOW() WHERE req_id=?")
        ->execute([$reqId]);

    $pdo->commit();
} catch (Exception $e) {
    $pdo->rollBack();
    http_response_code(500);
    renderNumerosResult('Erro ao salvar o bloco', false, $e->getMessage());
    exit;
}

$quantidade = $bloco['end_num'] - $bloco['start_num'] + 1;
renderNumerosResult(
    'Numerações solicitadas com sucesso',
    true,
    "Foram adicionadas {$quantidade} numerações ao sistema. Já pode fechar esta aba e voltar ao sistema."
);
