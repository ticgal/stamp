<?php
declare(strict_types=1);

use Glpi\Plugin\Hooks;

require_once __DIR__ . '/inc/config.class.php';

define('PLUGIN_STAMP_VERSION', '0.1.0');

function plugin_version_stamp(): array
{
    return [
        'name' => 'Stamp',
        'version' => PLUGIN_STAMP_VERSION,
        'author' => 'Stamp contributors',
        'license' => 'GPLv3+',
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
    $PLUGIN_HOOKS['config_page']['stamp'] = 'front/config.form.php';
    $config = PluginStampConfig::read();
    $payload = $config;
    $entity = new Entity();
    $entityName = '';
    if (Session::getLoginUserID() && $entity->getFromDB(Session::getActiveEntity())) {
        $entityName = $entity->fields['completename'];
    }
    $payload['text'] = PluginStampConfig::text(
        $config,
        $entityName,
        Session::getLoginUserID() ? (string) ($_SESSION['glpiname'] ?? '') : ''
    );
    $tags = [['tag' => 'meta', 'properties' => [
        'name' => 'stamp-config',
        'content' => json_encode($payload, JSON_THROW_ON_ERROR | JSON_INVALID_UTF8_SUBSTITUTE),
    ]]];
    foreach ([Hooks::ADD_HEADER_TAG, Hooks::ADD_HEADER_TAG_ANONYMOUS_PAGE] as $hook) {
        $PLUGIN_HOOKS[$hook]['stamp'] = $tags;
    }
    foreach ([Hooks::ADD_CSS, Hooks::ADD_CSS_ANONYMOUS_PAGE] as $hook) {
        $PLUGIN_HOOKS[$hook]['stamp'] = 'css/stamp.css';
    }
    foreach ([Hooks::ADD_JAVASCRIPT, Hooks::ADD_JAVASCRIPT_ANONYMOUS_PAGE] as $hook) {
        $PLUGIN_HOOKS[$hook]['stamp'] = 'js/stamp.js';
    }
}
