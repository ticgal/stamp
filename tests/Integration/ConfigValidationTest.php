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
use InvalidArgumentException;
use PHPUnit\Framework\Attributes\DataProvider;

/** Form validation: every value reaching storage is an allowlisted choice, a bounded integer or plain text. */
final class ConfigValidationTest extends StampTestCase
{
    public static function presets(): iterable
    {
        yield 'preproduction' => ['preproduction', 'Preproduction', '#e75623'];
        yield 'testing' => ['testing', 'Testing', '#ffa500'];
        yield 'development' => ['development', 'Development', '#48c063'];
    }

    #[DataProvider('presets')]
    public function testPresetsValidateWithLabelAndFixedColor(string $preset, string $label, string $color): void
    {
        $config = Config::validate(self::input(['environment' => $preset, 'color' => '#000000']));
        $this->assertSame($preset, $config['environment']);
        $this->assertSame($label, Config::text($config));
        $this->assertSame($color, Config::displayColor($config));
    }

    public function testCustomUsesItsSavedColor(): void
    {
        $config = Config::validate(self::input(['environment' => 'custom', 'custom_text' => 'QA', 'color' => '#abcdef']));
        $this->assertSame('#abcdef', Config::displayColor($config));
    }

    public function testDefaults(): void
    {
        // A fresh install must not show anything until an administrator turns Stamp on.
        $defaults = Config::defaults();
        $this->assertSame(0, $defaults['enabled']);
        $this->assertSame(1, $defaults['show_on_login']);
        $this->assertSame('custom', $defaults['environment']);
        $this->assertSame('{environment} {url}', $defaults['custom_text']);
        $this->assertSame('auto', $defaults['banner_text_color']);
        $this->assertSame($defaults, Config::validate($defaults));
    }

    public function testInactiveSaveKeepsEverySavedValue(): void
    {
        // While inactive the form disables every other field, so the browser submits only `enabled`.
        $saved = self::input(['environment' => 'custom', 'custom_text' => 'Kept', 'color' => '#abcdef', 'mode' => 'banner', 'opacity' => 20, 'show_on_login' => 0]);
        $config = Config::validate(['enabled' => '0'], Config::validate($saved));
        $this->assertSame(['enabled' => 0] + Config::validate($saved), $config);
    }

    public function testInactiveSaveStillChecksSubmittedValues(): void
    {
        $this->expectException(InvalidArgumentException::class);
        Config::validate(['enabled' => '0', 'mode' => 'nope'], Config::validate(self::input()));
    }

    public static function validChoices(): iterable
    {
        foreach ([0, 1, '0', '1'] as $v) {
            yield "enabled $v (" . gettype($v) . ')' => ['enabled', $v, (int) $v];
            yield "show_on_login $v (" . gettype($v) . ')' => ['show_on_login', $v, (int) $v];
        }
        foreach (['both', 'banner', 'watermark'] as $v) {
            yield "mode $v" => ['mode', $v, $v];
        }
        foreach (['center', 'top-left', 'top-right', 'bottom-left', 'bottom-right'] as $v) {
            yield "position $v" => ['position', $v, $v];
        }
        foreach (['auto', 'white', 'black'] as $v) {
            yield "banner_text_color $v" => ['banner_text_color', $v, $v];
        }
        foreach (['#000000', '#ffffff', '#9a3412', '#ABCDEF'] as $v) {
            yield "color $v" => ['color', $v, $v];
        }
        foreach (['opacity' => [5, 50], 'size' => [20, 120], 'rotation' => [-60, 60]] as $field => [$low, $high]) {
            yield "$field low" => [$field, (string) $low, $low];
            yield "$field high" => [$field, (string) $high, $high];
        }
    }

    #[DataProvider('validChoices')]
    public function testValidChoiceIsStored(string $field, mixed $value, mixed $expected): void
    {
        $this->assertSame($expected, Config::validate(self::input([$field => $value]))[$field]);
    }

