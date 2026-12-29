<?php
require_once __DIR__ . '/../../config/database.php';
require_once __DIR__ . '/../../middleware/cors.php';
require_once __DIR__ . '/../../middleware/auth.php';
require_once __DIR__ . '/../../lib/signing.php';
require_once __DIR__ . '/../../lib/sncr.php';
require_once __DIR__ . '/../../lib/pagination.php';

setCorsHeaders();
header('Content-Type: application/json');

$userId = requireAuth();
$pdo    = getDB();
$method = $_SERVER['REQUEST_METHOD'];

// Extract optional :id from URL  e.g. /api/recetas-especiais/RCE-2026-0001
$pathParts = explode('/', trim(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH), '/'));
$lastPart  = end($pathParts);
$recetaId  = ($lastPart !== 'recetas-especiais' && $lastPart !== 'index.php') ? $lastPart : null;

// Helper: format a DB row into frontend shape
function formatRecetaEspecial(array $row): array {
    return [
        'id'                      => $row['id'],
        'via2'                    => (bool) ($row['via2'] ?? false),
        'anvisaNumero'            => $row['anvisa_numero']           ?: null,
        'patientId'               => $row['patient_id'],
        'patientName'             => $row['patient_name'],
        'patientIdentityCard'     => $row['patient_identity_card'],
        'patientAddress'          => $row['patient_address']          ?: null,
        'patientPhone'            => $row['patient_phone']            ?: null,
        'clinicName'              => ($row['clinic_name']    ?? null) ?: null,
        'clinicAddress'           => ($row['clinic_address'] ?? null) ?: null,
        'clinicPhone'             => ($row['clinic_phone']   ?? null) ?: null,
        'clinicCnpj'              => ($row['clinic_cnpj']    ?? null) ?: null,
        'medicationName'          => $row['medication_name']          ?: null,
        'medicationConcentration' => $row['medication_concentration'] ?: null,
        'medicationForm'          => $row['medication_form']          ?: null,
        'medicationQuantity'      => $row['medication_quantity']      ?: null,
        'medicationPosology'      => $row['medication_posology']      ?: null,
        'token'                   => $row['token']                   ?: null,
        'accessCode'              => $row['access_code']              ?: null,
        'validationUrl'           => $row['validation_url']           ?: null,
        'qrContent'               => $row['qr_content']               ?: null,
        'createdAt'               => $row['created_at'] ?? null,
        'signedAt'                => $row['signed_at']                ?: null,
        'createdBy'               => $row['user_name'],
    ];
}

// Helper: pick only the allowed fields from the body (avoids column injection)
function recetaEspecialPayload(array $body): array {
    $keys = [
        'patientId', 'patientAddress', 'patientPhone',
        'clinicName', 'clinicAddress', 'clinicPhone', 'clinicCnpj',
        'medicationName', 'medicationConcentration', 'medicationForm',
        'medicationQuantity', 'medicationPosology',
        'token', 'accessCode', 'validationUrl', 'qrContent', 'signedAt', 'via2',
    ];
    $payload = [];
    foreach ($keys as $key) {
        $payload[$key] = $body[$key] ?? null;
    }
    return $payload;
}

// ------------------------------------------------------------------
// GET /api/recetas-especiais
// ------------------------------------------------------------------
if ($method === 'GET' && !$recetaId) {
    $params     = $_GET;
    $where      = ['1=1'];
    $pagination = pagination_request($params);
    $bind       = [];
    $patientId = trim(is_string($params['patientId'] ?? null) ? $params['patientId'] : '');
    if ($patientId !== '') {
        $where[] = 'r.patient_id = ?';
        $bind[] = $patientId;
    }

    if (!empty($params['startDate'])) {
        $where[] = 'r.created_at >= ?';
        $bind[]  = $params['startDate'] . ' 00:00:00';
    }

    if (!empty($params['endDate'])) {
        $where[] = 'r.created_at <= ?';
        $bind[]  = $params['endDate'] . ' 23:59:59';
    }

    if (!empty($params['patient'])) {
        $where[] = "(p.name LIKE ? ESCAPE '!' OR p.identity_card LIKE ? ESCAPE '!')";
        $like    = '%' . strtr((string) $params['patient'], ['!' => '!!', '%' => '!%', '_' => '!_']) . '%';
        $bind[]  = $like;
        $bind[]  = $like;
    }

    $from = ' FROM recetas_especiais r
        JOIN patients p ON p.id = r.patient_id
        JOIN users   u ON u.id = r.user_id
        WHERE ' . implode(' AND ', $where);
    if ($pagination) {
        $count = $pdo->prepare('SELECT COUNT(*)' . $from);
        $count->execute($bind);
        $total  = (int) $count->fetchColumn();
        $window = pagination_window($pagination, $total);
    }

    $sql = '
        SELECT
            r.*,
            p.name AS patient_name, p.identity_card AS patient_identity_card,
            u.name AS user_name'
        . $from . '
        ORDER BY r.created_at DESC, r.id DESC';
    if ($pagination) {
        $sql .= ' LIMIT ' . $window['pageSize'] . ' OFFSET ' . $window['offset'];
    }

    $stmt = $pdo->prepare($sql);
    $stmt->execute($bind);
    $rows = $stmt->fetchAll();

    $result = array_map('formatRecetaEspecial', $rows);
    echo json_encode($pagination ? pagination_response($result, $total, $window) : $result);
    exit;
}

