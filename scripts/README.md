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
| [cache.js](./checks/cache.js): the cache of the calls to Odoo, and the calls sent once | `npm run cache-check` | | Yes |
| [completion.js](./checks/completion.js): what Ace of Code suggests at the cursor | `npm run completion-check` | | Yes |
| [options/](./checks/options): options page and popup, with a simulated extension | `npm run options-check` | Google Chrome | No |
| [editor/](./checks/editor): Ace of Code on the editors of real Odoo versions | `npm run editor-check -- <Odoo checkouts>` | Google Chrome, `npm run build`, Odoo checkouts | No |

A new check goes in `checks/`, with its command in `package.json` and a line in this table.
