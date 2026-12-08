<?php
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

const ROOM_CODE_PATTERN = '/^[a-z0-9]{3}-[a-z0-9]{4}-[a-z0-9]{3}$/';

function respond(array $body, int $status = 200): void {
    http_response_code($status);
    echo json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

function room_directory(): string {
    $dir = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'data' . DIRECTORY_SEPARATOR . 'rooms';
    if (!is_dir($dir) && !mkdir($dir, 0750, true) && !is_dir($dir)) {
        respond(['ok' => false, 'error' => 'Room storage is unavailable.'], 500);
    }
    return $dir;
}

function normalize_code(string $code): string {
    $code = strtolower(trim($code));
    $code = preg_replace('/[^a-z0-9]/', '', $code) ?? '';
    if (strlen($code) !== 10) return '';
    return substr($code, 0, 3) . '-' . substr($code, 3, 4) . '-' . substr($code, 7, 3);
}

function initial_room(string $code): array {
    return ['code' => $code, 'createdAt' => time(), 'participants' => [], 'signals' => [], 'events' => [], 'eventSeq' => 0];
}

function initialize_room_file(string $path, string $code): bool {
    $handle = @fopen($path, 'x');
    if ($handle === false) return is_file($path);
    try {
        if (!flock($handle, LOCK_EX)) return false;
        $json = json_encode(initial_room($code), JSON_UNESCAPED_SLASHES);
        if ($json === false || fwrite($handle, $json) === false) return false;
        fflush($handle);
        flock($handle, LOCK_UN);
        return true;
    } finally {
        fclose($handle);
    }
}

function create_room(string $dir): array {
    for ($i = 0; $i < 10; $i++) {
        $raw = '';
        for ($j = 0; $j < 10; $j++) $raw .= 'abcdefghijklmnopqrstuvwxyz0123456789'[random_int(0, 35)];
        $code = substr($raw, 0, 3) . '-' . substr($raw, 3, 4) . '-' . substr($raw, 7, 3);
        $path = $dir . DIRECTORY_SEPARATOR . $code . '.json';
        $handle = @fopen($path, 'x');
        if ($handle === false) continue;
        try {
            if (!flock($handle, LOCK_EX)) respond(['ok' => false, 'error' => 'Could not lock the new meeting room.'], 500);
            $json = json_encode(initial_room($code), JSON_UNESCAPED_SLASHES);
            if ($json === false || fwrite($handle, $json) === false) {
                @unlink($path);
                respond(['ok' => false, 'error' => 'Could not create meeting room.'], 500);
            }
            fflush($handle);
            flock($handle, LOCK_UN);
            return ['code' => $code, 'url' => '../room.php?code=' . rawurlencode($code)];
        } finally {
            fclose($handle);
        }
    }
    respond(['ok' => false, 'error' => 'Could not generate a unique meeting code.'], 500);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') respond(['ok' => false, 'error' => 'Use POST with a JSON body.'], 405);
$input = json_decode((string)file_get_contents('php://input'), true);
if (!is_array($input)) respond(['ok' => false, 'error' => 'Invalid JSON request.'], 400);
$action = (string)($input['action'] ?? '');
$dir = room_directory();

if ($action === 'create') {
    $created = create_room($dir);
    respond(['ok' => true] + $created);
}
if ($action !== 'validate') respond(['ok' => false, 'error' => 'Unsupported action.'], 400);

$code = normalize_code((string)($input['code'] ?? ''));
if (!preg_match(ROOM_CODE_PATTERN, $code)) respond(['ok' => false, 'error' => 'Enter a valid meeting code.'], 422);
$path = $dir . DIRECTORY_SEPARATOR . $code . '.json';
if (!initialize_room_file($path, $code)) respond(['ok' => false, 'error' => 'Meeting room could not be opened.'], 500);
respond(['ok' => true, 'code' => $code, 'url' => '../room.php?code=' . rawurlencode($code)]);
