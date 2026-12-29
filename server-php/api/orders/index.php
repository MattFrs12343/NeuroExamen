<?php
require_once __DIR__ . '/../../config/database.php';
require_once __DIR__ . '/../../middleware/cors.php';
require_once __DIR__ . '/../../middleware/auth.php';
require_once __DIR__ . '/../../lib/signing.php';
require_once __DIR__ . '/../../lib/pagination.php';

setCorsHeaders();
header('Content-Type: application/json');

$userId = requireAuth();
$pdo    = getDB();
$method = $_SERVER['REQUEST_METHOD'];

// Extract optional :id from URL  e.g. /api/orders/PED-2026-0001
$pathParts = explode('/', trim(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH), '/'));
$lastPart  = end($pathParts);
$orderId   = ($lastPart !== 'orders' && $lastPart !== 'index.php') ? $lastPart : null;

// Helper: format a DB row + exams array into frontend shape
function formatOrder(array $row, array $examIds, ?array $examDescriptions, ?array $customExams): array {
    return [
        'id'               => $row['id'],
        'patientId'        => $row['patient_id'],
        'patientName'      => $row['patient_name'],
        'patientIdentityCard' => $row['patient_identity_card'],
        'patientPhone'     => $row['patient_phone']      ?: null,
        'date'             => $row['date'],
        'codeCID'          => $row['code_cid'],
        'clinicName'       => $row['clinic_name']       ?: null,
        'clinicSecretaria' => $row['clinic_secretaria'] ?: null,
        'clinicSistema'    => $row['clinic_sistema']    ?: null,
        'clinicAddress'    => $row['clinic_address']    ?: null,
        'clinicPhone'      => $row['clinic_phone']      ?: null,
        'clinicCnpj'       => $row['clinic_cnpj']       ?: null,
        'observations'     => $row['observations']  ?: null,
        'status'           => $row['status'],
        'exams'            => $examIds,
        'examDescriptions' => $examDescriptions ?: null,
        'customExams'      => $customExams      ?: null,
        'printMode'        => $row['print_mode']    ?: null,
        'createdBy'        => $row['user_name'],
        'token'            => $row['token']          ?: null,
        'accessCode'       => $row['access_code']    ?: null,
        'validationUrl'    => $row['validation_url'] ?: null,
    ];
}

/**
 * Valida el modo de impresión de un pedido con justificación médica.
 * Cualquier valor ausente/desconocido queda en NULL (que el frontend y el
 * PDF firmado interpretan como 'both', el comportamiento histórico).
 */
function normalizePrintMode($value): ?string {
    return in_array($value, ['justification', 'order', 'both'], true) ? $value : null;
}

// Helper: fetch exam ids for an order
function getExamIds(PDO $pdo, string $orderId): array {
    $s = $pdo->prepare('SELECT exam_id FROM order_exams WHERE order_id = ?');
    $s->execute([$orderId]);
    return array_column($s->fetchAll(), 'exam_id');
}

// Batch only the orders returned by the current filters. Each order keeps its
// exam list, including an empty array when it has no exams.
function getExamIdsByOrder(PDO $pdo, array $orderIds): array {
    $byOrder = [];
    foreach (array_chunk($orderIds, 500) as $chunk) {
        $placeholders = implode(',', array_fill(0, count($chunk), '?'));
        $stmt = $pdo->prepare("SELECT order_id, exam_id FROM order_exams WHERE order_id IN ($placeholders) ORDER BY order_id, exam_id");
        $stmt->execute($chunk);
        while ($row = $stmt->fetch()) {
            $byOrder[$row['order_id']][] = $row['exam_id'];
        }
    }
    return $byOrder;
}

// Helper: generate UUID v4
function uuidv4(): string {
    return sprintf('%04x%04x-%04x-%04x-%04x-%04x%04x%04x',
        mt_rand(0, 0xffff), mt_rand(0, 0xffff),
        mt_rand(0, 0xffff),
        mt_rand(0, 0x0fff) | 0x4000,
        mt_rand(0, 0x3fff) | 0x8000,
        mt_rand(0, 0xffff), mt_rand(0, 0xffff), mt_rand(0, 0xffff)
    );
}

