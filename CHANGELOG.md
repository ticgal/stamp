# Changelog
<!-- changelog-format: 2 -->

## [Unreleased]

### Features

- Introduce environment labels for GLPI 12.
- Choose Preproduction, Testing, Development, or custom text.
- Display an environment banner, watermark, or both.
- Customize the watermark appearance.
- Choose automatic, white, or black banner text.
- Use a rubber-stamp icon on the settings tab and environment ribbon.
- Include user or entity names in custom labels.

### Fixes

- Keep the watermark above tabs, panels, and dialogs while allowing clicks through it.

- Show configuration as a Stamp tab under general settings, with GLPI breadcrumbs and save redirects back to the tab.

- Keep rotated watermarks inside small viewports and choose readable banner text colors.
- Preserve form values after validation errors and accept multilingual custom labels consistently.
- Resolve the current entity and user at render time while keeping anonymous labels free of identity data.

### Maintenance

- Add installation documentation, AGPLv3+ license text, automated checks, and clean release packaging.
- Validate initial installation and configuration behavior on GLPI 12.0.1.
