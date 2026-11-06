# Stamp

Stamp identifies a GLPI 12 instance with an environment banner, a text watermark, or both. Labels appear for all users, including self-service users and visitors to the login page. Requires GLPI 12.0.x. Version 0.1.0 is currently unreleased.

Extract the package into GLPI's `plugins` directory, so that `plugins/stamp/setup.php` exists. Install and activate **Stamp** in **Setup → Plugins**, then open **Setup → General → Stamp**. The plugin’s Configure link also opens this settings tab. GLPI may ask you to confirm your identity before entering general settings. Only users with permission to update GLPI's general configuration can change settings.

Select Preproduction, Testing, Development, or Custom text. Choose the display mode and color, then set watermark opacity (5–50%), font size (20–120 px), rotation (−60 to 60°), and position. Banner text color can be Automatic contrast, White, or Black. Automatic contrast selects the foreground from the background; choose White to keep white lettering explicitly. Settings apply instance-wide; there are no profile or entity filters and no dismissal or live preview.

Custom text accepts up to 500 Unicode code points. It displays literally, including HTML-like text. Available placeholders:

| Placeholder | Value |
| --- | --- |
| `{entity}` | Current entity's complete name; empty on anonymous pages |
| `{username}` | Current login name; empty on anonymous pages |
| `{environment}` | “Custom environment” when Custom text is selected |

Placeholders apply to Custom text only and expand once. If expansion is empty, the marker reads “Custom environment”. Preset environments display their translated names. Deactivation removes the display; reinstallation preserves settings; uninstall removes Stamp's settings.

Run focused checks with `php tests/config.php` and `php tests/header.php`. Browser checks require Playwright with Chromium: run `node tests/render.cjs` (set `PLAYWRIGHT_MODULE` to an installed Playwright module path when needed). `node tests/glpi.cjs` checks an installed, active plugin in a disposable development instance; configure `GLPI_URL`, `GLPI_USER`, and `GLPI_PASSWORD` (defaults: localhost:60512, glpi/glpi). It temporarily changes Stamp settings and restores them. Build an installation archive with `python3 tools/package.py /tmp/stamp-0.1.0.tar.gz`. Packaging includes only runtime files, this README, the changelog, and the license; it excludes internal `docs`, tests, tools, Git metadata, and local credentials.

Author: TICGAL. Licensed under AGPL-3.0-or-later; see [LICENSE](LICENSE). Stamp is a new implementation inspired by the purpose of the Watermark plugin.
