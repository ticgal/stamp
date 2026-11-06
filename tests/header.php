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
    public static int|false $userId = false;
    public static int $entityId = 0;
    public static function getLoginUserID(): int|false { return self::$userId; }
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

// {url} formatting drops scheme, route, query, fragment and trailing slash; it is empty without a request.
check(Header::formatUrl('testing.example.com:8443', '/glpi') === 'testing.example.com:8443/glpi', 'URL should keep host, port and base path');
check(Header::formatUrl('glpi.example.com', '') === 'glpi.example.com', 'Root install should have no trailing slash');
check(Header::formatUrl('glpi.example.com', '/glpi/') === 'glpi.example.com/glpi', 'Base path slashes should be normalized');
unset($_SERVER['REQUEST_URI']);
check(Header::currentUrl() === '', 'URL should be empty outside an HTTP request');

// Inactive: only the switch is published, so nothing renders and no identity or label leaks.
Config::$values['plugin:stamp']['enabled'] = '0';
foreach ([false, true] as $isAnonymous) {
    $inactive = json_decode((string) new Header($isAnonymous), true, 512, JSON_THROW_ON_ERROR);
    check($inactive === ['enabled' => false], 'Inactive payload should contain only the switch');
}
Config::$values['plugin:stamp']['enabled'] = '1';
check(json_decode((string) new Header(false), true, 512, JSON_THROW_ON_ERROR)['enabled'] === true, 'Active payload should be flagged enabled');

// Show on login off: pre-login pages publish only the switch; logged-in pages still render.
Config::$values['plugin:stamp']['show_on_login'] = '0';
check(json_decode((string) new Header(true), true, 512, JSON_THROW_ON_ERROR) === ['enabled' => false], 'Hidden on login should publish only the switch');
$loggedIn = json_decode((string) new Header(false), true, 512, JSON_THROW_ON_ERROR);
check($loggedIn['enabled'] === true && !array_key_exists('show_on_login', $loggedIn), 'Logged-in pages should still render without the login flag');
// Pages core renders without a session through the standard header hook (404, public FAQ).
Session::$userId = false;
check(json_decode((string) new Header(false), true, 512, JSON_THROW_ON_ERROR) === ['enabled' => false], 'Standard header without a session should follow Show on login');
Config::$values['plugin:stamp']['show_on_login'] = '1';
$noSession = json_decode((string) new Header(false), true, 512, JSON_THROW_ON_ERROR);
check($noSession['enabled'] === true && $noSession['text'] === '<b></b> / ', 'Standard header without a session should omit identity');
Session::$userId = 7;
check(json_decode((string) new Header(true), true, 512, JSON_THROW_ON_ERROR)['enabled'] === true, 'Shown on login should render on anonymous pages');

// Presets publish their fixed color; custom text publishes the saved color.
Config::$values['plugin:stamp']['color'] = '#123456';
check(json_decode((string) new Header(false), true, 512, JSON_THROW_ON_ERROR)['color'] === '#123456', 'Custom text should use the saved color');
Config::$values['plugin:stamp']['environment'] = 'testing';
check(json_decode((string) new Header(false), true, 512, JSON_THROW_ON_ERROR)['color'] === '#ffa500', 'Testing preset should ignore the saved color');

echo "Header checks passed\n";
