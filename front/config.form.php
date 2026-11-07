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

use GlpiPlugin\Stamp\Config as StampConfig;
use GlpiPlugin\Stamp\Settings;

// GLPI 11 and 12 bootstrap legacy plugin routes before executing this file.
Session::checkRight(Config::$rightname, UPDATE);
// Same check as core's own settings save. On GLPI 12 it also requires identity confirmation
// (re-authentication): core redirects to the prompt and replays this POST afterwards.
// GLPI 11 has no re-authentication, so there it is a plain rights check, like core's settings.
(new Config())->checkGlobal(UPDATE);
if (!Plugin::isPluginActive('stamp')) {
    throw new Glpi\Exception\Http\NotFoundHttpException();
}

$config = StampConfig::read();
$error = null;
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    // Core's controller listener has already rejected forged requests before this runs:
    // GLPI 11 checks the one-time CSRF token; GLPI 12 checks request origin.
    try {
        $config = StampConfig::validate($_POST, StampConfig::read());
        Config::setConfigurationValues('plugin:stamp', $config);
        Session::addMessageAfterRedirect(__s('Settings saved.', 'stamp'));
        unset($_SESSION['plugin_stamp_form']);
        Html::redirect(Settings::getSettingsUrl());
    } catch (InvalidArgumentException $exception) {
        $error = $exception->getMessage();
        // Keep ordinary scalar fields for correction; ignore arrays and restore missing values.
        $safeInput = [];
        foreach (array_keys(StampConfig::defaults()) as $key) {
            if (isset($_POST[$key]) && is_scalar($_POST[$key])) {
                $safeInput[$key] = (string) $_POST[$key];
            }
        }
        // Fields left out of the request (such as hidden custom text) keep their saved values.
        $config = array_replace(StampConfig::read(), $safeInput);
        $_SESSION['plugin_stamp_form'] = ['config' => $config, 'error' => $error];
    }
}

Html::redirect(Settings::getSettingsUrl());
