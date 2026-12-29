<?php
require_once __DIR__ . '/../../config/database.php';
require_once __DIR__ . '/../../middleware/cors.php';
require_once __DIR__ . '/../../middleware/auth.php';

setCorsHeaders();
header('Content-Type: application/json');

$userId = requireAuth();
$pdo    = getDB();
$method = $_SERVER['REQUEST_METHOD'];

// Extract optional :id from URL  /api/custom-exams/{id}
$pathParts = explode('/', trim(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH), '/'));
$lastPart  = end($pathParts);
$examId    = ($lastPart !== 'custom-exams' && $lastPart !== 'index.php') ? $lastPart : null;

$folders = ($_GET['resource'] ?? '') === 'folders';
$body = in_array($method, ['POST', 'PUT'], true)
    ? json_decode(file_get_contents('php://input'), true)
    : [];
$body = is_array($body) ? $body : [];

if ($folders && $method === 'GET' && !$examId) {
    $exams = $pdo->query('SELECT id, name, folder_id AS folderId FROM custom_exams ORDER BY created_at ASC, id');
    $groups = $pdo->query('SELECT id, name FROM custom_exam_folders ORDER BY name, id');
    echo json_encode(['exams' => $exams->fetchAll(), 'folders' => $groups->fetchAll()]);
    exit;
}

if ($folders && (($method === 'POST' && !$examId) || ($method === 'PUT' && $examId))) {
    $name = is_string($body['name'] ?? null) ? trim($body['name']) : '';
    if ($name === '' || mb_strlen($name, 'UTF-8') > 120) {
        http_response_code(400);
        echo json_encode(['error' => 'Informe um nome de pasta com até 120 caracteres.']);
        exit;
    }
    if ($method === 'POST') {
        $examId = 'folder-' . bin2hex(random_bytes(8));
        $stmt = $pdo->prepare('INSERT INTO custom_exam_folders (name, id) VALUES (?, ?)');
        http_response_code(201);
    } else {
        $stmt = $pdo->prepare('UPDATE custom_exam_folders SET name = ? WHERE id = ?');
    }
    $stmt->execute([$name, $examId]);
    if ($method === 'PUT' && $stmt->rowCount() === 0) {
        $exists = $pdo->prepare('SELECT 1 FROM custom_exam_folders WHERE id = ?');
        $exists->execute([$examId]);
        if (!$exists->fetchColumn()) {
            http_response_code(404);
            echo json_encode(['error' => 'Pasta não encontrada.']);
            exit;
        }
    }
    echo json_encode(['id' => $examId, 'name' => $name]);
    exit;
}

if ($folders && $method === 'DELETE' && $examId) {
    $stmt = $pdo->prepare('DELETE FROM custom_exam_folders WHERE id = ?');
    $stmt->execute([$examId]);
    echo json_encode(['success' => true]);
    exit;
}

if (!$folders && $method === 'PUT' && $examId) {
    $folderId = $body['folderId'] ?? null;
    if (!array_key_exists('folderId', $body) || ($folderId !== null && !is_string($folderId))) {
        http_response_code(400);
        echo json_encode(['error' => 'Pasta inválida.']);
        exit;
    }
    try {
        $stmt = $pdo->prepare('UPDATE custom_exams SET folder_id = ? WHERE id = ?');
        $stmt->execute([$folderId, $examId]);
    } catch (PDOException $error) {
        if (($error->errorInfo[1] ?? null) !== 1452) throw $error;
        http_response_code(409);
        echo json_encode(['error' => 'A pasta não está mais disponível.']);
        exit;
    }
    $stmt = $pdo->prepare('SELECT id, name, folder_id AS folderId FROM custom_exams WHERE id = ?');
    $stmt->execute([$examId]);
    $exam = $stmt->fetch();
    if (!$exam) {
        http_response_code(404);
        echo json_encode(['error' => 'Estudo não encontrado.']);
        exit;
    }
    echo json_encode($exam);
    exit;
}

// ------------------------------------------------------------------
// GET /api/custom-exams
// ------------------------------------------------------------------
if ($method === 'GET' && !$examId) {
    $stmt = $pdo->query('SELECT id, name FROM custom_exams ORDER BY created_at ASC');
    echo json_encode($stmt->fetchAll());
    exit;
}

// ------------------------------------------------------------------
// POST /api/custom-exams
// ------------------------------------------------------------------
if (!$folders && $method === 'POST' && !$examId) {
    $name = trim($body['name'] ?? '');

    if (!$name) {
        http_response_code(400);
        echo json_encode(['error' => 'El nombre del estudio es requerido.']);
        exit;
    }

    $id = 'custom-' . bin2hex(random_bytes(8));

    $stmt = $pdo->prepare('INSERT INTO custom_exams (id, name, created_by) VALUES (?, ?, ?)');
    $stmt->execute([$id, $name, $userId]);

    http_response_code(201);
    echo json_encode(['id' => $id, 'name' => $name]);
    exit;
}

// ------------------------------------------------------------------
// DELETE /api/custom-exams/:id
// ------------------------------------------------------------------
if (!$folders && $method === 'DELETE' && $examId) {
    $stmt = $pdo->prepare('DELETE FROM custom_exams WHERE id = ?');
    $stmt->execute([$examId]);
    echo json_encode(['success' => true]);
    exit;
}

http_response_code(404);
echo json_encode(['error' => 'Ruta no encontrada.']);
