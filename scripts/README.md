# Scripts

Tools are at the top, checks are in [checks/](./checks). Run them from the root of the repository.

## Tools

| Script | Command | What it does |
| --- | --- | --- |
| [feature.js](./feature.js) | `node scripts/feature.js --help` | Creates, updates or deletes a feature, from the files of [file_template/](./file_template) |
| [fetch-icons.js](./fetch-icons.js) | `npm run icons:fetch` | Downloads the icon font, limited to the names listed in [icons.json](./icons.json) |
| [rollup/](./rollup) | `npm run build`, `npm run dev` | Parts of `rollup.config.mjs`: shared options, feature registry, website pages |
| [zip_bundle.js](./zip_bundle.js) | `npm run zip`, or `npm run prod` with the build | Zips `bundle/` in `store/artefacts/`, for a release |

## Checks

Each one ends with the exit code 1 on error, and its first lines say what it checks.

| Check | Command | Needs | In the CI |
| --- | --- | --- | --- |
| [i18n.js](./checks/i18n.js): translations, keys, announcements | `npm run i18n-check` | | Yes |
| [examples.js](./checks/examples.js): example settings and migrations | `npm run examples-check` | | Yes |
| [options/](./checks/options): options page and popup, with a simulated extension | `npm run options-check` | Google Chrome | No |
| [message_actions.js](./checks/message_actions.js): Message Actions, its rules then the real menus of Odoo | `npm run message-actions-check -- <addresses>` | Google Chrome, `npm run build`, Odoo databases it writes in | No |
| [chatter.js](./checks/chatter.js): Chatter Layout, on real forms | `npm run chatter-check -- <addresses>` | Google Chrome, `npm run build`, Odoo databases it writes in | No |

A new check goes in `checks/`, with its command in `package.json` and a line in this table.

A check on real Odoo servers uses [checks/lib/](./checks/lib): `runChecks` of `run.js` starts Chrome with the extension, logs
in on each address and runs the checks, and `OdooPage` of `odoo_page.js` is the page they act on, to extend with what the
feature adds. `message_actions.js` is an example.
