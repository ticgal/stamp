<?php
declare(strict_types=1);

use GlpiPlugin\Stamp\Config as StampConfig;
use GlpiPlugin\Stamp\Settings;

// GLPI 12 bootstraps legacy plugin routes before executing this file.
Session::checkRight('config', UPDATE);
if (!Plugin::isPluginActive('stamp')) {
    throw new Glpi\Exception\Http\NotFoundHttpException();
}

$config = StampConfig::read();
$error = null;
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    // GLPI 12 checks request origin in its controller listener before this runs.
    try {
        $config = StampConfig::validate($_POST);
        Config::setConfigurationValues('plugin:stamp', $config);
        Session::addMessageAfterRedirect(__('Settings saved.', 'stamp'));
        unset($_SESSION['plugin_stamp_form']);
        Html::redirect(Settings::getSettingsUrl());
    } catch (InvalidArgumentException $exception) {
        $error = $exception->getMessage();
        // Keep ordinary scalar fields for correction; ignore arrays and restore missing values.
        $safeInput = [];
        foreach (array_keys(StampConfig::defaults()) as $key) {
            if (isset($_POST[$key]) && is_scalar($_POST[$key])) {
                $safeInput[$key] = (string) $_POST[$key];
            }
        }
        $config = array_replace(StampConfig::defaults(), $safeInput);
        $_SESSION['plugin_stamp_form'] = ['config' => $config, 'error' => $error];
    }
}

Html::redirect(Settings::getSettingsUrl());
