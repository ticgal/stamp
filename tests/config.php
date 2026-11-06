<?php
declare(strict_types=1);

// Standalone focused checks; run with: php tests/config.php
function __($text, $domain = null) { return $text; }
final class Config
{
    public static array $values = [];
    public static function getConfigurationValues(string $key): array { return self::$values[$key] ?? []; }
    public static function setConfigurationValues(string $key, array $values): void { self::$values[$key] = array_replace(self::$values[$key] ?? [], $values); }
    public static function deleteConfigurationValues(string $key, array $names): void { foreach ($names as $name) unset(self::$values[$key][$name]); }
}
require_once __DIR__ . '/../hook.php';

function check(bool $condition, string $message): void
{
    if (!$condition) { throw new RuntimeException($message); }
}
function validInput(array $replace = []): array
{
    return array_replace(PluginStampConfig::defaults(), $replace);
}
function rejects(array $input, string $message): void
{
    try {
        PluginStampConfig::validate($input);
    } catch (InvalidArgumentException) {
        return;
    }
    throw new RuntimeException($message);
}

// All environment presets remain selectable and produce the expected labels.
foreach (['preproduction' => 'Preproduction', 'testing' => 'Testing', 'development' => 'Development'] as $preset => $label) {
    $config = PluginStampConfig::validate(validInput(['environment' => $preset]));
    check($config['environment'] === $preset && PluginStampConfig::text($config) === $label, "Preset $preset should work");
}
check(PluginStampConfig::validate(validInput(['environment' => 'custom', 'custom_text' => 'Custom QA']))['environment'] === 'custom', 'Custom should validate');

// 500 Unicode code points including supplementary characters are accepted.
$unicode = str_repeat("😀", 500);
check(PluginStampConfig::validate(validInput(['environment' => 'custom', 'custom_text' => $unicode]))['custom_text'] === $unicode, '500 code points should pass');
rejects(validInput(['custom_text' => $unicode . 'x']), '501 code points should fail');
rejects(validInput(['custom_text' => "\xff"]), 'Invalid UTF-8 should fail');
rejects(validInput(['environment' => 'custom', 'custom_text' => " \t\n"]), 'Blank custom text should fail');

// Reject missing and non-string selections, including array injection.
foreach (['environment', 'mode', 'position', 'banner_text_color'] as $field) {
    $input = validInput();
    unset($input[$field]);
    rejects($input, "Missing $field should fail");
    foreach ([[], ['testing'], true, 1, 'invalid'] as $bad) {
        rejects(validInput([$field => $bad]), "Invalid $field should fail");
    }
}
// All banner foreground choices validate; older stored settings acquire automatic contrast.
foreach (['auto', 'white', 'black'] as $choice) {
    check(PluginStampConfig::validate(validInput(['banner_text_color' => $choice]))['banner_text_color'] === $choice, "Banner choice $choice should pass");
}
Config::$values['plugin:stamp'] = ['color' => '#abcdef'];
check(PluginStampConfig::read()['banner_text_color'] === 'auto', 'Existing settings should acquire automatic contrast');
// Valid modes and positions are all accepted.
foreach (['both', 'banner', 'watermark'] as $mode) {
    check(PluginStampConfig::validate(validInput(['mode' => $mode]))['mode'] === $mode, "Mode $mode should pass");
}
foreach (['center', 'top-left', 'top-right', 'bottom-left', 'bottom-right'] as $position) {
    check(PluginStampConfig::validate(validInput(['position' => $position]))['position'] === $position, "Position $position should pass");
}

foreach (['#000000', '#ffffff', '#9a3412'] as $color) {
    check(PluginStampConfig::validate(validInput(['color' => $color]))['color'] === $color, "Color $color should pass");
}
foreach (['000000', '#12345', '#1234567', 'red', [], true] as $color) {
    rejects(validInput(['color' => $color]), 'Invalid color should fail');
}
foreach (['opacity' => [5, 50], 'size' => [20, 120], 'rotation' => [-60, 60]] as $field => [$low, $high]) {
    foreach ([$low, $high] as $bound) {
        check(PluginStampConfig::validate(validInput([$field => (string) $bound]))[$field] === $bound, "$field boundary should pass");
    }
    foreach ([$low - 1, $high + 1, '1.5', [], true, null] as $bad) {
        rejects(validInput([$field => $bad]), "Invalid $field value should fail");
    }
}

// Substitution is single pass and has a useful fallback for empty anonymous expansion.
$config = validInput(['environment' => 'custom', 'custom_text' => '{environment}|{entity}|{username}']);
check(PluginStampConfig::text($config, '{username}', 'alice') === 'Custom environment|{username}|alice', 'Substitution should be single pass');
$config['custom_text'] = '{entity}{username}';
check(PluginStampConfig::text($config) === 'Custom environment', 'Unavailable placeholders should retain a marker');

// Invalid stored values are ignored as a whole and return safe defaults.
Config::$values['plugin:stamp'] = ['environment' => ['bad'], 'color' => 'url(javascript:bad)'];
check(PluginStampConfig::read() === PluginStampConfig::defaults(), 'Corrupt stored config should use defaults');

// Reinstall preserves existing Stamp settings and adds missing defaults.
Config::$values['plugin:stamp'] = ['color' => '#123456', 'other' => 'kept'];
check(plugin_stamp_install(), 'Install should succeed');
check(Config::$values['plugin:stamp']['color'] === '#123456', 'Install should preserve settings');
check(Config::$values['plugin:stamp']['environment'] === 'testing', 'Install should fill defaults');
// Uninstall deletes Stamp keys but leaves unrelated keys intact.
check(plugin_stamp_uninstall(), 'Uninstall should succeed');
check(Config::$values['plugin:stamp'] === ['other' => 'kept'], 'Uninstall should preserve unrelated settings');

echo "Config checks passed\n";
