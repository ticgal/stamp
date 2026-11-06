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

declare(strict_types=1);

namespace GlpiPlugin\Stamp;

/** Instance-wide settings. Labels are plain text, never HTML. */
final class Config
{
    public static function defaults(): array
    {
        return [
            'environment' => 'testing', 'custom_text' => '', 'mode' => 'both',
            'color' => '#9a3412', 'opacity' => 15, 'size' => 64,
            'rotation' => -30, 'position' => 'center', 'banner_text_color' => 'auto',
        ];
    }

    public static function environments(): array
    {
        return [
            'preproduction' => __('Preproduction', 'stamp'),
            'testing' => __('Testing', 'stamp'),
            'development' => __('Development', 'stamp'),
            'custom' => __('Custom text', 'stamp'),
        ];
    }

    public static function validate(array $input): array
    {
        $result = self::defaults();
        foreach ([
            'environment' => ['preproduction', 'testing', 'development', 'custom'],
            'mode' => ['both', 'banner', 'watermark'],
            'banner_text_color' => ['auto', 'white', 'black'],
            'position' => ['center', 'top-left', 'top-right', 'bottom-left', 'bottom-right'],
        ] as $name => $allowed) {
            if (!isset($input[$name]) || !is_string($input[$name]) || !in_array($input[$name], $allowed, true)) {
                throw new \InvalidArgumentException(__('Invalid selection.', 'stamp'));
            }
            $result[$name] = $input[$name];
        }
        if (!isset($input['custom_text']) || !is_string($input['custom_text']) || !preg_match('//u', $input['custom_text']) || preg_match_all('/./us', $input['custom_text']) > 500) {
            throw new \InvalidArgumentException(__('Custom text must be at most 500 Unicode characters.', 'stamp'));
        }
        $result['custom_text'] = trim($input['custom_text']);
        if ($result['environment'] === 'custom' && $result['custom_text'] === '') {
            throw new \InvalidArgumentException(__('Enter custom text.', 'stamp'));
        }
        if (!isset($input['color']) || !is_string($input['color']) || !preg_match('/^#[0-9a-fA-F]{6}$/D', $input['color'])) {
            throw new \InvalidArgumentException(__('Choose a valid color.', 'stamp'));
        }
        $result['color'] = $input['color'];
        foreach (['opacity' => [5, 50], 'size' => [20, 120], 'rotation' => [-60, 60]] as $name => [$min, $max]) {
            if (!is_int($input[$name] ?? null) && !is_string($input[$name] ?? null)) {
                throw new \InvalidArgumentException(sprintf(__('Invalid value for %s.', 'stamp'), $name));
            }
            $value = filter_var($input[$name] ?? null, FILTER_VALIDATE_INT);
            if ($value === false || $value < $min || $value > $max) {
                throw new \InvalidArgumentException(sprintf(__('Invalid value for %s.', 'stamp'), $name));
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

    public static function text(array $config, string $entity = '', string $username = ''): string
    {
        $environment = self::environments()[$config['environment']];
        if ($config['environment'] !== 'custom') {
            return $environment;
        }
        // Single-pass substitution: a username containing braces cannot inject another placeholder.
        $text = strtr($config['custom_text'], [
            '{environment}' => __('Custom environment', 'stamp'),
            '{entity}' => $entity,
            '{username}' => $username,
        ]);
        return trim($text) !== '' ? $text : __('Custom environment', 'stamp');
    }
}
