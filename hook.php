<?php
declare(strict_types=1);

use GlpiPlugin\Stamp\Config as StampConfig;

function plugin_stamp_install(): bool
{
    $existing = Config::getConfigurationValues('plugin:stamp');
    Config::setConfigurationValues('plugin:stamp', $existing + StampConfig::defaults());
    return true;
}

function plugin_stamp_uninstall(): bool
{
    Config::deleteConfigurationValues('plugin:stamp', array_keys(StampConfig::defaults()));
    return true;
}
