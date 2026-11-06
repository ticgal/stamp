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

namespace GlpiPlugin\Stamp;

use CommonGLPI;
use Glpi\Application\View\TemplateRenderer;
use Migration;
use Profile as CoreProfile;
use ProfileRight;
use Session;

class Profile extends CoreProfile
{
    public static $rightname = "profile";

    /**
     * {@inheritDoc}
     */
    public function getTabNameForItem(CommonGLPI $item, $withtemplate = 0): string|array
    {
        switch ($item::getType()) {
            case CoreProfile::getType():
                return self::createTabEntry(self::getTypeName(1));
        }

        return '';
    }

    /**
     * getStandardCRUD
     *
     * @return array
     */
    private function getStandardCRUD(): array
    {
        return [
            READ    => __('Read'),
            UPDATE  => __('Update'),
            CREATE  => __('Create'),
            DELETE  => __('Delete'),
            PURGE   => __('Purge'),
        ];
    }

    /**
     * getAllRights
     *
     * @return array
     */
    public function getAllRights(): array
    {
        return [
            [
                'rights'    => self::getStandardCRUD(),
                'label'     => __('Stamp', 'stamp'),
                'itemtype'  => Config::class,
                'field'     => 'plugin_stamp_config',
            ],
        ];
    }

    /**
     * {@inheritDoc}
     */
    public static function displayTabContentForItem(CommonGLPI $item, $tabnum = 1, $withtemplate = 0): bool
    {
        if ($item instanceof CoreProfile) {
            return self::displayProfileForm($item);
        }

        return false;
    }

    /**
     * displayProfileForm
     *
     * @param  CoreProfile $profile
     * @return bool
     */
    public static function displayProfileForm(CoreProfile $profile): bool
    {
        TemplateRenderer::getInstance()->display('@stamp/pages/profile.html.twig', [
            'item'            => $profile,
            'rights'          => (new self())->getAllRights(),
            'title'           => 'Stamp',
            'rights_editable' => Session::haveRight(self::$rightname, UPDATE),
        ]);

        return true;
    }

    /**
     * install
     *
     * Declares the plugin rights for every profile and grants them to the
     * super-admin (profile 4), so the plugin is usable right after install.
     * Without this the rights matrix has nothing to write to and every
     * Session::haveRight() on them returns false.
     *
     * @param  Migration $migration
     * @return void
     */
    public static function install(Migration $migration): void
    {
        /** @var \DBmysql $DB */
        global $DB;

        $migration->displayMessage("Adding profile rights");

        foreach ((new self())->getAllRights() as $data) {
            $existing = $DB->request([
                'SELECT' => ['id'],
                'FROM'   => ProfileRight::getTable(),
                'WHERE'  => ['name' => $data['field']],
            ]);

            if (count($existing) === 0) {
                ProfileRight::addProfileRights([$data['field']]);
            }

            $DB->update(
                ProfileRight::getTable(),
                ['rights' => READ | CREATE | UPDATE | DELETE | PURGE],
                ['profiles_id' => 4, 'name' => $data['field']],
            );
        }
    }

    /**
     * uninstall
     *
     * @param  Migration $migration
     * @return void
     */
    public static function uninstall(Migration $migration)
    {
        $migration->displayMessage("Removing profile rights");
        $profile = new self();
        foreach ($profile->getAllRights() as $data) {
            ProfileRight::deleteProfileRights([$data['field']]);
        }
    }
}
