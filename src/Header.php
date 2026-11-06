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
        $entityName = '';
        $username = '';
        if (!$this->anonymous && \Session::getLoginUserID()) {
            $entity = new \Entity();
            if ($entity->getFromDB(\Session::getActiveEntity())) {
                $entityName = (string) $entity->fields['completename'];
            }
            $username = (string) ($_SESSION['glpiname'] ?? '');
        }
        $config['text'] = Config::text($config, $entityName, $username);
        unset($config['custom_text']);
        return json_encode($config, JSON_THROW_ON_ERROR | JSON_INVALID_UTF8_SUBSTITUTE);
    }
}