// ------------------------------------------------------------------
// POST /api/recetas-especiais
// ------------------------------------------------------------------
if ($method === 'POST') {
    $body      = json_decode(file_get_contents('php://input'), true) ?? [];
    $patientId = $body['patientId'] ?? '';

    if (!$patientId) {
        http_response_code(400);
        echo json_encode(['error' => 'Campos requeridos incompletos.']);
        exit;
    }

    $payload = recetaEspecialPayload($body);

    $pdo->beginTransaction();
    try {
        // El número oficial ANVISA se consume primero: si no hay pool
        // disponible, se aborta sin tocar el counter local ni crear la fila
        // — es un documento legal de substância controlada, no se emite
        // sin numeração real (ver server-php/api/sncr/README.md).
        $anvisaNumero = sncrConsumeNumero($pdo);
        if ($anvisaNumero === null) {
            $pdo->rollBack();
            http_response_code(422);
            echo json_encode(['error' => 'Não há numerações ANVISA disponíveis. Solicite um novo bloco antes de emitir receitas de controle especial.']);
            exit;
        }

        $pdo->exec("INSERT INTO receta_especial_counter (year) VALUES (YEAR(CURDATE()))
                    ON DUPLICATE KEY UPDATE seq = seq + 1");
        $row   = $pdo->query("SELECT seq FROM receta_especial_counter WHERE year = YEAR(CURDATE())")->fetch();
        $newId = 'RCE-' . date('Y') . '-' . str_pad((int)$row['seq'], 4, '0', STR_PAD_LEFT);

        try {
            // 20 columnas / 20 placeholders / 20 valores.
            $stmt = $pdo->prepare(
                'INSERT INTO recetas_especiais (
                    id, anvisa_numero, patient_id, user_id,
                    patient_address, patient_phone,
                    clinic_name, clinic_address, clinic_phone, clinic_cnpj,
                    medication_name, medication_concentration, medication_form,
                    medication_quantity, medication_posology,
                    token, access_code, validation_url, qr_content, signed_at
                 ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            );
            $stmt->execute([
                $newId, $anvisaNumero, $patientId, $userId,
                $payload['patientAddress'], $payload['patientPhone'],
                $payload['clinicName'], $payload['clinicAddress'], $payload['clinicPhone'], $payload['clinicCnpj'],
                $payload['medicationName'], $payload['medicationConcentration'], $payload['medicationForm'],
                $payload['medicationQuantity'], $payload['medicationPosology'],
                $payload['token'], $payload['accessCode'], $payload['validationUrl'],
                $payload['qrContent'], $payload['signedAt'],
            ]);
        } catch (PDOException $e) {
            // Compatibilidad si la migración de columnas de clínica aún no corrió.
            if (stripos($e->getMessage(), 'Unknown column') === false) throw $e;
            // 16 columnas / 16 placeholders / 16 valores.
            $stmt = $pdo->prepare(
                'INSERT INTO recetas_especiais (
                    id, anvisa_numero, patient_id, user_id,
                    patient_address, patient_phone,
                    medication_name, medication_concentration, medication_form,
                    medication_quantity, medication_posology,
                    token, access_code, validation_url, qr_content, signed_at
                 ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            );
            $stmt->execute([
                $newId, $anvisaNumero, $patientId, $userId,
                $payload['patientAddress'], $payload['patientPhone'],
                $payload['medicationName'], $payload['medicationConcentration'], $payload['medicationForm'],
                $payload['medicationQuantity'], $payload['medicationPosology'],
                $payload['token'], $payload['accessCode'], $payload['validationUrl'],
                $payload['qrContent'], $payload['signedAt'],
            ]);
        }

        if ($payload['via2'] !== null) {
            $pdo->prepare('UPDATE recetas_especiais SET via2 = ? WHERE id = ?')->execute([(int) (bool) $payload['via2'], $newId]);
        }
        $pdo->commit();
    } catch (Exception $e) {
        $pdo->rollBack();
        http_response_code(500);
        echo json_encode(['error' => 'Error al crear receita: ' . $e->getMessage()]);
        exit;
    }

    if (empty($payload['token'])) {
        generateVerificationInfo($pdo, 'recetas_especiais', 'recetas-especiais', $newId);
    }

    $stmt = $pdo->prepare('
        SELECT r.*, p.name AS patient_name, p.identity_card AS patient_identity_card, u.name AS user_name
        FROM recetas_especiais r
        JOIN patients p ON p.id = r.patient_id
        JOIN users   u ON u.id = r.user_id
        WHERE r.id = ?
    ');
    $stmt->execute([$newId]);
    $row = $stmt->fetch();

    http_response_code(201);
    echo json_encode(formatRecetaEspecial($row));
    exit;
}

// ------------------------------------------------------------------
// PUT /api/recetas-especiais/:id
// ------------------------------------------------------------------
if ($method === 'PUT' && $recetaId) {
    $body    = json_decode(file_get_contents('php://input'), true) ?? [];
    $payload = recetaEspecialPayload($body);

    try {
        $stmt = $pdo->prepare(
            'UPDATE recetas_especiais SET
                patient_address=?, patient_phone=?,
                clinic_name=?, clinic_address=?, clinic_phone=?, clinic_cnpj=?,
                medication_name=?, medication_concentration=?, medication_form=?,
                medication_quantity=?, medication_posology=?,
                token=?, access_code=?, validation_url=?, qr_content=?, signed_at=?, via2=COALESCE(?, via2)
             WHERE id=?'
        );
        $stmt->execute([
            $payload['patientAddress'], $payload['patientPhone'],
            $payload['clinicName'], $payload['clinicAddress'], $payload['clinicPhone'], $payload['clinicCnpj'],
            $payload['medicationName'], $payload['medicationConcentration'], $payload['medicationForm'],
            $payload['medicationQuantity'], $payload['medicationPosology'],
            $payload['token'], $payload['accessCode'], $payload['validationUrl'], $payload['qrContent'],
            $payload['signedAt'], $payload['via2'] === null ? null : (int) (bool) $payload['via2'],
            $recetaId,
        ]);
    } catch (PDOException $e) {
        // Compatibilidad si la migración de columnas de clínica aún no corrió.
        if (stripos($e->getMessage(), 'Unknown column') === false) throw $e;
        $stmt = $pdo->prepare(
            'UPDATE recetas_especiais SET
                patient_address=?, patient_phone=?,
                medication_name=?, medication_concentration=?, medication_form=?,
                medication_quantity=?, medication_posology=?,
                token=?, access_code=?, validation_url=?, qr_content=?, signed_at=?, via2=COALESCE(?, via2)
             WHERE id=?'
        );
        $stmt->execute([
            $payload['patientAddress'], $payload['patientPhone'],
            $payload['medicationName'], $payload['medicationConcentration'], $payload['medicationForm'],
            $payload['medicationQuantity'], $payload['medicationPosology'],
            $payload['token'], $payload['accessCode'], $payload['validationUrl'], $payload['qrContent'],
            $payload['signedAt'], $payload['via2'] === null ? null : (int) (bool) $payload['via2'],
            $recetaId,
        ]);
    }

    $stmt = $pdo->prepare('
        SELECT r.*, p.name AS patient_name, p.identity_card AS patient_identity_card, u.name AS user_name
        FROM recetas_especiais r
        JOIN patients p ON p.id = r.patient_id
        JOIN users   u ON u.id = r.user_id
        WHERE r.id = ?
    ');
    $stmt->execute([$recetaId]);
    $row = $stmt->fetch();

    if (!$row) {
        http_response_code(404);
        echo json_encode(['error' => 'Receita não encontrada.']);
        exit;
    }

    echo json_encode(formatRecetaEspecial($row));
    exit;
}

// ------------------------------------------------------------------
// DELETE /api/recetas-especiais/:id
// ------------------------------------------------------------------
if ($method === 'DELETE' && $recetaId) {
    $stmt = $pdo->prepare('DELETE FROM recetas_especiais WHERE id = ?');
    $stmt->execute([$recetaId]);
    echo json_encode(['success' => true, 'message' => 'Receita eliminada com êxito.']);
    exit;
}

http_response_code(404);
echo json_encode(['error' => 'Ruta no encontrada.']);
