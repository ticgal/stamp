# Changelog
<!-- changelog-format: 2 -->

## [Unreleased]

*Working version: 1.0.0-beta3.*

### Features

- Stamp now works on GLPI 11 (11.0.9 or later) as well as GLPI 12.
- Stamp is now available in Galician, Spanish, French and Portuguese.
- The README now credits Olivier Moron's Watermark plugin as Stamp's inspiration and explains how Stamp's approach differs.
- New installations start with Stamp turned off, so nothing appears until an administrator activates it.
- While Stamp is turned off, its other settings are greyed out and keep their saved values.
- Choose whether the stamp also appears on the login and password pages.
- Preset environments now use fixed colors, green for Development, orange for Testing and red for Preproduction, so you can tell them apart at a glance.
- Custom keeps its own color picker, so you can still choose any color you like.
- Clearer settings labels in GLPI's own wording: Enable, Custom, Text, Stamp color, Type, Display on login page, Automatic and Watermark.
- The settings tab keeps only one help tooltip, listing the placeholders you can use in Text.
- Introduce environment labels for GLPI 12.
- Choose Preproduction, Testing, Development, or custom text.
- Display an environment banner, watermark, or both.
- Customize the watermark appearance.
- Choose automatic, white, or black banner text.
- Use a rubber-stamp icon on the settings tab and environment ribbon.
- Include user or entity names in custom labels.
- Configure Stamp from its own tab under Setup > General.
- Turn the environment label off without losing its settings.
- Show the current GLPI address in custom labels with {url}.
- Show the custom text field only when Custom is selected.
- The banner now uses the same transparency as the watermark, so buttons at the bottom of the page stay visible behind it.
- Match the look of GLPI's other general settings tabs.
- The watermark can now be rotated up to 90 degrees either way, for vertical text.
- Opacity can now go up to 100%, for a fully solid banner and watermark.
- The banner is now as tall as GLPI's own bottom bars, such as the ticket form's Answer and Save bar, so they line up.
- New installations now start with the watermark rotated 90 degrees (vertical text).

### Bugs

- The banner now shows above GLPI's debug toolbar instead of behind it.
- Invalid settings now show GLPI's standard error message in your language instead of an untranslated field name.
- Saving Stamp settings now asks you to confirm your identity, like GLPI's own settings.
- With Display on login page off, logged-out visitors no longer see the stamp on error pages or the public FAQ.
- Keep the watermark above tabs, panels, and dialogs while allowing clicks through it.
- Keep rotated watermarks inside small screens.
- Choose a readable banner text color automatically.
- Keep entered settings after a validation error.
- Accept custom labels in any language.
- Resolve the current entity and user at render time while keeping anonymous labels free of identity data.
