# Testing (QA acceptance)

Human QA checklist for **Stamp**. Stamp supports GLPI 11 and GLPI 12: run every check once on a test GLPI 11 instance and once on a test GLPI 12 instance, as a Super-Admin, with the plugin installed. Check 9 applies to GLPI 12 only; on GLPI 11 write **OK** and "GLPI 11: n/a" in Comments. Stamp starts turned off after a new installation: run checks 1-3 first, then leave Enable on for the rest.

This list keeps only what needs a person to look at the screen. Input validation, saved values, placeholders, text shown literally, other users' access and display, error pages and install/uninstall are covered by the PHPUnit suite in `tests/Integration/`.

For each row, mark the **Result** column **OK** or **KO** only, and use **Comments** for any error message, screenshot reference, or note on what went wrong.

| # | Check | Steps | Expected | Result | Comments |
|---|-------|-------|----------|--------|----------|
| 1 | Starts turned off | On a GLPI where Stamp was never installed (or after uninstalling it), install and enable Stamp from Setup → Plugins, then browse a few pages and the login page. | No banner or watermark anywhere. In the Stamp tab, Enable is off, Custom is selected and Text reads {environment} {url}. | | |
| 2 | Settings greyed out while off | In the Stamp tab with Enable off, look at every field, then try to type in Text and open a dropdown. Turn Enable on, then off again. | While off, every field except Enable looks greyed out and can't be changed. Turning Enable on makes them editable at once, without reloading; turning it off greys them out again. | | |
| 3 | Saving while off keeps the settings | Turn Enable on, choose Development and Banner only, save. Turn Enable off and save. Turn Enable on again. | After the save while off, Development and Banner only are still selected, and turning Enable on shows a green banner only. | | |
| 4 | Open the settings | As Super-Admin, go to Setup → Plugins and click Stamp's configure icon; then open Setup → General → Stamp directly. | Both open the Stamp tab inside Setup → General, with GLPI's breadcrumbs and the rubber-stamp tab icon. GLPI may ask for your password first. | | |
| 5 | Native look | Compare the Stamp tab with the General setup tab next to it. Select Custom, then a preset. | Same typography, aligned labels and controls, section titles with blue ribbons, and a single Save button at the bottom right. Text and Stamp color appear only while Custom is selected. | | |
| 6 | Preset colors | Save Development, Testing and Preproduction in turn, with Banner text color on Automatic. | Development shows a green banner with black text, Testing orange with black text and Preproduction red with white text, all readable and each matching the dot next to its name. Each is recognisable at a glance from the color alone. | | |
| 7 | Custom text and color | Select Custom, type your own text, pick a color you like in Stamp color and save. Then switch to a preset, save, and switch back to Custom. | The banner and watermark show your text in your chosen color. The preset uses its fixed color, and when you return to Custom your text and color are still there. | | |
| 8 | Display on login page | Turn Display on login page off, save and log out; look at the login and "Forgotten password?" pages. Log in, turn it back on, save and log out again. | Off: no banner or watermark on either page, but it is back after logging in. On: both pages show it. | | |
| 9 | Saving asks for your password again (GLPI 12 only) | Open the Stamp tab and confirm your password if asked. Change the Text, leave the page open for more than 15 minutes, then click Save. | GLPI asks for your password before saving. After you confirm it, "Settings saved." appears and the new text is shown. If you cancel, the settings are unchanged. | | |
| 10 | Display modes | Save Type as "Banner only", then "Watermark only", then "Banner and watermark". | Only the chosen elements appear, each once. | | |
| 11 | Watermark settings | Change opacity, font size, rotation and each of the five positions, saving each time. | The watermark follows each setting and stays fully on screen. | | |
| 12 | Watermark does not block work | With the watermark over a button or link, click it; select text under it; open a GLPI dialog (for example Ctrl+Alt+G). | Clicks and selection reach the page; the watermark stays visible above the dialog. | | |
| 13 | Phone and tablet | Open the Stamp tab and a long list page at phone width (about 390px) and tablet width (about 768px), and scroll to the bottom. | No sideways scrolling; settings labels and fields are readable; the watermark fits the screen; the banner does not cover the last row or the pagination. | | |
| 14 | Dark theme | In your preferences choose a dark palette, then open the Stamp tab and a normal page. | All labels, the Text help tooltip, fields and error messages are readable. | | |
| 15 | Keyboard use | On the Stamp tab, move through the form with Tab and arrow keys and save with Enter on Save. | Focus moves top to bottom in visual order, each control shows focus, and saving works. | | |
| 16 | Changes appear in Historical | Note the current Rotation and Position. Change both, save, then open Setup → General → Historical. | Two new entries, one for rotation (plugin:stamp) and one for position (plugin:stamp), each with your user name, the old value and the new value. Saving again without changes adds no entries. | | |

## Known limitations
- The label is instance-wide: it cannot be limited to some profiles or entities, and users cannot dismiss it.
- There is no live preview; changes appear after saving and reloading.
- {url} shows the address used for the current request, which behind a proxy depends on GLPI's trusted-proxy settings.
- The watermark deliberately sits above every GLPI element, including dialogs, but never catches clicks.
