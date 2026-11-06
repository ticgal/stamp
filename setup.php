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
        'requirements' => [
            'glpi' => ['min' => '12.0.0', 'max' => '12.0.99'],
            'php' => ['min' => '8.3'],
        ],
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
