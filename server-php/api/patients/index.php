<?php
require_once __DIR__ . '/../../config/database.php';
require_once __DIR__ . '/../../middleware/cors.php';
require_once __DIR__ . '/../../middleware/auth.php';
require_once __DIR__ . '/../../lib/pagination.php';
require_once __DIR__ . '/../../lib/textCase.php';

setCorsHeaders();
header('Content-Type: application/json');

$userId = requireAuth();
$pdo    = getDB();
$method = $_SERVER['REQUEST_METHOD'];

// Extract optional :id from URL  /api/patients/{id}
$pathParts = explode('/', trim(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH), '/'));
$lastPart  = end($pathParts);
$patientId = ($lastPart !== 'patients' && $lastPart !== 'index.php') ? $lastPart : null;

// ------------------------------------------------------------------
// GET /api/patients
// ------------------------------------------------------------------
if ($method === 'GET' && !$patientId) {
    $params     = $_GET;
    $pagination = pagination_request($params);
    $where      = ['1=1'];
    $bind       = [];

    $exactName = trim(is_string($params['exactName'] ?? null) ? $params['exactName'] : '');
    if ($exactName !== '') {
        if (($params['compactName'] ?? '') === '1') {
            // Keep the existing compact-name lookup on MySQL 5.7, including stray punctuation.
            $compact = 'name';
            foreach (array_merge(range(9, 13), range(32, 47), range(58, 64), range(91, 96), range(123, 126)) as $code) {
                $compact = "REPLACE($compact, CHAR($code), '')";
            }
            $where[] = "$compact = ?";
        } else {
            $where[] = 'name = ?';
        }
        $bind[] = $exactName;
    } else {
        $search = trim(is_string($params['patient'] ?? $params['search'] ?? null) ? ($params['patient'] ?? $params['search']) : '');
        if ($search !== '') {
            $like = '%' . strtr($search, ['!' => '!!', '%' => '!%', '_' => '!_']) . '%';
            $identity = preg_replace('/[^a-zA-Z0-9]/', '', $search);
            $where[] = $identity !== ''
                ? "(name LIKE ? ESCAPE '!' OR identity_card LIKE ? ESCAPE '!' OR REPLACE(REPLACE(REPLACE(REPLACE(identity_card, '.', ''), '-', ''), '/', ''), ' ', '') LIKE ?)"
                : "(name LIKE ? ESCAPE '!' OR identity_card LIKE ? ESCAPE '!')";
            $bind[] = $like;
            $bind[] = $like;
            if ($identity !== '') $bind[] = '%' . $identity . '%';
        }
    }

    $origin = $params['origin'] ?? null;
    if ($origin === 'neuromobius') {
        $where[] = "(origin = 'neuromobius' OR origin IS NULL)";
    } elseif ($origin === 'neuroisbe') {
        $where[] = "origin = 'neuroisbe'";
    }

    $from = ' FROM patients WHERE ' . implode(' AND ', $where);
    if ($pagination) {
        $count = $pdo->prepare('SELECT COUNT(*)' . $from);
        $count->execute($bind);
        $total  = (int) $count->fetchColumn();
        $window = pagination_window($pagination, $total);
    }

    $sql = 'SELECT id, name, identity_card AS identityCard, age, origin, address'
        . $from . ' ORDER BY name ASC, id ASC';
    if ($pagination) {
        $sql .= ' LIMIT ' . $window['pageSize'] . ' OFFSET ' . $window['offset'];
    }
    $stmt = $pdo->prepare($sql);
    $stmt->execute($bind);
    $rows = $stmt->fetchAll();

    echo json_encode($pagination ? pagination_response($rows, $total, $window) : $rows);
    exit;
}

// Look up contact fields for a selected patient without loading document lists.
if ($method === 'GET' && $patientId && ($_GET['resource'] ?? '') === 'contact') {
    $lastWith = static function (array $sources, string $field) use ($pdo, $patientId): string {
        foreach ($sources as [$table, $date]) {
            $stmt = $pdo->prepare(
                "SELECT $field FROM $table WHERE patient_id = ? AND $field <> ''
                 ORDER BY $date DESC, id DESC LIMIT 1"
            );
            $stmt->execute([$patientId]);
            $value = $stmt->fetchColumn();
            if ($value !== false) return (string) $value;
        }
        return '';
    };

    echo json_encode([
        'phone' => $lastWith([
            ['formula_leite', 'first_consult_date'], ['atestados', 'issued_at'],
            ['recetas_especiais', 'signed_at'], ['encaminhamentos', 'date'],
            ['recetas', 'date'], ['orders', 'date'],
        ], 'patient_phone'),
        'address' => $lastWith([
            ['atestados', 'issued_at'], ['recetas_especiais', 'signed_at'], ['recetas', 'date'],
        ], 'patient_address'),
        'cpf' => $lastWith([['recetas', 'date']], 'patient_cpf'),
    ]);
    exit;
}

