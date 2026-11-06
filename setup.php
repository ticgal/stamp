<?php
declare(strict_types=1);

use Glpi\Plugin\Hooks;

use GlpiPlugin\Stamp\Header;
use GlpiPlugin\Stamp\Settings;

define('PLUGIN_STAMP_VERSION', '0.1.0');

function plugin_version_stamp(): array
{
    return [
        'name' => 'Stamp',
        'version' => PLUGIN_STAMP_VERSION,
        'author' => 'TICGAL',
        'license' => 'AGPLv3+',
        'requirements' => ['glpi' => ['min' => '12.0.0', 'max' => '12.0.99']],
    ];
}

function plugin_init_stamp(): void
{
    global $PLUGIN_HOOKS;
    $PLUGIN_HOOKS['csrf_compliant']['stamp'] = true;
    if (!Plugin::isPluginActive('stamp')) {
        return;
    }
    Plugin::registerClass(Settings::class, ['addtabon' => Config::class]);
    $PLUGIN_HOOKS['config_page']['stamp'] = '../../front/config.form.php?forcetab=' . rawurlencode(Settings::class . '$1');
    // Resolve context when Twig renders the header, after request/session changes.
    foreach ([Hooks::ADD_HEADER_TAG => false, Hooks::ADD_HEADER_TAG_ANONYMOUS_PAGE => true] as $hook => $anonymous) {
        $PLUGIN_HOOKS[$hook]['stamp'] = [[
            'tag' => 'meta',
            'properties' => ['name' => 'stamp-config', 'content' => new Header($anonymous)],
        ]];
    }
    foreach ([Hooks::ADD_CSS, Hooks::ADD_CSS_ANONYMOUS_PAGE] as $hook) {
        $PLUGIN_HOOKS[$hook]['stamp'] = 'css/stamp.css';
    }
    foreach ([Hooks::ADD_JAVASCRIPT, Hooks::ADD_JAVASCRIPT_ANONYMOUS_PAGE] as $hook) {
        $PLUGIN_HOOKS[$hook]['stamp'] = 'js/stamp.js';
    }
}
