<?php
declare(strict_types=1);

// GLPI 12 bootstraps legacy plugin routes before executing this file.
Session::checkRight('config', UPDATE);
if (!Plugin::isPluginActive('stamp')) {
    throw new Glpi\Exception\Http\NotFoundHttpException();
}

$config = PluginStampConfig::read();
$error = null;
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    // The GLPI request listener checks CSRF before this controller runs.
    try {
        $config = PluginStampConfig::validate($_POST);
        Config::setConfigurationValues('plugin:stamp', $config);
        Session::addMessageAfterRedirect(__('Settings saved.', 'stamp'));
        Html::redirect(Plugin::getWebDir('stamp') . '/front/config.form.php');
    } catch (InvalidArgumentException $exception) {
        $error = $exception->getMessage();
    }
}

Html::header('Stamp', $_SERVER['PHP_SELF'], 'config', 'plugins');
Glpi\Application\View\TemplateRenderer::getInstance()->display('@stamp/config.html.twig', [
    'config' => $config,
    'environments' => PluginStampConfig::environments(),
    'error' => $error,
    'action' => Plugin::getWebDir('stamp') . '/front/config.form.php',
]);
Html::footer();