// ------------------------------------------------------------------
// POST /api/patients
// ------------------------------------------------------------------
if ($method === 'POST') {
    $body         = json_decode(file_get_contents('php://input'), true) ?? [];
    $name         = mb_strtoupper(cleanPatientName($body['name'] ?? ''), 'UTF-8');
    $identityCard = trim($body['identityCard'] ?? '');
    $age          = isset($body['age']) && $body['age'] !== '' ? (int)$body['age'] : null;
    $origin       = in_array($body['origin'] ?? null, ['neuromobius', 'neuroisbe'], true)
                        ? $body['origin']
                        : null;
    $address      = trim($body['address'] ?? '');
    $address      = $address !== '' ? $address : null;

    if (!$name) {
        http_response_code(400);
        echo json_encode(['error' => 'El nombre es requerido.']);
        exit;
    }

    // El documento es opcional; vacío / 'N/A' / placeholders 'NA-*' => NULL
    $identityCard = in_array($identityCard, ['', 'N/A'], true) || str_starts_with($identityCard, 'NA-')
        ? null : $identityCard;

    if ($identityCard !== null) {
        $stmt = $pdo->prepare('SELECT id, name, identity_card, age, origin, address FROM patients WHERE identity_card = ?');
        $stmt->execute([$identityCard]);
        $existing = $stmt->fetch();
        if ($existing) {
            // El documento ya existe: no es un error. Devolvemos el paciente
            // existente (200) para que el formulario que se estaba guardando
            // lo reutilice en vez de mostrar "Ya existe un paciente...".
            http_response_code(200);
            echo json_encode([
                'id'           => $existing['id'],
                'name'         => $existing['name'],
                'identityCard' => $existing['identity_card'],
                'age'          => $existing['age'] !== null ? (int)$existing['age'] : null,
                'origin'       => $existing['origin'],
                'address'      => $existing['address'],
            ]);
            exit;
        }
    }

    $id = sprintf('%04x%04x-%04x-%04x-%04x-%04x%04x%04x',
        mt_rand(0, 0xffff), mt_rand(0, 0xffff),
        mt_rand(0, 0xffff),
        mt_rand(0, 0x0fff) | 0x4000,
        mt_rand(0, 0x3fff) | 0x8000,
        mt_rand(0, 0xffff), mt_rand(0, 0xffff), mt_rand(0, 0xffff)
    );

    $stmt = $pdo->prepare('INSERT INTO patients (id, name, identity_card, age, origin, address) VALUES (?, ?, ?, ?, ?, ?)');
    $stmt->execute([$id, $name, $identityCard, $age, $origin, $address]);

    http_response_code(201);
    echo json_encode(['id' => $id, 'name' => $name, 'identityCard' => $identityCard, 'age' => $age, 'origin' => $origin, 'address' => $address]);
    exit;
}

// ------------------------------------------------------------------
// PUT /api/patients/:id
// ------------------------------------------------------------------
if ($method === 'PUT' && $patientId) {
    $body         = json_decode(file_get_contents('php://input'), true) ?? [];
    $name         = mb_strtoupper(cleanPatientName($body['name'] ?? ''), 'UTF-8');
    $identityCard = trim($body['identityCard'] ?? '');
    $age          = isset($body['age']) && $body['age'] !== '' ? (int)$body['age'] : null;
    $address      = trim($body['address'] ?? '');
    $address      = $address !== '' ? $address : null;

    $identityCard = in_array($identityCard, ['', 'N/A'], true) || str_starts_with($identityCard, 'NA-')
        ? null : $identityCard;

    $stmt = $pdo->prepare('UPDATE patients SET name = ?, identity_card = ?, age = ?, address = ? WHERE id = ?');
    $stmt->execute([$name, $identityCard, $age, $address, $patientId]);

    echo json_encode(['id' => $patientId, 'name' => $name, 'identityCard' => $identityCard, 'age' => $age, 'address' => $address]);
    exit;
}

// ------------------------------------------------------------------
// DELETE /api/patients/:id
// ------------------------------------------------------------------
if ($method === 'DELETE' && $patientId) {
    $stmt = $pdo->prepare('DELETE FROM patients WHERE id = ?');
    $stmt->execute([$patientId]);
    echo json_encode(['success' => true]);
    exit;
}

http_response_code(404);
echo json_encode(['error' => 'Ruta no encontrada.']);
