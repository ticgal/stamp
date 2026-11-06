<?php
declare(strict_types=1);

namespace GlpiPlugin\Stamp;

/** Stamp's tab in GLPI's general configuration. */
final class Settings extends \CommonGLPI
{
    public static function getTypeName($nb = 0): string
    {
        return 'Stamp';
    }

    public function getTabNameForItem(\CommonGLPI $item, $withtemplate = 0): string
    {
        return $item instanceof \Config && \Session::haveRight('config', UPDATE)
            ? self::createTabEntry('Stamp', 0, null, 'ti ti-rubber-stamp') : '';
    }

    public static function displayTabContentForItem(\CommonGLPI $item, $tabnum = 1, $withtemplate = 0): bool
    {
        if (!$item instanceof \Config || !\Plugin::isPluginActive('stamp')) {
            return false;
        }
        // Tab AJAX requests must enforce the same permission as the save endpoint.
        \Session::checkRight('config', UPDATE);
        $submitted = $_SESSION['plugin_stamp_form'] ?? null;
        unset($_SESSION['plugin_stamp_form']);
        \Glpi\Application\View\TemplateRenderer::getInstance()->display('@stamp/config.html.twig', [
            'config' => $submitted['config'] ?? Config::read(),
            'error' => $submitted['error'] ?? null,
            'environments' => Config::environments(),
            'action' => \Html::getPrefixedUrl('/plugins/stamp/front/config.form.php'),
        ]);
        return true;
    }

    public static function getSettingsUrl(): string
    {
        return \Html::getPrefixedUrl('/front/config.form.php?forcetab=' . rawurlencode(self::class . '$1'));
    }
}