// Helper: upsert exams into catalog
function upsertExams(PDO $pdo, array $examIds, array $customExamsMap): void {
    $check  = $pdo->prepare('SELECT id FROM exams WHERE id = ?');
    $insert = $pdo->prepare('INSERT IGNORE INTO exams (id, category, name) VALUES (?, ?, ?)');
    foreach ($examIds as $eid) {
        $check->execute([$eid]);
        if (!$check->fetch()) {
            $name     = $customExamsMap[$eid]['name']     ?? $eid;
            $category = $customExamsMap[$eid]['category'] ?? 'custom';
            $insert->execute([$eid, $category, $name]);
        }
    }
}

// ------------------------------------------------------------------
// GET /api/orders
// ------------------------------------------------------------------
if ($method === 'GET' && !$orderId) {
    $params     = $_GET;
    $where      = ['1=1'];
    $pagination = pagination_request($params);
    $bind       = [];

    if (!empty($params['status']) && $params['status'] !== 'Todos') {
        $where[] = 'o.status = ?';
        $bind[]  = $params['status'];
    }

    if (!empty($params['patientId'])) {
        $where[] = 'o.patient_id = ?';
        $bind[]  = trim((string) $params['patientId']);
    }

    if (!empty($params['startDate'])) {
        $where[] = 'o.date >= ?';
        $bind[]  = $params['startDate'];
    }

    if (!empty($params['endDate'])) {
        $where[] = 'o.date <= ?';
        $bind[]  = $params['endDate'];
    }

    $patientQuery = trim(is_string($params['patient'] ?? null) ? $params['patient'] : '');
    if ($patientQuery !== '') {
        $where[] = "(p.name LIKE ? ESCAPE '!' OR p.identity_card LIKE ? ESCAPE '!')";
        $like = '%' . strtr($patientQuery, ['!' => '!!', '%' => '!%', '_' => '!_']) . '%';
        $bind[]  = $like;
        $bind[]  = $like;
    }

    $from = ' FROM orders o
        JOIN patients p ON p.id = o.patient_id
        JOIN users u ON u.id = o.user_id
        WHERE ' . implode(' AND ', $where);
    if ($pagination) {
        $count = $pdo->prepare('SELECT COUNT(*)' . $from);
        $count->execute($bind);
        $total  = (int) $count->fetchColumn();
        $window = pagination_window($pagination, $total);
    }

    $sql = '
        SELECT
            o.id, o.patient_id, o.user_id, o.date, o.code_cid, o.patient_phone, o.clinic_name,
            o.clinic_secretaria, o.clinic_sistema, o.clinic_address, o.clinic_phone, o.clinic_cnpj,
            o.token, o.access_code, o.validation_url,
            o.observations, o.status, o.custom_exams, o.exam_descriptions, o.print_mode, o.created_at,
            p.name AS patient_name, p.identity_card AS patient_identity_card,
            u.name AS user_name'
        . $from . ' ORDER BY o.created_at DESC, o.id DESC';
    if ($pagination) {
        $sql .= ' LIMIT ' . $window['pageSize'] . ' OFFSET ' . $window['offset'];
    }

    $stmt = $pdo->prepare($sql);
    $stmt->execute($bind);
    $rows = $stmt->fetchAll();

    $examIdsByOrder = getExamIdsByOrder($pdo, array_column($rows, 'id'));
    $result = [];
    foreach ($rows as $row) {
        $examIds          = $examIdsByOrder[$row['id']] ?? [];
        $examDescriptions = $row['exam_descriptions'] ? json_decode($row['exam_descriptions'], true) : null;
        $customExams      = $row['custom_exams']      ? json_decode($row['custom_exams'],      true) : null;
        $result[]         = formatOrder($row, $examIds, $examDescriptions, $customExams);
    }

    echo json_encode($pagination ? pagination_response($result, $total, $window) : $result);
    exit;
}

