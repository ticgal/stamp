<?php
declare(strict_types=1);

// Standalone header-context checks; run with: php tests/header.php
function __($text, $domain = null) { return $text; }
final class Config
{
    public static array $values = [];
    public static function getConfigurationValues(string $key): array { return self::$values[$key] ?? []; }
}
final class Session
{
    public static int $userId = 0;
    public static int $entityId = 0;
    public static function getLoginUserID(): int { return self::$userId; }
    public static function getActiveEntity(): int { return self::$entityId; }
}
final class Entity
{
    public array $fields = [];
    public function getFromDB(int $id): bool
    {
        $this->fields['completename'] = [1 => 'Original entity', 2 => 'Changed entity'][$id] ?? 'Unknown entity';
        return true;
    }
}
require_once __DIR__ . '/../src/Config.php';
require_once __DIR__ . '/../src/Header.php';

use GlpiPlugin\Stamp\Config as StampConfig;
use GlpiPlugin\Stamp\Header;

function check(bool $condition, string $message): void
{
    if (!$condition) { throw new RuntimeException($message); }
}

Config::$values['plugin:stamp'] = array_replace(StampConfig::defaults(), [
    'environment' => 'custom',
    'custom_text' => '<b>{entity}</b> / {username}',
]);
$_SESSION['glpiname'] = 'test-user';
Session::$userId = 7;
Session::$entityId = 1;
$header = new Header(false);
// Resolve the session/entity lazily, at serialization time.
Session::$entityId = 2;
$payload = json_decode((string) $header, true, 512, JSON_THROW_ON_ERROR);
check($payload['text'] === '<b>Changed entity</b> / test-user', 'Authenticated context should use the latest entity and username');
check(!array_key_exists('custom_text', $payload), 'Header payload should omit the unexpanded template');
check(json_encode($payload, JSON_THROW_ON_ERROR) !== false, 'Header payload should be JSON serializable plain text');

// Anonymous context must not expose session identity even when a session is present.
$anonymous = json_decode((string) new Header(true), true, 512, JSON_THROW_ON_ERROR);
check($anonymous['text'] === '<b></b> / ', 'Anonymous payload should omit entity and username');
check(!str_contains(json_encode($anonymous, JSON_THROW_ON_ERROR), 'test-user'), 'Anonymous JSON must not leak identity');

echo "Header checks passed\n";
