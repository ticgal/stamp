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

namespace GlpiPlugin\Stamp;

/** Instance-wide settings. Labels are plain text, never HTML. */
final class Config
{
    public static function defaults(): array
    {
        // A fresh install starts inactive, so nothing shows until an administrator turns Stamp on.
        return [
            'enabled' => 0, 'show_on_login' => 1, 'environment' => 'custom', 'custom_text' => '{environment} {url}',
            'mode' => 'both', 'color' => '#123456', 'opacity' => 50, 'size' => 50,
            'rotation' => 30, 'position' => 'top-right', 'banner_text_color' => 'auto',
        ];
    }

    public static function environments(): array
    {
        return [
            'preproduction' => __('Preproduction', 'stamp'),
            'testing' => __('Testing', 'stamp'),
            'development' => __('Development', 'stamp'),
            'custom' => __('Custom', 'stamp'),
        ];
    }

    /** Fixed traffic-light colors: the closer to production, the warmer. Production is not a preset. */
    public static function presetColors(): array
    {
        return [
            'preproduction' => '#e75623',
            'testing' => '#ffa500',
            'development' => '#48c063',
        ];
    }

    /** Color shown for the configured environment: the preset color, or the saved color for custom text. */
    public static function displayColor(array $config): string
    {
        return self::presetColors()[$config['environment']] ?? $config['color'];
    }

    /**
     * @param array $input Submitted or stored values.
     * @param array $saved Current settings; supplies custom text when the hidden field is not submitted.
     */
    public static function validate(array $input, array $saved = []): array
    {
        // Choices and bounds are enforced by the form, so a failure here means a tampered request: core's generic message is enough.
        $result = self::defaults();
        // An inactive form disables every other field, so only `enabled` is submitted: keep the saved values.
        if (in_array($input['enabled'] ?? null, [0, '0'], true)) {
            $input += $saved + self::defaults();
        }
        foreach (['enabled', 'show_on_login'] as $name) {
            if (!in_array($input[$name] ?? null, [0, 1, '0', '1'], true)) {
                throw new \InvalidArgumentException(__('At least one field has an incorrect value'));
            }
            $result[$name] = (int) $input[$name];
        }
        foreach (
            [
                'environment' => ['preproduction', 'testing', 'development', 'custom'],
                'mode' => ['both', 'banner', 'watermark'],
                'banner_text_color' => ['auto', 'white', 'black'],
                'position' => ['center', 'top-left', 'top-right', 'bottom-left', 'bottom-right'],
            ] as $name => $allowed
        ) {
            if (!isset($input[$name]) || !is_string($input[$name]) || !in_array($input[$name], $allowed, true)) {
                throw new \InvalidArgumentException(__('At least one field has an incorrect value'));
            }
            $result[$name] = $input[$name];
        }
        // The form disables the custom text input for presets, so keep the saved text when it is absent.
        $customText = array_key_exists('custom_text', $input) ? $input['custom_text'] : (string) ($saved['custom_text'] ?? '');
        if (!is_string($customText) || !preg_match('//u', $customText) || preg_match_all('/./us', $customText) > 500) {
            throw new \InvalidArgumentException(__('Custom text must be at most 500 Unicode characters.', 'stamp'));
        }
        $result['custom_text'] = trim($customText);
        if ($result['enabled'] === 1 && $result['environment'] === 'custom' && $result['custom_text'] === '') {
            throw new \InvalidArgumentException(__('Enter custom text.', 'stamp'));
        }
        // The color input is disabled for presets too, so keep the saved color (or the default) when it is absent.
        $color = array_key_exists('color', $input) ? $input['color'] : ($saved['color'] ?? $result['color']);
        if (!is_string($color) || !preg_match('/^#[0-9a-fA-F]{6}$/D', $color)) {
            throw new \InvalidArgumentException(__('Choose a valid color.', 'stamp'));
        }
        $result['color'] = $color;
        foreach (['opacity' => [5, 50], 'size' => [20, 120], 'rotation' => [-60, 60]] as $name => [$min, $max]) {
            if (!is_int($input[$name] ?? null) && !is_string($input[$name] ?? null)) {
                throw new \InvalidArgumentException(__('At least one field has an incorrect value'));
            }
            $value = filter_var($input[$name] ?? null, FILTER_VALIDATE_INT);
            if ($value === false || $value < $min || $value > $max) {
                throw new \InvalidArgumentException(__('At least one field has an incorrect value'));
            }
            $result[$name] = $value;
        }
        return $result;
    }

    public static function read(): array
    {
        try {
            return self::validate(\Config::getConfigurationValues('plugin:stamp') + self::defaults());
        } catch (\InvalidArgumentException) {
            return self::defaults();
        }
    }

    public static function text(array $config, string $entity = '', string $username = '', string $url = ''): string
    {
        $environment = self::environments()[$config['environment']];
        if ($config['environment'] !== 'custom') {
            return $environment;
        }
        // Single-pass substitution: a username containing braces cannot inject another placeholder.
        $text = strtr($config['custom_text'], [
            '{environment}' => __('Custom', 'stamp'),
            '{entity}' => $entity,
            '{username}' => $username,
            '{url}' => $url,
        ]);
        return trim($text) !== '' ? $text : __('Custom', 'stamp');
    }
}
