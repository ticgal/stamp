# Stamp

[![CI](https://github.com/TICGAL-Dev/stamp/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/TICGAL-Dev/stamp/actions/workflows/ci.yml)

Stamp identifies a GLPI instance with an environment banner, a text watermark, or both. Labels appear for all users, including self-service users and, unless you turn it off, visitors to the login page. Version 1.0.0-beta3 is a pre-release of 1.0.0.

| Requirement | Supported | Tested |
| --- | --- | --- |
| GLPI | 11.0.9 to 11.0.x, and 12.0.x | 11.0.12 and 12.0.1 |
| PHP | 8.3 or later, within the range your GLPI version accepts | 8.5 on both GLPI versions; 8.6 in CI ahead of GLPI's own support |

Stamp is inspired by [Olivier Moron](https://plugins.glpi-project.org/#/author/39/plugins)'s [Watermark](https://github.com/tomolimo/watermark) plugin, which shows a watermark text over GLPI pages so instances such as GLPI Prod, GLPI Test and GLPI Dev can't be confused; it targets profiles that can update GLPI's configuration, with an option to force it for everyone. Watermark no longer appears to be maintained, so we wrote Stamp from scratch: a small feature that matters when you look after dozens, or even hundreds, of GLPI instances. Stamp keeps the idea but takes a different approach: the environment is part of the instance's identity, not an admin warning, so every user sees it, including on the login page, as a banner, a watermark or both. The presets use fixed colors, green for Development, orange for Testing and red for Preproduction, so you can tell which kind of environment you are on at a glance, on every instance. Custom still lets you choose your own text and color.

Extract the package into GLPI's `plugins` directory, so that `plugins/stamp/setup.php` exists. Install and activate **Stamp** in **Setup → Plugins**, then open **Setup → General → Stamp**. The plugin’s Configure link also opens this settings tab. On GLPI 12, GLPI may ask you to confirm your identity before entering general settings or saving them. GLPI 11 has no such prompt, so saving doesn't ask for your password again, just like GLPI 11's own settings. Only users with permission to update GLPI's general configuration can change settings.

Use **Enable** to turn the banner and watermark on or off without losing your settings. A new installation starts disabled, set to Custom with the text `{environment} {url}`, so nothing appears until an administrator turns it on. While Stamp is disabled, every other setting is greyed out and keeps its saved value. Select Preproduction, Testing, Development, or Custom. The **Text** and **Stamp color** fields appear only for Custom; switching to a preset keeps the saved text and color. Use **Display on login page** (on by default) to decide whether the stamp also appears on the pages shown before sign-in: login, forgotten and reset password. Use **Type** to choose banner, watermark or both, then set watermark opacity (5–100%), font size (20–120 px), rotation (−90 to 90°), and position. Banner text color can be Automatic, White, or Black. Automatic selects the foreground from the background; choose White to keep white lettering explicitly. The **Text** field's "?" tooltip lists the placeholders. Settings apply instance-wide; there are no profile or entity filters and no dismissal or live preview.

Presets use a fixed color code, so every Stamp install signals the same environment the same way. There is no formal standard; Stamp follows the common "traffic light" convention, where the closer to production, the warmer the color. Production is not a preset, so red stays free for Custom.

| Environment | Color |
| --- | --- |
| Development | Green `#48c063` |
| Testing | Orange `#ffa500` |
| Preproduction | Red `#d9302c` |
| Custom | The chosen stamp color |

The three preset colors share a similar color strength and get darker the closer the environment is to production. With Banner text color on Automatic (the default), Development and Testing get black text and Preproduction gets white text, each at a contrast of at least 4.7:1.

The custom text accepts up to 500 Unicode code points and is required only while Stamp is active. It displays literally, including HTML-like text. Available placeholders:

| Placeholder | Value |
| --- | --- |
| `{entity}` | Current entity's complete name; empty on anonymous pages |
| `{username}` | Current login name; empty on anonymous pages |
| `{url}` | Host, port and GLPI path of the current address, such as `testing.example.com:8443/glpi`; no scheme, page or query |
| `{environment}` | “Custom” when Custom is selected |

Placeholders apply to the custom text only and expand once. If expansion is empty, the marker reads “Custom”. Preset environments display their translated names. Deactivation removes the display; reinstallation preserves settings; uninstall removes Stamp's settings.

GLPI 11.0.9 to 11.0.11 are supported but not tested. Continuous integration runs PHP linting, the coding standard, PHPStan and the PHPUnit suite on GLPI 11.0.12 and 12.0.1 with PHP 8.5 and 8.6; tests fail on any PHP deprecation. Run the PHPUnit suite (`tests/Integration/`) against a GLPI 11 or 12 source checkout with an installed test database: `GLPI_ROOT=<glpi> GLPI_ENVIRONMENT=testing GLPI_CONFIG_DIR=<glpi>/tests/config <glpi>/vendor/bin/phpunit` from this directory. Browser checks require Playwright with Chromium: run `node tests/render.cjs` (set `PLAYWRIGHT_MODULE` to an installed Playwright module path when needed). `node tests/glpi.cjs` checks an installed, active plugin on GLPI 11 or 12 (it detects the version and checks the one-time CSRF token on 11 or the re-authentication prompt on 12) in a disposable development instance; configure `GLPI_URL`, `GLPI_USER`, and `GLPI_PASSWORD` (defaults: localhost:60512, glpi/glpi). It temporarily changes Stamp settings and restores them. `node tests/acceptance.cjs` adds role, entity, dialog and adversarial-text checks using GLPI's demo accounts, and `tests/lifecycle.sh` exercises reinstall, deactivation and uninstall in a podman instance (`GLPI_WEB`, `GLPI_DB`, `GLPI_URL`); both restore the original settings. Build an installation archive with `python3 tools/package.py /tmp/glpi-stamp-1.0.0-beta3.tar.bz2`. Packaging includes only runtime files, this README, the changelog, and the license; it excludes internal `docs`, tests, tools, Git metadata, and local credentials.

Author: TICGAL. Licensed under AGPL-3.0-or-later; see [LICENSE](LICENSE). Stamp is a new implementation inspired by the purpose of the [Watermark](https://github.com/tomolimo/watermark) plugin.
