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

/** Settings stored in glpi_configs (context plugin:stamp), install merge and uninstall cleanup. */
final class ConfigStorageTest extends StampTestCase
{
    public function testStoredSettingsAreRead(): void
    {
        $this->store(['enabled' => '0', 'environment' => 'development'] + Config::defaults());
        $config = Config::read();
        $this->assertSame(0, $config['enabled']);
        $this->assertSame('development', $config['environment']);
    }

    public function testKeysAddedInLaterVersionsReadAsDefaults(): void
    {
        $this->store(array_diff_key(Config::defaults(), array_flip(['enabled', 'show_on_login', 'banner_text_color'])));
        $config = Config::read();
        // A missing switch reads as the install default: inactive.
        $this->assertSame(0, $config['enabled']);
        $this->assertSame(1, $config['show_on_login']);
        $this->assertSame('auto', $config['banner_text_color']);
    }

    public function testCorruptStoredSettingsFallBackToDefaultsAsAWhole(): void
    {
        $this->store(['environment' => 'nope', 'color' => 'url(javascript:bad)'] + Config::defaults());
        $this->assertSame(Config::defaults(), Config::read());
    }

    public function testInstallKeepsExistingSettingsAndAddsMissingOnes(): void
    {
        $this->store(['color' => '#123456', 'environment' => 'custom', 'custom_text' => 'Kept']);
        $this->assertTrue(plugin_stamp_install());
        $stored = CoreConfig::getConfigurationValues('plugin:stamp');
        $this->assertSame('#123456', $stored['color']);
        $this->assertSame('Kept', $stored['custom_text']);
        $this->assertSame('1', (string) $stored['show_on_login']);
        $this->assertEqualsCanonicalizing(array_keys(Config::defaults()), array_keys($stored));
    }

    public function testUninstallDeletesOnlyStampKeys(): void
    {
        $this->store(Config::defaults() + ['unrelated' => 'kept']);
        $this->assertTrue(plugin_stamp_uninstall());
        $this->assertSame(['unrelated' => 'kept'], CoreConfig::getConfigurationValues('plugin:stamp'));
    }
}
