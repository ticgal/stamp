# Golden fixture checklist — Stamp

<!-- ASSET_VERSION = 22 — sections 1/5/6 are the skill's; compare against
     assets/fixtures/CHECKLIST.template.md and re-sync those if lower (Trap 18). -->

Sections 1, 5 and 6 are the same for every plugin. Stamp keeps no records of its own, so sections 2–4 reduce to one: a GLPI with Stamp installed and left at its install defaults.

Build this state once by hand, then `tools/manual-generator/fixtures/dump.sh`. Everything here exists
to be photographed, so choose values that read as examples in any language and that exercise
the cases the manual needs to explain.

## 1. Documentation users (one per locale) *(keep)*

The reason for these is Trap 4: GLPI renders in the **user profile's** language, so the
locale of a screenshot is decided at login, not by Playwright.

| Login | Language | Surname / First name | Profile |
|---|---|---|---|
| `manual_en` | English (UK) | Manual / User | Super-Admin |

- Password: the `DOC_USER_PASS` value from `manual.env`.
- Set a neutral display name — the header appears in nearly every screenshot, and your own
  name would ship to clients.
- Super-Admin keeps the main manual from silently omitting UI that a restricted profile
  hides. Other profiles (Self-Service, Technician, ...) get **one doc user per locale ×
  profile**, each holding only that profile, on the same entity, so their pages and the
  exposure probe see exactly what a real user of that profile sees (Trap 28). They are pages
  in the same manual (`MANUAL_PROFILES`), not a separate output directory. Give them the
  rights a real deployment would, not extra ones "so the screenshots work": a right granted
  for the screenshots hides exactly the over-exposure the probe exists to find.
- Turn **debug mode off** for these users (Setup → General, or the user's own preferences):
  the debug toolbar otherwise sits across the bottom of every capture.

## 2. Stamp state *(Stamp)*

- Plugin **Stamp** installed and **activated** (`bin/console plugin:install stamp -u glpi --force`, then `plugin:activate stamp`). Do **not** change its settings before dumping: the golden state is the install default (Enable off, Custom, `{environment} {url}`), which is exactly what the first chapter's first screenshot shows. Every chapter then sets the settings it needs through the Stamp tab itself.
- Root entity keeps its installed name, **Root entity** (the `{entity}` placeholder shows it).
- Documentation user `manual_en` is a member of the root entity with the Super-Admin profile, so it may update the general setup (Stamp's tab needs that right).

## 3. Chapters and the state each one sets *(Stamp)*

| Chapter (slug) | Sets, via the Stamp tab |
|---|---|
| `settings` | Enable on, Testing, Banner and watermark; ends saved as Testing |
| `presets` | Banner only, one preset at a time (Development, Testing, Preproduction) |
| `custom-label` | Custom text `Training - {entity} - {username}`, colour `#6f42c1`; then Watermark only |
| `login-page` | Testing + Display on login page on, then off |

Chapters run in order and each configures what it needs in its own first step, so none depends on the previous chapter's leftovers.

## 4. Nothing else *(Stamp)*

No suppliers, groups or records are needed. Keep it that way: demo data the manual never photographs only makes the fixture churn.

## 4b. Use a dedicated GLPI stack, not your regression-test stack *(keep)*

`restore.sh` runs `DROP DATABASE`. If `manual.env` points at the same container as
`QA-TESTING.md`'s persistent regression stack, every capture run destroys that state. Stand up
a separate, disposable compose stack solely for this pipeline (own containers, own network,
own host port) before filling in `manual.env` — never reuse the dev/testing stack's DB.

## 4c. `url_base` must match `BASE_URL` *(keep — easy to lose on a rebuild)*

`glpi_configs` (context `core`, name `url_base`) defaults to whatever hostname the browser
used to access GLPI's install wizard — for a fresh container that's `http://localhost`, not
`http://glpi`. GLPI compares the request's `Origin` header against this value on POSTs
(login included) and silently rejects with a generic "Incorrect username or password" if
they don't match — curl doesn't send `Origin` by default, so this only shows up under a real
browser and is easy to misdiagnose as a credentials/CSRF problem. Set it explicitly to match
`BASE_URL` in `manual.env`:

```sql
UPDATE glpi_configs SET value='http://glpi' WHERE context='core' AND name='url_base';
```

then `bin/console cache:clear` before dumping.

## 4d. The plugin auto-deactivates on a version bump *(keep)*

If the GLPI container bind-mounts this repo's live working tree, then any commit that changes
`setup.php`'s version define (a normal changelog-bump, made by anyone, any time, including a
concurrent session on the same repo) while the container is already running makes GLPI notice
the mismatch on its next boot and deactivate the plugin ("To update" in `glpi:plugin:list").
Every page that shows this plugin's tab/panel then simply omits it — which reads exactly like
Twig cold-cache flakiness (§4c) and is easy to conflate with it. `restore.sh`'s bundled
install+activate step (Trap 9) handles this automatically on every restore; if you're
debugging outside that script, reactivate manually:

```bash
podman exec <glpi-container> php bin/console glpi:plugin:install <plugin-key>
podman exec <glpi-container> php bin/console glpi:plugin:activate <plugin-key>
```

## 5. Tidy up before dumping *(keep)*

- Empty the trashbin, so deleted-item counts don't appear in list headers.
- Clear notifications / the alert count in the top bar.
- Check the GLPI footer version matches what you'll stamp as `GLPI_VERSION` in `manual.env`.
- One last pass for anything real: client names, internal hostnames, your own email.

## 6. When to regenerate the fixture *(keep)*

Only for a plugin schema migration or genuinely new demo data. Treat it as a deliberate
commit of its own, because it rewrites every screenshot in the repo and you want that diff
reviewable in isolation.
