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

use GlpiPlugin\Stamp\Config;
use GlpiPlugin\Stamp\Header;

/** The JSON payload published in the page header (meta stamp-config). */
final class HeaderTest extends StampTestCase
{
    private function payload(bool $anonymous): array
    {
        return json_decode((string) new Header($anonymous), true, 512, JSON_THROW_ON_ERROR);
    }

    private function storeCustom(string $text, array $extra = []): void
    {
        $this->store(array_replace(self::activeDefaults(), ['environment' => 'custom', 'custom_text' => $text], $extra));
    }

    public function testLoggedInPayloadExpandsEntityAndUsername(): void
    {
        $this->storeCustom('{entity} / {username}');
        $payload = $this->payload(false);
        $this->assertTrue($payload['enabled']);
        $this->assertSame('Root entity / glpi', $payload['text']);
        $this->assertArrayNotHasKey('custom_text', $payload);
        $this->assertArrayNotHasKey('show_on_login', $payload);
    }

    public function testEntityIsResolvedWhenRendered(): void
    {
        $this->storeCustom('{entity}');
        $entityId = (int) (new \Entity())->add(['name' => self::uid('stamp entity'), 'entities_id' => 0]);
        $this->assertGreaterThan(0, $entityId);
        $header = new Header(false);
        $backup = $_SESSION;
        try {
            \Session::changeActiveEntities($entityId);
            $this->assertStringStartsWith('Root entity > stamp entity', json_decode((string) $header, true)['text']);
        } finally {
            $_SESSION = $backup;
        }
    }

    public function testAnonymousPagePayloadCarriesNoIdentity(): void
    {
        $this->storeCustom('<b>{entity}</b> / {username}');
        $payload = $this->payload(true);
        $this->assertSame('<b></b> / ', $payload['text']);
        $this->assertStringNotContainsString('glpi', json_encode($payload, JSON_THROW_ON_ERROR));
    }

    public function testFreshInstallDefaultsPublishNothing(): void
    {
        $this->store(Config::defaults());
        $this->assertSame(['enabled' => false], $this->payload(false));
        $this->assertSame(['enabled' => false], $this->payload(true));
    }

    public function testInactivePublishesOnlyTheSwitch(): void
    {
        $this->store(['enabled' => 0] + self::activeDefaults());
        $this->assertSame(['enabled' => false], $this->payload(false));
        $this->assertSame(['enabled' => false], $this->payload(true));
    }

    public function testShowOnLoginOffHidesAnonymousPagesOnly(): void
    {
        $this->store(['show_on_login' => 0] + self::activeDefaults());
        $this->assertSame(['enabled' => false], $this->payload(true));
        $this->assertTrue($this->payload(false)['enabled']);
    }

    /** Security audit 05 SEV-02: core error pages and the public FAQ use the standard header without a session. */
    public function testStandardHeaderWithoutSessionFollowsShowOnLogin(): void
    {
        $this->storeCustom('{entity}/{username}', ['show_on_login' => 0]);
        $this->assertSame(['enabled' => false], $this->withoutSession(fn() => $this->payload(false)));

        $this->storeCustom('{entity}/{username}', ['show_on_login' => 1]);
        $payload = $this->withoutSession(fn() => $this->payload(false));
        $this->assertTrue($payload['enabled']);
        $this->assertSame('/', $payload['text']);
    }

    public function testPresetPublishesItsFixedColor(): void
    {
        $this->store(['environment' => 'testing', 'color' => '#123456'] + self::activeDefaults());
        $this->assertSame('#ffa500', $this->payload(false)['color']);
        $this->storeCustom('QA', ['color' => '#123456']);
        $this->assertSame('#123456', $this->payload(false)['color']);
    }

    public function testUrlFormatting(): void
    {
        $this->assertSame('testing.example.com:8443/glpi', Header::formatUrl('testing.example.com:8443', '/glpi'));
        $this->assertSame('glpi.example.com', Header::formatUrl('glpi.example.com', ''));
        $this->assertSame('glpi.example.com/glpi', Header::formatUrl('glpi.example.com', '/glpi/'));
    }

    public function testUrlIsEmptyOutsideAWebRequest(): void
    {
        $backup = $_SERVER['REQUEST_URI'] ?? null;
        unset($_SERVER['REQUEST_URI']);
        try {
            $this->assertSame('', Header::currentUrl());
        } finally {
            if ($backup !== null) {
                $_SERVER['REQUEST_URI'] = $backup;
            }
        }
    }
}
