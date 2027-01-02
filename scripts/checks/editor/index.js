// Check the page script of Advanced Code Editor on the Ace of real Odoo versions, in a headless Chrome: every tool
// together, then each one alone, then the content script with its line and its Tools menu. Not in the CI: it needs Odoo checkouts and Chrome (CHROME=<path>, google-chrome by default).
// Build first. Usage: npm run editor-check -- <odoo checkout>... (the folder of odoo-bin)
// Exit code 1 on error.
// With --serve, nothing is checked: it gives the address of a page with the Tools menu open, to look at.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rollup } from 'rollup';
import { TOOLS } from '../../../src/features/advancedCodeEditor/tools.js';
import { getDefaultPlugins } from '../../rollup/common.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const ACE_FOLDER = 'addons/web/static/lib/ace';
// Not a tool: the case of the content script
const CONTENT = 'content';
// For each checkout
const TIMEOUT = 50_000;
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

const args = process.argv.slice(2);
const isServing = args.includes('--serve');
const checkouts = args.filter((arg) => arg !== '--serve').map((folder) => path.resolve(folder));
if (!checkouts.length) {
    console.error('Usage: npm run editor-check -- <odoo checkout>...');
    process.exit(1);
}
const cases = checkouts.flatMap((_, checkout) =>
    ['all', ...TOOLS.map(({ id }) => id), CONTENT].map((tools) => ({ checkout, tools }))
);
const toURL = (index) => (cases[index] ? `/case?index=${index}` : '/end');

function getVersion(checkout) {
    const release = fs.readFileSync(path.join(checkouts[checkout], 'odoo/release.py'), 'utf8');
    const [, major, minor] = release.match(/^version_info = \(['"]?(?:saas~)?(\d+)['"]?, (\d+)/m);
    return `${major}.${minor}`;
}

function getPage(index) {
    const { checkout, tools } = cases[index];
    const aceFiles = fs.readdirSync(path.join(checkouts[checkout], ACE_FOLDER)).filter((file) => file !== 'ace.js');
    const scripts = ['ace.js', ...aceFiles].map((file) => `<script src="/ace/${checkout}/${file}"></script>`);
    const script = tools === CONTENT ? '/content.js' : '/repo/scripts/checks/editor/page.js';
    return `<!doctype html>
        <meta charset="utf-8">
        <link rel="stylesheet" href="/repo/src/html_generator.css">
        ${scripts.join('\n')}
        <script type="module" src="${script}" data-tools="${tools}" data-version="${getVersion(checkout)}"></script>`;
}

function readFile(url) {
    const [, kind, ...parts] = url.pathname.split('/');
    if (kind === 'repo') return path.join(root, ...parts);
    if (kind === 'ace') return path.join(checkouts[Number(parts[0])], ACE_FOLDER, ...parts.slice(1));
    // What the content script asks to the extension
    return path.join(root, 'bundle', url.pathname);
}

const contentBundle = await rollup({
    input: path.join(root, 'scripts/checks/editor/content.js'),
    plugins: getDefaultPlugins(),
});
const { output } = await contentBundle.generate({ format: 'esm', inlineDynamicImports: true });
await contentBundle.close();
const [{ code: contentScript }] = output;

const failures = [];
let done = 0;
let finish;
const finished = new Promise((resolve) => {
    finish = resolve;
});

const server = http.createServer((request, response) => {
    const url = new URL(request.url, 'http://localhost');
    const index = Number(url.searchParams.get('index'));
    if (request.method === 'POST') {
        let body = '';
        request.on('data', (chunk) => {
            body += chunk;
        });
        request.on('end', () => {
            const { checkout, tools } = cases[index];
            const version = path.relative(path.dirname(path.dirname(checkouts[checkout])), checkouts[checkout]);
            for (const error of JSON.parse(body)) failures.push(`${version}, ${tools}: ${error}`);
            done++;
            response.end(toURL(index + 1));
            if (!cases[index + 1]) finish();
        });
        return;
    }
    if (url.pathname === '/case') {
        response.setHeader('Content-Type', 'text/html');
        response.end(getPage(index));
        return;
    }
    if (url.pathname === '/content.js') {
        response.setHeader('Content-Type', TYPES['.js']);
        response.end(contentScript);
        return;
    }
    const file = readFile(url);
    if (!file || !fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
        response.statusCode = 404;
        response.end();
        return;
    }
    response.setHeader('Content-Type', TYPES[path.extname(file)] ?? 'text/plain');
    fs.createReadStream(file).pipe(response);
});

server.listen(0, '127.0.0.1', async () => {
    if (isServing) {
        const index = cases.findIndex(({ tools }) => tools === CONTENT);
        console.info(`http://127.0.0.1:${server.address().port}${toURL(index)}&view (then &dark, &full, &lang=fr)`);
        return;
    }
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'joorney-editor-check-'));
    const chrome = spawn(
        process.env.CHROME ?? 'google-chrome',
        [
            '--headless=new',
            '--no-first-run',
            '--window-size=1200,800',
            '--remote-debugging-port=0',
            `--user-data-dir=${profile}`,
            `http://127.0.0.1:${server.address().port}${toURL(0)}`,
        ],
        { stdio: 'ignore' }
    );
    chrome.on('error', (error) => {
        failures.push(error.message);
        finish();
    });
    const exited = new Promise((resolve) => {
        chrome.on('close', resolve);
        chrome.on('error', resolve);
    });
    const timer = setTimeout(finish, TIMEOUT * checkouts.length);
    await finished;
    clearTimeout(timer);
    chrome.kill();
    await exited;
    server.close();
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 });

    if (done < cases.length) failures.push(`stopped after ${done} of ${cases.length} cases`);
    for (const failure of failures) console.error(`✗ ${failure}`);
    console.info(`${done} editors checked, ${failures.length} error(s)`);
    process.exit(failures.length ? 1 : 0);
});
