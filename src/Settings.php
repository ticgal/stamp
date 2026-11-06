<?php

/**
 * -------------------------------------------------------------------------
 * Stamp plugin for GLPI
 * Copyright (C) 2026 by the TICGAL Team.
 * https://www.tic.gal
 * -------------------------------------------------------------------------
 * LICENSE
 * This file is part of the Stamp plugin.
 * Stamp plugin is free software; you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation; either version 3 of the License, or
 * (at your option) any later version.
 * Stamp plugin is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 * You should have received a copy of the GNU General Public License
 * along with Stamp. If not, see <http://www.gnu.org/licenses/>.
 * -------------------------------------------------------------------------
 * @package   stamp
 * @author    the TICGAL team
 * @copyright Copyright (c) 2026 TICGAL team
 * @license   AGPL License 3.0 or (at your option) any later version
 *            http://www.gnu.org/licenses/agpl-3.0-standalone.html
 * @link      https://www.tic.gal
 * @since     2026
 * -------------------------------------------------------------------------
 */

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
        return $item instanceof \Config && \Session::haveRight(\Config::$rightname, UPDATE)
            ? self::createTabEntry('Stamp', 0, null, 'ti ti-rubber-stamp') : '';
    }

    public static function displayTabContentForItem(\CommonGLPI $item, $tabnum = 1, $withtemplate = 0): bool
    {
        if (!$item instanceof \Config || !\Plugin::isPluginActive('stamp')) {
            return false;
        }
        // Tab AJAX requests must enforce the same permission as the save endpoint.
        \Session::checkRight(\Config::$rightname, UPDATE);
        $submitted = $_SESSION['plugin_stamp_form'] ?? null;
        unset($_SESSION['plugin_stamp_form']);
        \Glpi\Application\View\TemplateRenderer::getInstance()->display('@stamp/config.html.twig', [
            'config' => $submitted['config'] ?? Config::read(),
            'error' => $submitted['error'] ?? null,
            'environments' => Config::environments(),
            'preset_colors' => Config::presetColors(),
            'action' => \Html::getPrefixedUrl('/plugins/stamp/front/config.form.php'),
        ]);
        return true;
    }

    public static function getSettingsUrl(): string
    {
        return \Html::getPrefixedUrl('/front/config.form.php?forcetab=' . rawurlencode(self::class . '$1'));
    }
}
