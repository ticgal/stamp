<?php
declare(strict_types=1);

require_once __DIR__ . '/inc/config.class.php';

function plugin_stamp_install(): bool
{
    $existing = Config::getConfigurationValues('plugin:stamp');
    Config::setConfigurationValues('plugin:stamp', $existing + PluginStampConfig::defaults());
    return true;
}

function plugin_stamp_uninstall(): bool
{
    Config::deleteConfigurationValues('plugin:stamp', array_keys(PluginStampConfig::defaults()));
    return true;
}
