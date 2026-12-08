<?php
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function api_response(array $body, int $status = 200): void {
    http_response_code($status);
    echo json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

function clean_text(mixed $value, int $max = 200): string {
    if (!is_string($value)) return '';
    $value = trim(strip_tags($value));
    return function_exists('mb_substr') ? mb_substr($value, 0, $max, 'UTF-8') : substr($value, 0, $max);
}

function with_room(string $code, callable $callback): never {
    if (!preg_match('/^[a-z0-9]{3}-[a-z0-9]{4}-[a-z0-9]{3}$/', $code)) api_response(['ok' => false, 'error' => 'Invalid meeting code.'], 422);
    $dir = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'data' . DIRECTORY_SEPARATOR . 'rooms';
    if (!is_dir($dir) && !mkdir($dir, 0750, true) && !is_dir($dir)) api_response(['ok' => false, 'error' => 'Room storage is unavailable.'], 500);
    $path = $dir . DIRECTORY_SEPARATOR . $code . '.json';
    $handle = @fopen($path, 'c+');
    if ($handle === false) api_response(['ok' => false, 'error' => 'Could not open room storage.'], 500);
    try {
        if (!flock($handle, LOCK_EX)) api_response(['ok' => false, 'error' => 'Could not lock room storage.'], 500);
        rewind($handle);
        $raw = stream_get_contents($handle);
        if ($raw === false) api_response(['ok' => false, 'error' => 'Could not read room storage.'], 500);
        $room = $raw ? json_decode($raw, true) : null;
        if ($raw !== '' && !is_array($room)) api_response(['ok' => false, 'error' => 'Room data is invalid.'], 500);
        if (!is_array($room)) $room = ['code' => $code, 'createdAt' => time(), 'participants' => [], 'signals' => [], 'events' => [], 'eventSeq' => 0];
        foreach (['participants', 'signals', 'events'] as $key) if (!isset($room[$key]) || !is_array($room[$key])) $room[$key] = [];
        if (!isset($room['eventSeq'])) $room['eventSeq'] = 0;
        $result = $callback($room);
        $json = json_encode($room, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        if ($json === false) api_response(['ok' => false, 'error' => 'Could not encode room data.'], 500);
        rewind($handle);
        if (!ftruncate($handle, 0) || fwrite($handle, $json) === false) api_response(['ok' => false, 'error' => 'Could not save room data.'], 500);
        fflush($handle);
        flock($handle, LOCK_UN);
        api_response(['ok' => true] + (is_array($result) ? $result : []));
    } finally {
        fclose($handle);
    }
}

function add_event(array &$room, string $type, array $data, string $from, string $name): void {
    $room['eventSeq']++;
    $room['events'][] = ['id' => $room['eventSeq'], 'type' => $type, 'from' => $from, 'name' => $name, 'data' => $data, 'time' => time()];
    if (count($room['events']) > 500) $room['events'] = array_slice($room['events'], -350);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') api_response(['ok' => false, 'error' => 'Use POST with a JSON body.'], 405);
$input = json_decode((string)file_get_contents('php://input'), true);
if (!is_array($input)) api_response(['ok' => false, 'error' => 'Invalid JSON request.'], 400);
$action = (string)($input['action'] ?? '');
$code = strtolower((string)($input['code'] ?? ''));
$pid = preg_replace('/[^a-f0-9-]/i', '', (string)($input['participantId'] ?? '')) ?? '';

with_room($code, function (array &$room) use ($action, $input, $pid): array {
    $now = time();
    foreach ($room['participants'] as $id => $participant) {
        if (($participant['lastSeen'] ?? 0) < $now - 15) {
            unset($room['participants'][$id], $room['signals'][$id]);
            foreach ($room['signals'] as &$queue) $queue = array_values(array_filter($queue, static fn($item) => ($item['from'] ?? '') !== $id));
            unset($queue);
            add_event($room, 'user_left', ['participantId' => $id], $id, (string)($participant['name'] ?? 'Participant'));
        }
    }

    if ($action === 'join') {
        $name = clean_text($input['name'] ?? '', 40);
        if ($name === '') $name = 'Google User';
        $id = bin2hex(random_bytes(16));
        $room['participants'][$id] = ['id' => $id, 'name' => $name, 'mic' => !empty($input['mic']), 'camera' => !empty($input['camera']), 'screen' => false, 'hand' => false, 'lastSeen' => $now];
        $room['signals'][$id] = [];
        add_event($room, 'user_joined', ['participant' => $room['participants'][$id]], $id, $name);
        return ['participantId' => $id, 'participants' => array_values($room['participants']), 'eventCursor' => (int)$room['eventSeq']];
    }
    if ($pid === '' || !isset($room['participants'][$pid])) api_response(['ok' => false, 'error' => 'Participant is not in this meeting.'], 404);
    $participant = &$room['participants'][$pid];
    if ($action === 'heartbeat') {
        $participant['lastSeen'] = $now;
        foreach (['mic', 'camera', 'screen', 'hand'] as $state) if (array_key_exists($state, $input)) $participant[$state] = (bool)$input[$state];
        $cursor = max(0, (int)($input['eventCursor'] ?? 0));
        $events = array_values(array_filter($room['events'], static fn($event) => ($event['id'] ?? 0) > $cursor && ($event['from'] ?? '') !== $pid));
        $signals = $room['signals'][$pid] ?? [];
        $room['signals'][$pid] = [];
        return ['participant' => $participant, 'participants' => array_values($room['participants']), 'signals' => $signals, 'events' => $events, 'eventCursor' => (int)$room['eventSeq']];
    }
    if ($action === 'signal') {
        $to = preg_replace('/[^a-f0-9-]/i', '', (string)($input['to'] ?? '')) ?? '';
        if (!isset($room['participants'][$to]) || $to === $pid) api_response(['ok' => false, 'error' => 'Signal recipient is unavailable.'], 404);
        $signal = $input['signal'] ?? null;
        if (!is_array($signal) || !in_array(($signal['type'] ?? ''), ['offer', 'answer', 'candidate'], true)) api_response(['ok' => false, 'error' => 'Invalid WebRTC signal.'], 422);
        $room['signals'][$to][] = ['from' => $pid, 'signal' => $signal, 'time' => $now];
        if (count($room['signals'][$to]) > 200) $room['signals'][$to] = array_slice($room['signals'][$to], -150);
        return [];
    }
    if ($action === 'event') {
        $type = (string)($input['type'] ?? '');
        if (!in_array($type, ['chat', 'reaction', 'caption', 'screen_share', 'hand'], true)) api_response(['ok' => false, 'error' => 'Unsupported meeting event.'], 422);
        $data = is_array($input['data'] ?? null) ? $input['data'] : [];
        if ($type === 'chat') {
            $message = clean_text($data['message'] ?? '', 1000);
            if ($message === '') api_response(['ok' => false, 'error' => 'Message cannot be empty.'], 422);
            $data = ['message' => $message];
        } elseif ($type === 'reaction') {
            $emoji = clean_text($data['emoji'] ?? '', 12);
            if ($emoji === '') api_response(['ok' => false, 'error' => 'Reaction is required.'], 422);
            $data = ['emoji' => $emoji];
        } elseif ($type === 'caption') {
            $text = clean_text($data['text'] ?? '', 300);
            if ($text === '') return [];
            $data = ['text' => $text];
        } elseif ($type === 'screen_share' || $type === 'hand') {
            $state = (bool)($data['active'] ?? false);
            if ($type === 'screen_share') $participant['screen'] = $state; else $participant['hand'] = $state;
            $data = ['active' => $state];
        }
        add_event($room, $type, $data, $pid, (string)$participant['name']);
        return [];
    }
    if ($action === 'leave') {
        $name = (string)$participant['name'];
        unset($room['participants'][$pid], $room['signals'][$pid]);
        foreach ($room['signals'] as &$queue) $queue = array_values(array_filter($queue, static fn($item) => ($item['from'] ?? '') !== $pid));
        unset($queue);
        add_event($room, 'user_left', ['participantId' => $pid], $pid, $name);
        return [];
    }
    api_response(['ok' => false, 'error' => 'Unsupported signaling action.'], 400);
});
