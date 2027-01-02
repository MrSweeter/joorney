# Example settings

Ready-made Joorney settings, one file per configuration version (`configurationVersion`). Every file holds the same
"advanced default" profile, written in the format of its version: migrating one version gives exactly the next file,
and migrating `v0` gives exactly `v3`.

| File | Joorney | Format |
| --- | --- | --- |
| [joorney_settings_v3.json](joorney_settings_v3.json) | 3.0.0+ | current export format, with the `__joorney` file metadata. Theme Switch coordinates are numbers (text up to v2), without `omniboxFocusCurrentTab` and `cacheEncodingBase64` |
| [joorney_settings_v2.json](joorney_settings_v2.json) | 2.4.0 – 2.7.x | `starringPriorityEffect*`, no file metadata |
| [joorney_settings_v1.json](joorney_settings_v1.json) | 1.0.0 – 2.3.x | the starring effect still named `starringTaskEffect*` |
| [joorney_settings_v0.json](joorney_settings_v0.json) | before 1.0.0 | no version, one global `originsFilterIsBlacklist` instead of a mode per feature |

**`v3` is the one to reuse.** The older files are there to try the upgrade of an old export (see `src/migration`).

## Use one

More › Import & export:
- **Import**: replaces all your current settings with the file. A backup of the current ones is kept on this device. An older file is upgraded on import.
- **Upgrade a file without importing**: upgrades an older file to the current format and downloads it, your settings
  are not touched.

## What the profile sets

- Daily features on, everywhere: Context Odoo Menus, Tooltip Metadata, Assign Me Task, Awesome Loading Small (Joorney
  loader), New Server Action Code, Follow/Unfollow, Ambient (no April fool), Theme Switch (dark from 20:30 to 07:30).
- On listed hosts only: Show My Badge and Pin Message, on `https://www.odoo.com` and `http://localhost:8069`.
- Runbot: [Runbot] Admin Debug Login, [Runbot] Impersonate Login and [Runbot] Auto Open (with "Open runbot with version").
- Off: Starring Effect, Awesome Loading Large, Save Knowledge.
- Everywhere except some hosts: Awesome Style (a small custom CSS) not on www.odoo.com and runbot builds, Unfocus App
  (with reorder, Project and Settings superfocused on www.odoo.com) not on runbot builds.
- Context menu: the technical menus (Views, Server Actions, Window Actions, Scheduled Actions, External Identifiers, Access
  Rights, Record Rules, Menu Items, Models), Settings and Users.
- The advanced host grid on Home. The language follows the browser.

Hosts, menus and apps are public Odoo ones only: change them to yours after the import.

## Keep them in sync

`npm run examples-check` (scripts/checks/examples.js) checks that each file migrates exactly into the next one, and into the
current one. When `CONFIGURATION_VERSION` goes up (src/migration/index.js), add `joorney_settings_v<N>.json`: the previous
current file migrated, with the `__joorney` metadata moved to the new one.
