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

use GlpiPlugin\Stamp\Config;
use GlpiPlugin\Stamp\Dropdown;
use GlpiPlugin\Stamp\Profile;

/**
 * Classes owning a table, in installation order (catalogs first, relations
 * last). The uninstall walks the list backwards.
 *
 * @return list<class-string>
 */
function plugin_stamp_installable_classes(): array
{
    return [
        Dropdown::class,
        Config::class,
        Profile::class,
    ];
}

/**
 * Call all install methods of the plugin
 *
 * @return bool
 */
function plugin_stamp_install(): bool
{
    $migration = new Migration(PLUGIN_STAMP_VERSION);

    foreach (plugin_stamp_installable_classes() as $classname) {
        if (method_exists($classname, 'install')) {
            $classname::install($migration);
        }
    }

    $migration->executeMigration();

    return true;
}

/**
 * Call all uninstall methods of the plugin
 *
 * @return bool
 */
function plugin_stamp_uninstall(): bool
{
    $migration = new Migration(PLUGIN_STAMP_VERSION);

    foreach (array_reverse(plugin_stamp_installable_classes()) as $classname) {
        if (method_exists($classname, 'uninstall')) {
            $classname::uninstall($migration);
        }
    }

    $migration->executeMigration();

    return true;
}