    public static function invalidValues(): iterable
    {
        foreach (['enabled', 'show_on_login'] as $field) {
            foreach (['', '2', 'on', true, [], null] as $i => $bad) {
                yield "$field #$i" => [[$field => $bad]];
            }
        }
        foreach (['environment', 'mode', 'position', 'banner_text_color'] as $field) {
            foreach ([[], ['testing'], true, 1, 'invalid'] as $i => $bad) {
                yield "$field #$i" => [[$field => $bad]];
            }
        }
        foreach (['000000', '#12345', '#1234567', 'red', "#123456\n", 'url(javascript:x)', [], true] as $i => $bad) {
            yield "color #$i" => [['color' => $bad]];
        }
        foreach (['opacity' => [5, 50], 'size' => [20, 120], 'rotation' => [-60, 60]] as $field => [$low, $high]) {
            foreach ([$low - 1, $high + 1, '1.5', [], true, null] as $i => $bad) {
                yield "$field #$i" => [[$field => $bad]];
            }
        }
        yield 'custom text 501 code points' => [['custom_text' => str_repeat('😀', 500) . 'x']];
        yield 'custom text invalid UTF-8' => [['custom_text' => "\xff"]];
        yield 'custom text array' => [['custom_text' => ['x']]];
        yield 'active custom blank' => [['environment' => 'custom', 'custom_text' => " \t\n"]];
    }

    #[DataProvider('invalidValues')]
    public function testInvalidValueIsRejected(array $override): void
    {
        $this->expectException(InvalidArgumentException::class);
        Config::validate(self::input($override));
    }

    public static function requiredFields(): iterable
    {
        foreach (['enabled', 'show_on_login', 'environment', 'mode', 'position', 'banner_text_color', 'opacity', 'size', 'rotation'] as $field) {
            yield $field => [$field];
        }
    }

    #[DataProvider('requiredFields')]
    public function testMissingFieldIsRejected(string $field): void
    {
        $input = self::input();
        unset($input[$field]);
        $this->expectException(InvalidArgumentException::class);
        Config::validate($input);
    }

    public function testCustomTextAccepts500CodePoints(): void
    {
        $text = str_repeat('😀', 500);
        $this->assertSame($text, Config::validate(self::input(['environment' => 'custom', 'custom_text' => $text]))['custom_text']);
    }

    public function testInactiveCustomMayBeBlank(): void
    {
        $this->assertSame(0, Config::validate(self::input(['enabled' => '0', 'environment' => 'custom', 'custom_text' => '']))['enabled']);
    }

    public function testPresetSaveKeepsSavedTextAndColor(): void
    {
        // Presets disable the text and color inputs, so the browser does not submit them.
        $input = self::input(['environment' => 'development']);
        unset($input['custom_text'], $input['color']);
        $config = Config::validate($input, ['custom_text' => 'Kept draft', 'color' => '#123456']);
        $this->assertSame('Kept draft', $config['custom_text']);
        $this->assertSame('#123456', $config['color']);

        $config = Config::validate($input);
        $this->assertSame('', $config['custom_text']);
        $this->assertSame(Config::defaults()['color'], $config['color']);
    }

    public function testSubmittedTextAndColorAreStillChecked(): void
    {
        $this->expectException(InvalidArgumentException::class);
        Config::validate(self::input(['environment' => 'development', 'custom_text' => str_repeat('x', 501)]), ['custom_text' => 'ok']);
    }

    public function testActiveCustomWithoutAnyTextIsRejected(): void
    {
        $input = self::input(['environment' => 'custom']);
        unset($input['custom_text']);
        $this->expectException(InvalidArgumentException::class);
        Config::validate($input);
    }

    public function testPlaceholdersExpandInOnePass(): void
    {
        $config = self::input(['environment' => 'custom', 'custom_text' => '{environment}|{entity}|{username}|{url}']);
        // Values containing placeholders are not expanded again.
        $this->assertSame('Custom|{username}|alice|{entity}', Config::text($config, '{username}', 'alice', '{entity}'));
    }

    public function testEmptyExpansionFallsBackToLabel(): void
    {
        $config = self::input(['environment' => 'custom', 'custom_text' => '{entity}{username}{url}']);
        $this->assertSame('Custom', Config::text($config));
    }

    public function testTextIsKeptLiterally(): void
    {
        $hostile = '<b>QA</b> "x" <script>alert(1)</script> {{7*7}}';
        $config = Config::validate(self::input(['environment' => 'custom', 'custom_text' => $hostile]));
        $this->assertSame($hostile, Config::text($config));
    }
}
