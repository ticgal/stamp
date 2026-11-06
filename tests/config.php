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
require_once __DIR__ . '/../src/Config.php';
require_once __DIR__ . '/../hook.php';

use GlpiPlugin\Stamp\Config as StampConfig;

function check(bool $condition, string $message): void
{
    if (!$condition) { throw new RuntimeException($message); }
}
function validInput(array $replace = []): array
{
    return array_replace(StampConfig::defaults(), $replace);
}
function rejects(array $input, string $message): void
{
    try {
        StampConfig::validate($input);
    } catch (InvalidArgumentException) {
        return;
    }
    throw new RuntimeException($message);
}

// All environment presets remain selectable and produce the expected labels.
foreach (['preproduction' => 'Preproduction', 'testing' => 'Testing', 'development' => 'Development'] as $preset => $label) {
    $config = StampConfig::validate(validInput(['environment' => $preset]));
    check($config['environment'] === $preset && StampConfig::text($config) === $label, "Preset $preset should work");
}
check(StampConfig::validate(validInput(['environment' => 'custom', 'custom_text' => 'Custom QA']))['environment'] === 'custom', 'Custom should validate');

// 500 Unicode code points including supplementary characters are accepted.
$unicode = str_repeat("😀", 500);
check(StampConfig::validate(validInput(['environment' => 'custom', 'custom_text' => $unicode]))['custom_text'] === $unicode, '500 code points should pass');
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
    check(StampConfig::validate(validInput(['banner_text_color' => $choice]))['banner_text_color'] === $choice, "Banner choice $choice should pass");
}
Config::$values['plugin:stamp'] = ['color' => '#abcdef'];
check(StampConfig::read()['banner_text_color'] === 'auto', 'Existing settings should acquire automatic contrast');
// Valid modes and positions are all accepted.
foreach (['both', 'banner', 'watermark'] as $mode) {
    check(StampConfig::validate(validInput(['mode' => $mode]))['mode'] === $mode, "Mode $mode should pass");
}
foreach (['center', 'top-left', 'top-right', 'bottom-left', 'bottom-right'] as $position) {
    check(StampConfig::validate(validInput(['position' => $position]))['position'] === $position, "Position $position should pass");
}

foreach (['#000000', '#ffffff', '#9a3412'] as $color) {
    check(StampConfig::validate(validInput(['color' => $color]))['color'] === $color, "Color $color should pass");
}
foreach (['000000', '#12345', '#1234567', 'red', [], true] as $color) {
    rejects(validInput(['color' => $color]), 'Invalid color should fail');
}
foreach (['opacity' => [5, 50], 'size' => [20, 120], 'rotation' => [-60, 60]] as $field => [$low, $high]) {
    foreach ([$low, $high] as $bound) {
        check(StampConfig::validate(validInput([$field => (string) $bound]))[$field] === $bound, "$field boundary should pass");
    }
    foreach ([$low - 1, $high + 1, '1.5', [], true, null] as $bad) {
        rejects(validInput([$field => $bad]), "Invalid $field value should fail");
    }
}

// Substitution is single pass and has a useful fallback for empty anonymous expansion.
$config = validInput(['environment' => 'custom', 'custom_text' => '{environment}|{entity}|{username}']);
check(StampConfig::text($config, '{username}', 'alice') === 'Custom environment|{username}|alice', 'Substitution should be single pass');
$config['custom_text'] = '{entity}{username}';
check(StampConfig::text($config) === 'Custom environment', 'Unavailable placeholders should retain a marker');

// {url} expands in the same single pass and stays literal.
$config = validInput(['environment' => 'custom', 'custom_text' => '{url} {username}']);
check(StampConfig::text($config, '', '{url}', 'testing.example.com:8443/glpi') === 'testing.example.com:8443/glpi {url}', 'URL placeholder should expand once');
$config['custom_text'] = '{url}';
check(StampConfig::text($config) === 'Custom environment', 'Empty URL outside a request should keep the fallback label');

// Active switch: explicit 0/1 only, defaulting to enabled.
check(StampConfig::defaults()['enabled'] === 1, 'Stamp should default to enabled');
foreach ([0, 1, '0', '1'] as $enabled) {
    check(StampConfig::validate(validInput(['enabled' => $enabled]))['enabled'] === (int) $enabled, "Enabled $enabled should pass");
}
foreach (['', '2', 'on', true, [], null] as $enabled) {
    rejects(validInput(['enabled' => $enabled]), 'Invalid enabled value should fail');
}
$missing = validInput();
unset($missing['enabled']);
rejects($missing, 'Missing enabled value should fail');
// Blank custom text is only required while the label is active.
check(StampConfig::validate(validInput(['enabled' => '0', 'environment' => 'custom', 'custom_text' => '']))['enabled'] === 0, 'Inactive custom label may be blank');
rejects(validInput(['enabled' => '1', 'environment' => 'custom', 'custom_text' => ' ']), 'Active custom label needs text');

