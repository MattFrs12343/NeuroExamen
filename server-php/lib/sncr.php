<?php
/**
 * Cliente mínimo para la API SNCR (ANVISA) — numeração de receitas.
 * Manual: "SNCR Manual da API" (3ª edição, 2026), seções 2.2 e 2.3.
 *
 * Sin dependencias externas (cURL puro), mismo criterio "manual sin
 * librerías" que middleware/auth.php usa para JWT.
 */

function sncrBaseUrl(): string {
    $url = $_ENV['SNCR_BASE_URL'] ?? '';
    return rtrim($url, '/') . '/';
}

/**
 * @return array{0:int,1:array|null} [statusCode, decodedBody]
 */
function sncrRequest(string $method, string $path, ?array $body = null, ?string $bearer = null): array {
    $ch = curl_init(sncrBaseUrl() . ltrim($path, '/'));

    $headers = ['Accept: application/json'];
    if ($bearer !== null) {
        $headers[] = 'Authorization: Bearer ' . $bearer;
    }

    $options = [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CUSTOMREQUEST  => strtoupper($method),
        CURLOPT_TIMEOUT        => 15,
        CURLOPT_HTTPHEADER     => $headers,
    ];

    if ($body !== null) {
        $options[CURLOPT_HTTPHEADER][] = 'Content-Type: application/json';
        $options[CURLOPT_POSTFIELDS]   = json_encode($body, JSON_UNESCAPED_UNICODE);
    }

    curl_setopt_array($ch, $options);

    $response = curl_exec($ch);
    $errno    = curl_errno($ch);
    $error    = curl_error($ch);
    $status   = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($errno !== 0) {
        return [0, ['error' => "Fallo de conexión cURL: $error"]];
    }

    $decoded = json_decode((string) $response, true);
    return [$status, $decoded];
}

/** GET auth/token?session_id=... → { access_token, token_type } */
function sncrFetchAccessToken(string $sessionId): array {
    return sncrRequest('GET', 'auth/token?session_id=' . urlencode($sessionId));
}

/** POST numeracoes/notificacao-receita */
function sncrNotificacaoReceita(string $bearer, string $receita, int $quantidade): array {
    return sncrRequest('POST', 'numeracoes/notificacao-receita', [
        'receita'    => $receita,
        'conselho'   => $_ENV['SNCR_CONSELHO'] ?? '',
        'uf'         => $_ENV['SNCR_UF'] ?? '',
        'documento'  => $_ENV['SNCR_DOCUMENTO'] ?? '',
        'quantidade' => $quantidade,
    ], $bearer);
}

/** POST numeracoes/receita-especial-retencao */
function sncrReceitaEspecialRetencao(string $bearer, string $tipo): array {
    return sncrRequest('POST', 'numeracoes/receita-especial-retencao', [
        'conselho'  => $_ENV['SNCR_CONSELHO'] ?? '',
        'tipo'      => $tipo,
        'documento' => $_ENV['SNCR_DOCUMENTO'] ?? '',
        'uf'        => $_ENV['SNCR_UF'] ?? '',
        'cnpj'      => $_ENV['SNCR_CNPJ'] ?? '',
    ], $bearer);
}

// ────────────────────────────────────────────────────────────────────────
// Pool local de numerações — consumido por recetas-especiais/index.php,
// alimentado por server-php/api/sncr/numeros/*.php (ver README.md).
// ────────────────────────────────────────────────────────────────────────

/**
 * Separa un bloque ANVISA ("inicio"/"fim", ej. "2611.6-35.000031001" /
 * "...000032000") en prefijo fijo + rango numérico, para poder calcular
 * cada número intermedio sin asumir un formato específico de ANVISA.
 *
 * @return array{prefixo:string, start_num:int, end_num:int, digit_width:int}
 */
function sncrParseBloco(string $inicio, string $fim): array {
    $len = min(strlen($inicio), strlen($fim));
    $i = 0;
    while ($i < $len && $inicio[$i] === $fim[$i]) {
        $i++;
    }
    // Retroceder mientras ambos lados sigan siendo dígitos: el prefijo
    // común por caracteres puede terminar a mitad del sufijo numérico si
    // los primeros dígitos de "inicio" y "fim" coinciden (ej. ambos
    // empiezan con "03...").
    while ($i > 0 && ctype_digit($inicio[$i - 1]) && ctype_digit($fim[$i - 1])) {
        $i--;
    }

    $sufixoIni = substr($inicio, $i);

    return [
        'prefixo'     => substr($inicio, 0, $i),
        'start_num'   => (int) $sufixoIni,
        'end_num'     => (int) substr($fim, $i),
        'digit_width' => strlen($sufixoIni),
    ];
}

/** Estado del pool local: numerações disponibles + solicitudes hechas este mes. */
function sncrPoolStatus(PDO $pdo): array {
    $available = $pdo->query(
        'SELECT COALESCE(SUM((end_num - start_num + 1) - used_count), 0)
         FROM sncr_numero_pool
         WHERE used_count < (end_num - start_num + 1)'
    )->fetchColumn();

    $thisMonth = $pdo->query(
        "SELECT COUNT(*) FROM sncr_numero_pool
         WHERE fetched_at >= DATE_FORMAT(CURDATE(), '%Y-%m-01')"
    )->fetchColumn();

    return [
        'available'         => (int) $available,
        'requestsThisMonth' => (int) $thisMonth,
        'requestsLimit'     => 3,
    ];
}

/**
 * Consume el próximo número disponible del pool. IMPORTANTE: debe llamarse
 * dentro de una transacción ya abierta por el caller (no abre/cierra la
 * suya) — el SELECT ... FOR UPDATE necesita esa transacción para que el
 * bloqueo de fila proteja contra consumos concurrentes. Retorna null si no
 * hay ningún bloque con cupo disponible.
 */
function sncrConsumeNumero(PDO $pdo): ?string {
    $stmt = $pdo->prepare(
        'SELECT id, prefixo, start_num, digit_width, used_count
         FROM sncr_numero_pool
         WHERE used_count < (end_num - start_num + 1)
         ORDER BY fetched_at ASC
         LIMIT 1
         FOR UPDATE'
    );
    $stmt->execute();
    $bloco = $stmt->fetch();

    if (!$bloco) {
        return null;
    }

    $numero = $bloco['prefixo'] . str_pad(
        (string) ((int) $bloco['start_num'] + (int) $bloco['used_count']),
        (int) $bloco['digit_width'],
        '0',
        STR_PAD_LEFT
    );

    $pdo->prepare('UPDATE sncr_numero_pool SET used_count = used_count + 1 WHERE id = ?')
        ->execute([$bloco['id']]);

    return $numero;
}

/** URL de login OAuth2/OIDC de la API SNCR (manual, sección 2.2.3). */
function sncrLoginUrl(string $clientUrl): string {
    return sncrBaseUrl() . 'auth/login?client_url=' . urlencode($clientUrl);
}

/**
 * Callback de producción (el que alimenta el pool) derivado de
 * SNCR_CLIENT_URL — hoy apunta a /api/sncr/callback (el de prueba de
 * conectividad, ver callback.php); se reescribe el último segmento para no
 * necesitar una env var nueva.
 */
function sncrNumerosCallbackUrl(): string {
    $base = preg_replace('#/sncr/callback$#', '', rtrim($_ENV['SNCR_CLIENT_URL'] ?? '', '/'));
    return $base . '/sncr/numeros/callback';
}
