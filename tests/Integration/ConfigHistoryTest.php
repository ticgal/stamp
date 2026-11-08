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

namespace GlpiPlugin\Stamp\Tests\Integration;

use Config as CoreConfig;
use GlpiPlugin\Stamp\Config;
use Log;

/**
 * Saving Stamp settings leaves a trace in Setup > General > Historical: core logs every changed
 * `plugin:stamp` value on the Config item with id 1, the same as for its own settings.
 */
final class ConfigHistoryTest extends StampTestCase
{
    private function lastLogId(): int
    {
        global $DB;
        $row = $DB->request(['SELECT' => ['MAX' => 'id AS id'], 'FROM' => Log::getTable()])->current();
        return (int) ($row['id'] ?? 0);
    }

    /** @return list<array{old_value: string, new_value: string, user_name: string}> */
    private function stampLogsSince(int $id): array
    {
        global $DB;
        $rows = [];
        foreach (
            $DB->request([
                'SELECT' => ['old_value', 'new_value', 'user_name'],
                'FROM'   => Log::getTable(),
                'WHERE'  => [
                    'id'        => ['>', $id],
                    'itemtype'  => CoreConfig::class,
                    'items_id'  => 1,
                    'old_value' => ['LIKE', '% (plugin:stamp) %'],
                ],
                'ORDER'  => 'id',
            ]) as $row
        ) {
            $rows[] = $row;
        }
        return $rows;
    }

    /** Same path as front/config.form.php: validate the posted values against the saved ones, then store them. */
    private function save(array $post): void
    {
        CoreConfig::setConfigurationValues('plugin:stamp', Config::validate($post, Config::read()));
    }

    public function testEachChangedSettingIsLoggedWithUserAndOldAndNewValue(): void
    {
        $this->store(self::input(['rotation' => 30, 'position' => 'center']));
        $before = $this->lastLogId();

        $this->save(self::input(['rotation' => '45', 'position' => 'top-left']));

        $logs = $this->stampLogsSince($before);
        $this->assertSame(
            [
                ['rotation (plugin:stamp) 30', '45'],
                ['position (plugin:stamp) center', 'top-left'],
            ],
            array_map(static fn(array $log): array => [$log['old_value'], $log['new_value']], $logs),
            'Only the two changed settings are logged, in save order.',
        );
        foreach ($logs as $log) {
            $this->assertStringContainsString((string) $_SESSION['glpiname'], $log['user_name']);
        }
    }

    public function testSavingUnchangedSettingsLogsNothing(): void
    {
        $this->store(self::input());
        $before = $this->lastLogId();

        $this->save(self::input());

        $this->assertSame([], $this->stampLogsSince($before));
    }

    public function testInstallLogsSettingsAddedByAnUpgrade(): void
    {
        $this->store(array_diff_key(self::input(), ['show_on_login' => true]));
        $before = $this->lastLogId();

        $this->assertTrue(plugin_stamp_install());

        $this->assertSame(
            [['show_on_login (plugin:stamp) ', '1']],
            array_map(static fn(array $log): array => [$log['old_value'], $log['new_value']], $this->stampLogsSince($before)),
        );
    }
}
