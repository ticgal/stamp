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
use PHPUnit\Framework\TestCase;
use Profile;
use Profile_User;
use ProfileRight;
use Session;
use User;

abstract class StampTestCase extends TestCase
{
    private static int $counter = 0;

    /** @var array<string,mixed> */
    private array $savedConfig = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->savedConfig = CoreConfig::getConfigurationValues('plugin:stamp');
    }

    protected function tearDown(): void
    {
        // Every test leaves the instance-wide settings exactly as it found them.
        CoreConfig::deleteConfigurationValues('plugin:stamp', array_keys(CoreConfig::getConfigurationValues('plugin:stamp')));
        CoreConfig::setConfigurationValues('plugin:stamp', $this->savedConfig);
        parent::tearDown();
    }

    /** The defaults with Stamp turned on (a fresh install starts inactive). */
    protected static function activeDefaults(): array
    {
        return ['enabled' => 1] + Config::defaults();
    }

    /** A complete, valid form submission (Stamp active) with the given overrides. */
    protected static function input(array $override = []): array
    {
        return array_replace(self::activeDefaults(), $override);
    }

    /** Replace the stored settings with exactly these keys. */
    protected function store(array $values): void
    {
        CoreConfig::deleteConfigurationValues('plugin:stamp', array_keys(CoreConfig::getConfigurationValues('plugin:stamp')));
        CoreConfig::setConfigurationValues('plugin:stamp', $values);
    }

    protected static function uid(string $prefix): string
    {
        return $prefix . ' ' . getmypid() . '-' . (++self::$counter) . '-' . bin2hex(random_bytes(3));
    }

    /** @param array<string,int> $rights */
    protected function createProfile(array $rights, string $interface = 'central'): int
    {
        $id = (int) (new Profile())->add(['name' => self::uid('stamp profile'), 'interface' => $interface]);
        $this->assertGreaterThan(0, $id);
        ProfileRight::updateProfileRights($id, $rights);
        return $id;
    }

    protected function createUser(int $profiles_id): int
    {
        $id = (int) (new User())->add(['name' => self::uid('stamp user')]);
        $this->assertGreaterThan(0, $id);
        (new Profile_User())->add(['users_id' => $id, 'profiles_id' => $profiles_id, 'entities_id' => 0, 'is_recursive' => 1]);
        return $id;
    }

    /**
     * Run $fn as the given user and profile. The session is always restored.
     *
     * @template T
     * @param callable(): T $fn
     * @return T
     */
    protected function asUser(int $users_id, int $profiles_id, callable $fn): mixed
    {
        $backup = $_SESSION;
        try {
            $user = new User();
            $user->getFromDB($users_id);
            $_SESSION['glpiID'] = $users_id;
            $_SESSION['glpiname'] = $user->fields['name'];
            Session::initEntityProfiles($users_id);
            Session::changeProfile($profiles_id);
            Session::changeActiveEntities(0, true);
            return $fn();
        } finally {
            $_SESSION = $backup;
        }
    }

    /**
     * Run $fn with no logged-in user, as on core pages rendered before login.
     *
     * @template T
     * @param callable(): T $fn
     * @return T
     */
    protected function withoutSession(callable $fn): mixed
    {
        $backup = $_SESSION;
        try {
            unset($_SESSION['glpiID'], $_SESSION['glpiname']);
            return $fn();
        } finally {
            $_SESSION = $backup;
        }
    }
}