// A preset form submits no custom text: the saved text is kept and still length-checked when submitted.
$preset = validInput(['environment' => 'development']);
unset($preset['custom_text']);
check(StampConfig::validate($preset, ['custom_text' => 'Kept draft'])['custom_text'] === 'Kept draft', 'Saved custom text should survive preset saves');
check(StampConfig::validate($preset)['custom_text'] === '', 'Missing custom text without saved text should be empty');
rejects(validInput(['environment' => 'development', 'custom_text' => str_repeat('x', 501)]), 'Submitted custom text keeps its limit');
$customMissing = validInput(['environment' => 'custom']);
unset($customMissing['custom_text']);
rejects($customMissing, 'Active custom label without submitted or saved text should fail');

// Stored settings from before the switch existed read as enabled.
Config::$values['plugin:stamp'] = array_diff_key(StampConfig::defaults(), ['enabled' => true]);
check(StampConfig::read()['enabled'] === 1, 'Existing installations should stay enabled');
Config::$values['plugin:stamp'] = ['enabled' => '0'] + StampConfig::defaults();
check(StampConfig::read()['enabled'] === 0, 'Stored disabled value should be read');

// Show on login: explicit 0/1 only, default on, and missing stored values read as on.
check(StampConfig::defaults()['show_on_login'] === 1, 'Show on login should default to on');
foreach ([0, 1, '0', '1'] as $value) {
    check(StampConfig::validate(validInput(['show_on_login' => $value]))['show_on_login'] === (int) $value, "Show on login $value should pass");
}
foreach (['', '2', 'on', true, [], null] as $value) {
    rejects(validInput(['show_on_login' => $value]), 'Invalid show on login value should fail');
}
$missing = validInput();
unset($missing['show_on_login']);
rejects($missing, 'Missing show on login value should fail');
Config::$values['plugin:stamp'] = array_diff_key(StampConfig::defaults(), ['show_on_login' => true]);
check(StampConfig::read()['show_on_login'] === 1, 'Existing installations should keep showing on login');

// Presets submit no color (disabled input): keep the saved color, then the default; a submitted color is still checked.
$noColor = validInput(['environment' => 'testing']);
unset($noColor['color']);
check(StampConfig::validate($noColor, ['color' => '#123456'])['color'] === '#123456', 'Saved color should survive preset saves');
check(StampConfig::validate($noColor)['color'] === StampConfig::defaults()['color'], 'Missing color without saved color should use the default');
rejects($noColor + ['color' => 'red'], 'Submitted color keeps its format check');

// Fixed preset colors; only custom text uses the saved color.
foreach (['preproduction' => '#c2410c', 'testing' => '#b45309', 'development' => '#15803d'] as $preset => $color) {
    check(StampConfig::displayColor(validInput(['environment' => $preset, 'color' => '#000000'])) === $color, "Preset $preset should use its fixed color");
}
check(StampConfig::displayColor(validInput(['environment' => 'custom', 'color' => '#abcdef'])) === '#abcdef', 'Custom text should use the saved color');

// Invalid stored values are ignored as a whole and return safe defaults.
Config::$values['plugin:stamp'] = ['environment' => ['bad'], 'color' => 'url(javascript:bad)'];
check(StampConfig::read() === StampConfig::defaults(), 'Corrupt stored config should use defaults');

// Reinstall preserves existing Stamp settings and adds missing defaults.
Config::$values['plugin:stamp'] = ['color' => '#123456', 'other' => 'kept'];
check(plugin_stamp_install(), 'Install should succeed');
check(Config::$values['plugin:stamp']['color'] === '#123456', 'Install should preserve settings');
check(Config::$values['plugin:stamp']['environment'] === 'testing', 'Install should fill defaults');
// Uninstall deletes Stamp keys but leaves unrelated keys intact.
check(plugin_stamp_uninstall(), 'Uninstall should succeed');
check(Config::$values['plugin:stamp'] === ['other' => 'kept'], 'Uninstall should preserve unrelated settings');

echo "Config checks passed\n";
