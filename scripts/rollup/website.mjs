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
