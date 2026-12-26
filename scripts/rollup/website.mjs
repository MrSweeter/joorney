import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PARTIALS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'gh-page', 'partials');
const HOME_PAGE = 'index.html';

/**
 * A page of the website (gh-page/public): '<!-- include: nav -->' takes gh-page/partials/nav.html.
 * '%HOME%' is what a link to a section of the home page starts with: nothing on the home page itself, so its query
 * (?style=odoo of the published links) does not make the browser load it again.
 */
export function websitePage(contents, filename) {
    return contents
        .toString()
        .replaceAll(/<!-- include: (\w+) -->/g, (_match, name) =>
            fs.readFileSync(path.join(PARTIALS_DIR, `${name}.html`), 'utf8').trim()
        )
        .replaceAll('%HOME%', filename === HOME_PAGE ? '' : './');
}

const POPUP_CHANGES = [
    // The site is not at the root of its domain
    ['"/images/', '"../images/'],
    ['<script src="index.js"></script>', '<script src="demo.js"></script>\n        <script src="index.js"></script>'],
    // The frame follows the page's width, the browser gives the real popup a fixed one
    ['</head>', '    <style>body { width: auto; }</style>\n    </head>'],
];

// The extension's own popup page, played on the website by gh-page/demo.js
export function websitePopupPage(contents) {
    let html = contents.toString();
    for (const [from, to] of POPUP_CHANGES) {
        if (!html.includes(from))
            throw new Error(`popup/index.html changed: '${from}' not found, see ${import.meta.url}`);
        html = html.replaceAll(from, to);
    }
    return html;
}
