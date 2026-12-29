<?php
require_once __DIR__ . '/../../config/database.php';
require_once __DIR__ . '/../../middleware/cors.php';
require_once __DIR__ . '/../../middleware/auth.php';

setCorsHeaders();
header('Content-Type: application/json');

if ($_SERVER['REQUEST_METHOD'] !== 'PUT') {
    http_response_code(405);
    echo json_encode(['error' => 'Método no permitido.']);
    exit;
}

$userId = requireAuth();
$body   = json_decode(file_get_contents('php://input'), true) ?? [];
$pdo    = getDB();

if (is_array($body) && array_key_exists('profilePhoto', $body)) {
    $photo = $body['profilePhoto'];
    if ($photo !== null) {
        $prefix = 'data:image/jpeg;base64,';
        $bytes = is_string($photo) && strlen($photo) <= 100000 && str_starts_with($photo, $prefix)
            ? base64_decode(substr($photo, strlen($prefix)), true) : false;
        $image = $bytes !== false ? @getimagesizefromstring($bytes) : false;
        if (!$image || $image[2] !== IMAGETYPE_JPEG || $image[0] !== 256 || $image[1] !== 256
            || !str_ends_with($bytes, "\xFF\xD9")) {
            http_response_code(422);
            echo json_encode(['error' => 'Invalid profile photo.', 'code' => 'invalid_profile_photo']);
            exit;
        }
        $photo = $prefix . base64_encode($bytes);
    }
    $stmt = $pdo->prepare('UPDATE users SET profile_photo = ? WHERE id = ?');
    $stmt->execute([$photo, $userId]);
} else {
    $name  = trim($body['name'] ?? '');
    $email = trim($body['email'] ?? '');
    if (!$name || !$email) {
        http_response_code(400);
        echo json_encode(['error' => 'Nombre y email son requeridos.']);
        exit;
    }

    $stmt = $pdo->prepare('SELECT id FROM users WHERE email = ? AND id != ?');
    $stmt->execute([$email, $userId]);
    if ($stmt->fetch()) {
        http_response_code(400);
        echo json_encode(['error' => 'El correo ya está en uso por otro usuario.']);
        exit;
    }

    $stmt = $pdo->prepare('UPDATE users SET name = ?, email = ? WHERE id = ?');
    $stmt->execute([$name, $email, $userId]);
}

$stmt = $pdo->prepare('SELECT * FROM users WHERE id = ?');
$stmt->execute([$userId]);
$user = $stmt->fetch();

echo json_encode([
    'id'               => $user['id'],
    'name'             => $user['name'],
    'email'            => $user['email'],
    'specialty'        => $user['specialty'],
    'crmLicense'       => $user['crm_license'],
    'rqeSpecialty'     => $user['rqe_specialty'],
    'registrationDate' => $user['registration_date'],
    'profilePhoto'     => $user['profile_photo'] ?? null,
]);
