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

// PHPUnit bootstrap: boots a GLPI 11 or 12 test instance (GLPI_ROOT) as the `glpi`
// super-admin and makes sure the plugin is installed and active.
// Run with: GLPI_ROOT=<glpi> GLPI_ENVIRONMENT=testing GLPI_CONFIG_DIR=<glpi>/tests/config <glpi>/vendor/bin/phpunit (GLPI 11 or 12 checkout with a test DB); see TESTING.md.

$glpi_root = getenv('GLPI_ROOT') ?: dirname(__DIR__, 3);
if (!is_file($glpi_root . '/vendor/autoload.php')) {
    echo "GLPI root not found: set GLPI_ROOT to a GLPI 11 or 12 source checkout.\n";
    exit(1);
}

chdir($glpi_root);
require_once $glpi_root . '/vendor/autoload.php';

// Boot in the testing environment, as core's tests/bootstrap.php does: the default is production,
// which uses the production config and does not record CLI login sessions.
$GLOBALS['kernel'] = $kernel = new \Glpi\Kernel\Kernel(\Glpi\Application\Environment::TESTING->value);
$kernel->boot();

// A real login records the tracked session that Session::checkRight() validates
// (valid_id, login_session_uid in glpi_users_sessions); a hand-built session fails it.
\Session::start();
$auth = new \Auth();
if (!$auth->login('glpi', 'glpi', true)) {
    echo "Could not log in as glpi/glpi on the test database.\n";
    exit(1);
}
$profiles = array_keys($_SESSION['glpiprofiles'] ?? []);
\Session::changeProfile($profiles[0]);
\Session::changeActiveEntities(0, true);

if (!\Plugin::isPluginActive('stamp')) {
    $plugin = new \Plugin();
    $plugin->checkPluginState('stamp');
    $plugin->getFromDBByCrit(['directory' => 'stamp']);
    $plugin->install($plugin->getID());
    $plugin->activate($plugin->getID());
    $plugin->bootPlugins();
    $plugin->init();
    \Session::changeProfile($profiles[0]);
    // GLPI 12 mounts plugin template namespaces at kernel boot, when Stamp was not active yet
    // on a freshly installed test database; mount it now (GLPI 11 builds the loader lazily).
    $loader = \Glpi\Application\View\TemplateRenderer::getInstance()->getEnvironment()->getLoader();
    if ($loader instanceof \Twig\Loader\FilesystemLoader && !in_array('stamp', $loader->getNamespaces(), true)) {
        $loader->addPath(dirname(__DIR__) . '/templates', 'stamp');
    }
}

if (!\Plugin::isPluginActive('stamp')) {
    echo "The stamp plugin could not be activated.\n";
    exit(1);
}

require_once __DIR__ . '/Integration/StampTestCase.php';
