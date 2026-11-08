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

/** Twig escapes this value as an HTML attribute after resolving the current context. */
final class Header implements \Stringable
{
    public function __construct(private bool $anonymous) {}

    public function __toString(): string
    {
        $config = Config::read();
        // Core renders some pages without a session through the standard header hook (404/error
        // pages, the public FAQ), so treat any request with no logged-in user as anonymous.
        $anonymous = $this->anonymous || \Session::getLoginUserID() === false;
        if ($config['enabled'] !== 1 || ($anonymous && $config['show_on_login'] !== 1)) {
            // Inactive, or hidden on pre-login pages: publish nothing but the switch, so no overlay or banner space is created.
            return json_encode(['enabled' => false], JSON_THROW_ON_ERROR);
        }
        $entityName = '';
        $username = '';
        if (!$anonymous) {
            // Only custom text can show {entity}: skip the entity query on every other page render.
            if ($config['environment'] === 'custom' && str_contains($config['custom_text'], '{entity}')) {
                $entity = new \Entity();
                if ($entity->getFromDB(\Session::getActiveEntity())) {
                    $entityName = (string) $entity->fields['completename'];
                }
            }
            $username = (string) ($_SESSION['glpiname'] ?? '');
        }
        $config['text'] = Config::text($config, $entityName, $username, self::currentUrl());
        $config['color'] = Config::displayColor($config);
        unset($config['custom_text'], $config['show_on_login']);
        $config['enabled'] = true;
        return json_encode($config, JSON_THROW_ON_ERROR | JSON_INVALID_UTF8_SUBSTITUTE);
    }

    /** Host, non-default port and GLPI base path of the current HTTP request; empty outside a web request. */
    public static function currentUrl(): string
    {
        /** @var \Glpi\Kernel\Kernel|null $kernel */
        global $kernel;
        // Outside a web request GLPI builds a request from globals, so only trust it when REQUEST_URI is set.
        if (!isset($_SERVER['REQUEST_URI']) || !$kernel instanceof \Glpi\Kernel\Kernel) {
            return '';
        }
        // Kernel::getMainRequest() exists from GLPI 11.0.9, hence the declared minimum.
        $request = $kernel->getMainRequest();
        return self::formatUrl($request->getHttpHost(), $request->getBasePath());
    }

    /** Joins host[:port] and base path without scheme, route, query, fragment or trailing slash. */
    public static function formatUrl(string $httpHost, string $basePath): string
    {
        return rtrim($httpHost . '/' . trim($basePath, '/'), '/');
    }
}