// ------------------------------------------------------------------
// POST /api/orders
// ------------------------------------------------------------------
if ($method === 'POST') {
    $body            = json_decode(file_get_contents('php://input'), true) ?? [];
    $patientId       = $body['patientId']       ?? '';
    $date            = $body['date']            ?? '';
    $codeCID         = $body['codeCID']         ?? '';
    $patientPhone    = $body['patientPhone']    ?? null;
    $clinicName      = $body['clinicName']      ?? null;
    $clinicSecretaria = $body['clinicSecretaria'] ?? null;
    $clinicSistema   = $body['clinicSistema']   ?? null;
    $clinicAddress   = $body['clinicAddress']   ?? null;
    $clinicPhone     = $body['clinicPhone']     ?? null;
    $clinicCnpj      = $body['clinicCnpj']      ?? null;
    $observations    = $body['observations']    ?? null;
    $status          = $body['status']          ?? 'Pendiente';
    $examIds         = $body['exams']           ?? [];
    $examDescriptions = $body['examDescriptions'] ?? null;
    $customExams     = $body['customExams']      ?? null;
    $printMode       = normalizePrintMode($body['printMode'] ?? null);

    if (!$patientId || !$date || empty($examIds)) {
        http_response_code(400);
        echo json_encode(['error' => 'Campos requeridos incompletos.']);
        exit;
    }

    // Generate order ID inside a transaction to avoid race conditions
    $pdo->beginTransaction();
    try {
        // Lock table counter for atomic increment
        $pdo->exec("INSERT INTO order_counter (year) VALUES (YEAR(CURDATE()))
                    ON DUPLICATE KEY UPDATE seq = seq + 1");
        $row   = $pdo->query("SELECT seq FROM order_counter WHERE year = YEAR(CURDATE())")->fetch();
        $newId = 'PED-' . date('Y') . '-' . str_pad((int)$row['seq'], 4, '0', STR_PAD_LEFT);

        upsertExams($pdo, $examIds, $customExams ?? []);

        $stmt = $pdo->prepare(
            'INSERT INTO orders (
                id, patient_id, user_id, date, code_cid, patient_phone, clinic_name,
                clinic_secretaria, clinic_sistema, clinic_address, clinic_phone, clinic_cnpj,
                observations, status, exam_descriptions, custom_exams, print_mode
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([
            $newId, $patientId, $userId, $date, $codeCID, $patientPhone,
            $clinicName, $clinicSecretaria, $clinicSistema, $clinicAddress, $clinicPhone, $clinicCnpj,
            $observations, $status,
            $examDescriptions ? json_encode($examDescriptions) : null,
            $customExams      ? json_encode($customExams)      : null,
            $printMode,
        ]);

        $pivot = $pdo->prepare('INSERT INTO order_exams (order_id, exam_id) VALUES (?, ?)');
        foreach ($examIds as $eid) {
            $pivot->execute([$newId, $eid]);
        }

        $pdo->commit();
    } catch (Exception $e) {
        $pdo->rollBack();
        http_response_code(500);
        echo json_encode(['error' => 'Error al crear pedido: ' . $e->getMessage()]);
        exit;
    }

    // Link de verificación pública disponible desde la creación, no solo al
    // firmar — así "Enviar por WhatsApp" siempre tiene algo que mandar.
    generateVerificationInfo($pdo, 'orders', 'orders', $newId);

    // Fetch patient + user for response
    $stmt = $pdo->prepare('
        SELECT o.*, p.name AS patient_name, p.identity_card AS patient_identity_card, u.name AS user_name
        FROM orders o
        JOIN patients p ON p.id = o.patient_id
        JOIN users   u ON u.id = o.user_id
        WHERE o.id = ?
    ');
    $stmt->execute([$newId]);
    $row = $stmt->fetch();

    http_response_code(201);
    echo json_encode(formatOrder($row, $examIds, $examDescriptions, $customExams));
    exit;
}

// ------------------------------------------------------------------
// PUT /api/orders/:id
// ------------------------------------------------------------------
if ($method === 'PUT' && $orderId) {
    $body            = json_decode(file_get_contents('php://input'), true) ?? [];
    $date            = $body['date']            ?? '';
    $codeCID         = $body['codeCID']         ?? '';
    $patientPhone    = $body['patientPhone']    ?? null;
    $clinicName      = $body['clinicName']      ?? null;
    $clinicSecretaria = $body['clinicSecretaria'] ?? null;
    $clinicSistema   = $body['clinicSistema']   ?? null;
    $clinicAddress   = $body['clinicAddress']   ?? null;
    $clinicPhone     = $body['clinicPhone']     ?? null;
    $clinicCnpj      = $body['clinicCnpj']      ?? null;
    $observations    = $body['observations']    ?? null;
    $status          = $body['status']          ?? 'Pendiente';
    $examIds         = $body['exams']           ?? [];
    $examDescriptions = $body['examDescriptions'] ?? null;
    $customExams     = $body['customExams']      ?? null;
    $printMode       = normalizePrintMode($body['printMode'] ?? null);

    if (empty($examIds)) {
        http_response_code(400);
        echo json_encode(['error' => 'Debe incluir al menos un examen.']);
        exit;
    }

    upsertExams($pdo, $examIds, $customExams ?? []);

    // Atomic update inside a transaction
    $pdo->beginTransaction();
    try {
        $del = $pdo->prepare('DELETE FROM order_exams WHERE order_id = ?');
        $del->execute([$orderId]);

        $upd = $pdo->prepare(
            'UPDATE orders SET
                date=?, code_cid=?, patient_phone=?, clinic_name=?,
                clinic_secretaria=?, clinic_sistema=?, clinic_address=?, clinic_phone=?, clinic_cnpj=?,
                observations=?, status=?, exam_descriptions=?, custom_exams=?, print_mode=COALESCE(?, print_mode)
             WHERE id=?'
        );
        $upd->execute([
            $date, $codeCID, $patientPhone, $clinicName,
            $clinicSecretaria, $clinicSistema, $clinicAddress, $clinicPhone, $clinicCnpj,
            $observations, $status,
            $examDescriptions ? json_encode($examDescriptions) : null,
            $customExams      ? json_encode($customExams)      : null,
            $printMode,
            $orderId,
        ]);

        $pivot = $pdo->prepare('INSERT INTO order_exams (order_id, exam_id) VALUES (?, ?)');
        foreach ($examIds as $eid) {
            $pivot->execute([$orderId, $eid]);
        }

        $pdo->commit();
    } catch (Exception $e) {
        $pdo->rollBack();
        http_response_code(500);
        echo json_encode(['error' => 'Error al actualizar pedido: ' . $e->getMessage()]);
        exit;
    }

    $stmt = $pdo->prepare('
        SELECT o.*, p.name AS patient_name, p.identity_card AS patient_identity_card, u.name AS user_name
        FROM orders o
        JOIN patients p ON p.id = o.patient_id
        JOIN users   u ON u.id = o.user_id
        WHERE o.id = ?
    ');
    $stmt->execute([$orderId]);
    $row = $stmt->fetch();

    echo json_encode(formatOrder($row, $examIds, $examDescriptions, $customExams));
    exit;
}

// ------------------------------------------------------------------
// DELETE /api/orders/:id
// ------------------------------------------------------------------
if ($method === 'DELETE' && $orderId) {
    $stmt = $pdo->prepare('DELETE FROM orders WHERE id = ?');
    $stmt->execute([$orderId]);
    echo json_encode(['success' => true, 'message' => 'Pedido eliminado con éxito.']);
    exit;
}

http_response_code(404);
echo json_encode(['error' => 'Ruta no encontrada.']);
