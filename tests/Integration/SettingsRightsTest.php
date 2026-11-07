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
use Glpi\Exception\Http\AccessDeniedHttpException;
use GlpiPlugin\Stamp\Settings;

/** The Stamp tab under Setup > General and the save endpoint are gated by core `config` UPDATE. */
final class SettingsRightsTest extends StampTestCase
{
    private function tabName(): string
    {
        return (new Settings())->getTabNameForItem(new CoreConfig());
    }

    private function renderTab(): string
    {
        ob_start();
        try {
            Settings::displayTabContentForItem(new CoreConfig());
        } finally {
            $html = (string) ob_get_clean();
        }
        return $html;
    }

    public function testConfigUpdateSeesAndRendersTheTab(): void
    {
        $profile = $this->createProfile([CoreConfig::$rightname => READ | UPDATE]);
        $user = $this->createUser($profile);
        $this->assertNotSame('', $this->asUser($user, $profile, fn() => $this->tabName()));
        $html = $this->asUser($user, $profile, fn() => $this->renderTab());
        $this->assertMatchesRegularExpression('/\bid="?stamp-text\b/', $html);
        $this->assertStringContainsString('/plugins/stamp/front/config.form.php', $html);
    }

    public static function deniedProfiles(): iterable
    {
        yield 'central, config READ only' => [[CoreConfig::$rightname => READ], 'central'];
        yield 'central, no config right' => [[CoreConfig::$rightname => 0], 'central'];
        yield 'self-service' => [[CoreConfig::$rightname => 0], 'helpdesk'];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('deniedProfiles')]
    public function testOthersGetNoTabAndCannotRenderIt(array $rights, string $interface): void
    {
        $profile = $this->createProfile($rights, $interface);
        $user = $this->createUser($profile);
        $this->assertSame('', $this->asUser($user, $profile, fn() => $this->tabName()));
        // The tab is loaded over AJAX, so the renderer must check the right itself.
        $this->expectException(AccessDeniedHttpException::class);
        $this->asUser($user, $profile, fn() => $this->renderTab());
    }

    public function testValidationFlashIsShownOnceThenCleared(): void
    {
        $_SESSION['plugin_stamp_form'] = [
            'config' => ['custom_text' => 'Unsaved <draft>'] + \GlpiPlugin\Stamp\Config::read(),
            'error' => 'At least one field has an incorrect value',
        ];
        $html = $this->renderTab();
        $this->assertStringContainsString('At least one field has an incorrect value', $html);
        $this->assertStringContainsString('Unsaved &lt;draft&gt;', $html);
        $this->assertArrayNotHasKey('plugin_stamp_form', $_SESSION);
        $this->assertStringNotContainsString('At least one field has an incorrect value', $this->renderTab());
    }

    /**
     * Security audit 05 SEV-01: the save endpoint runs core's settings checks before writing.
     */
    public function testSaveEndpointChecksRightsBeforeWriting(): void
    {
        $source = (string) file_get_contents(dirname(__DIR__, 2) . '/front/config.form.php');
        $write = strpos($source, 'setConfigurationValues');
        $this->assertNotFalse($write);
        foreach (['Session::checkRight(Config::$rightname, UPDATE)', '(new Config())->checkGlobal(UPDATE)'] as $gate) {
            $position = strpos($source, $gate);
            $this->assertNotFalse($position, "$gate is missing");
            $this->assertLessThan($write, $position, "$gate must run before the write");
        }
    }

    /**
     * Security audit 05 SEV-01: on GLPI 12, checkGlobal(UPDATE) on Config also requires re-authentication.
     * GLPI 11 has none, like core's own settings save.
     */
    public function testConfigRequiresReauthenticationOnGlpi12(): void
    {
        if (version_compare(GLPI_VERSION, '12.0.0-dev', '<')) {
            $this->markTestSkipped('GLPI 11 has no re-authentication.');
        }
        $this->assertTrue((new \ReflectionMethod(CoreConfig::class, 'itemTypeRequiresReauthentication'))->invoke(null));
    }
}
