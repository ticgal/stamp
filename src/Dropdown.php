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

namespace GlpiPlugin\Stamp;

use CommonDropdown;
use GlpiPlugin\Stamp\Traits\InstallableTable;
use Migration;
use Session;

class Dropdown extends CommonDropdown
{
    use InstallableTable;

    public static $rightname = "dropdown";

    /**
     * {@inheritDoc}
     */
    public static function getTypeName($nb = 0): string
    {
        return _n('Stamp', 'Stamps', $nb, 'stamp');
    }

    /**
     * {@inheritDoc}
     */
    public function getAdditionalFields(): array
    {
        return [
            [
                'name'  => 'fieldname',
                'label' => __('Name'),
                'type'  => 'text',
            ],
        ];
    }

    /**
     * {@inheritDoc}
     */
    public function rawSearchOptions(): array
    {
        $tab = parent::rawSearchOptions();

        $tab[] = [
            'id'        => 'n', // n over 2, name, comment as default fields
            'table'     => self::getTable(),
            'field'     => 'fieldname',
            'name'      => __('Name'),
            'datatype'  => 'text',
        ];

        return $tab;
    }

    /**
     * install
     *
     * @param  Migration $migration
     * @return void
     */
    public static function install(Migration $migration): void
    {
        // `name` and `comment` are the columns CommonDropdown expects; `fieldname`
        // is the example extra column declared in getAdditionalFields() and
        // rawSearchOptions() above. Replace it with the real ones.
        self::createTableIfMissing($migration, self::getTable(), '
            `id` INT ' . self::keySign() . ' NOT NULL AUTO_INCREMENT,
            `name` VARCHAR(255) DEFAULT NULL,
            `comment` TEXT,
            `fieldname` VARCHAR(255) DEFAULT NULL,
            PRIMARY KEY (`id`),
            KEY `name` (`name`)
        ');

        // * Remove this line when the plugin is ready
        Session::addMessageAfterRedirect(
            sprintf(
                __('Plugin Stamp: %s not configured', 'stamp'),
                self::getTable(),
            ),
            false,
            WARNING,
        );
    }

    /**
     * uninstall
     *
     * @param  Migration $migration
     * @return void
     */
    public static function uninstall(Migration $migration): void
    {
        self::dropTable($migration, self::getTable());
    }
}
