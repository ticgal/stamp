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

namespace GlpiPlugin\Stamp\Traits;

use DBConnection;
use Migration;

/**
 * Creates and drops the tables owned by a plugin class, using the charset,
 * collation and primary key sign of the current installation.
 *
 * The using class only declares its columns; the default `uninstall()` drops its
 * table and can be overridden (a class owning several tables, or a table that
 * must survive the uninstall).
 */
trait InstallableTable
{
    /**
     * Primary key sign of the installation, to interpolate into column
     * definitions (`INT {$sign} NOT NULL ...`).
     */
    protected static function keySign(): string
    {
        return DBConnection::getDefaultPrimaryKeySignOption();
    }

    /**
     * Creates the table if it does not exist yet.
     *
     * @param string $columns column and index definitions, without the enclosing parentheses
     *
     * @return bool true if the table was created by this call, which lets the
     *              caller seed default rows only the first time
     */
    protected static function createTableIfMissing(Migration $migration, string $table, string $columns): bool
    {
        /** @var \DBmysql $DB */
        global $DB;

        if ($DB->tableExists($table)) {
            return false;
        }

        $migration->displayMessage("Installing $table");

        $DB->doQuery("CREATE TABLE `$table` ($columns)
            ENGINE=InnoDB DEFAULT CHARSET=" . DBConnection::getDefaultCharset() . '
            COLLATE=' . DBConnection::getDefaultCollation() . ' ROW_FORMAT=DYNAMIC;');

        return true;
    }

    protected static function dropTable(Migration $migration, string $table): void
    {
        /** @var \DBmysql $DB */
        global $DB;

        $migration->displayMessage("Uninstalling $table");
        $DB->doQuery("DROP TABLE IF EXISTS `$table`");
    }
}
