<?php

/**
 * -------------------------------------------------------------------------
 * Stamp plugin for GLPI
 * Copyright (C) 2025 by the TICGAL Team.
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
 * @copyright Copyright (c) 2025 TICGAL team
 * @license   AGPL License 3.0 or (at your option) any later version
 *            http://www.gnu.org/licenses/agpl-3.0-standalone.html
 * @link      https://www.tic.gal
 * @since     2025
 * -------------------------------------------------------------------------
 */

use Glpi\Plugin\Hooks;
use GlpiPlugin\Stamp\Config as PluginConfig;
use GlpiPlugin\Stamp\Profile as PluginProfile;

define('PLUGIN_STAMP_VERSION', '0.1.0');
define('PLUGIN_STAMP_MIN_GLPI', '11.0.0');
define('PLUGIN_STAMP_MAX_GLPI', '11.0.99');

/**
 * Plugin_Version_stamp
 *
 * @return array
 */
function plugin_version_stamp(): array
{
    return [
        'name'          => 'Stamp',
        'version'       => PLUGIN_STAMP_VERSION,
        'author'        => '<a href="https://tic.gal">TICGAL</a>',
        'homepage'      => 'https://tic.gal',
        'license'       => 'AGPLv3+',
        'requirements'  => [
            'glpi' => [
                'min' => PLUGIN_STAMP_MIN_GLPI,
                'max' => PLUGIN_STAMP_MAX_GLPI,
            ],
            'php' => [
                'min' => '8.2',
            ],
        ],
    ];
}

/**
 * Plugin_Init_stamp
 *
 * @return void
 */
function plugin_init_stamp(): void
{
    /** @var array $PLUGIN_HOOKS */
    global $PLUGIN_HOOKS;

    if (Plugin::isPluginActive('stamp')) {
        Plugin::registerClass(PluginConfig::class, ['addtabon' => Config::class]);

        Plugin::registerClass(PluginProfile::class, ['addtabon' => Profile::class]);
    }

    $PLUGIN_HOOKS[Hooks::CONFIG_PAGE]['stamp'] = 'front/config.form.php';
}
