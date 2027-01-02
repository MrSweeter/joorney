// Check every page of the options, and the popup, in a headless Chrome with a simulated extension: no error in the
// console, no text coming out of its box, and a target for each step of the tours, in English and French. Then what a
// user does (actions.js), and what must be stored after it.
// Not in the CI: it needs Chrome (CHROME=<path>, google-chrome by default).
// Usage: npm run options-check [-- [--only=<text>] [<folder for the screenshots>]]
// Exit code 1 on error.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rollup } from 'rollup';
import { SITUATIONS } from '../../../gh-page/src/situations.js';
import { getDefaultPlugins } from '../../rollup/common.mjs';
import { ACTIONS } from './actions.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const TYPES = {
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.html': 'text/html',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.woff2': 'font/woff2',
};
const TIMEOUT = 15_000;
const TABS = 6;
const LANGUAGES = ['en', 'fr'];
const OPTIONS_WIDTHS = [1280, 800];
// popup/index.css
const POPUP_WIDTH = 600;

// A feature turned off has no page
const FEATURES = Object.entries(JSON.parse(fs.readFileSync(path.join(root, 'features_state.json'), 'utf8')))
    .filter(([, isActive]) => isActive === true)
    .map(([feature]) => feature);
const OPTIONS_PAGES = [
    { name: 'home', page: 'home', tour: 'tour_hostControls' },
    // No tour: its 'all on, all off' step has nothing to point to in this view
    { name: 'home-advanced', page: 'home', with: 'advanced' },
    { name: 'tours', page: 'home', with: 'tours' },
    { name: 'features', page: 'features', tour: 'tour_features' },
    ...FEATURES.map((feature) => ({ name: `feature-${feature}`, page: 'feature', feature })),
    ...['ambient', 'themeSwitch'].map((feature) => ({
        name: `feature-${feature}-hosts`,
        page: 'feature',
        feature,
        tab: 'hosts',
    })),
    { name: 'feature-tour', page: 'feature', feature: 'themeSwitch', tour: 'tour_preferences' },
    // The other tab: each step of the tour still has a target
    { name: 'feature-tour-hosts', page: 'feature', feature: 'themeSwitch', tab: 'hosts', tour: 'tour_preferences' },
    { name: 'version', page: 'version', tour: 'tour_versions' },
    { name: 'version-dev', page: 'version', with: 'dev' },
    { name: 'configuration', page: 'configuration' },
    { name: 'toast', page: 'toast', tour: 'tour_toasts' },
    { name: 'importexport', page: 'importexport' },
    { name: 'migration', page: 'migration' },
    { name: 'technical', page: 'technical', with: 'dev', debug: '1', chaos: '1' },
    { name: 'credits', page: 'credits' },
];

const args = process.argv.slice(2);
const only = args.find((arg) => arg.startsWith('--only='))?.slice('--only='.length) ?? '';
const screenshots = args.find((arg) => !arg.startsWith('--'));
if (screenshots) fs.mkdirSync(screenshots, { recursive: true });

// Without a page: the options choose the one to open
const optionsURL = ({ page, lang = 'en', ...params }) =>
    `/options/index.html?${new URLSearchParams({ ...(page && { page: `page-${page}` }), lang, ...params })}`;
const popupURL = (situation, lang = 'en') => `/popup/index.html?${new URLSearchParams({ situation, lang })}`;

const cases = [
    ...LANGUAGES.flatMap((lang) => [
        ...OPTIONS_PAGES.flatMap(({ name, tour, ...params }) =>
            OPTIONS_WIDTHS.map((width) => ({
                name: `${name}-${lang}-${width}`,
                width,
                tour,
                url: optionsURL({ ...params, lang }),
            }))
        ),
        ...SITUATIONS.map(({ id }) => ({ name: `popup-${id}-${lang}`, width: POPUP_WIDTH, url: popupURL(id, lang) })),
    ]),
    ...ACTIONS.map(({ name, run: _run, situation, reducedMotion, timezone, ...params }) => ({
        name: `action-${name}`,
        action: name,
        reducedMotion,
        timezone,
        width: situation ? POPUP_WIDTH : OPTIONS_WIDTHS[0],
        url: situation ? popupURL(situation) : optionsURL(params),
    })),
].filter(({ name }) => name.includes(only));

async function bundle(input) {
    const build = await rollup({ input: path.join(root, input), plugins: getDefaultPlugins() });
    const { output } = await build.generate({ format: 'iife', inlineDynamicImports: true });
    await build.close();
    return output[0].code;
}

// The sources, not bundle/: the check never runs on an old build
const [stub, options, popup] = await Promise.all(
    ['scripts/checks/options/chrome.js', 'options/index.js', 'popup/index.js'].map(bundle)
).catch((error) => {
    console.error(`✗ ${error.message}`);
    process.exit(1);
});
const scripts = { '/chrome.js': stub, '/options/index.js': options, '/popup/index.js': popup };

const server = http.createServer((request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    const type = TYPES[path.extname(pathname)] ?? 'text/plain';
    if (scripts[pathname]) {
        response.setHeader('Content-Type', type);
        response.end(scripts[pathname]);
        return;
    }
    const file = path.join(root, path.normalize(pathname));
    if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
        response.statusCode = 404;
        response.end();
        return;
    }
    response.setHeader('Content-Type', type);
    if (pathname === '/options/index.html' || pathname === '/popup/index.html') {
        response.end(fs.readFileSync(file, 'utf8').replace('<script', '<script src="/chrome.js"></script>\n<script'));
        return;
    }
    fs.createReadStream(file).pipe(response);
});
// Longer than a run: closed after 5 seconds by default, sometimes while Chrome sends the next request on it
server.keepAliveTimeout = 120_000;

//#region Chrome
function connect(address) {
    const socket = new WebSocket(address);
    const answers = new Map();
    const listeners = new Set();
    let lastID = 0;
    socket.onmessage = ({ data }) => {
        const message = JSON.parse(data);
        if (!message.id) {
            for (const listener of listeners) listener(message);
            return;
        }
        const { resolve, reject } = answers.get(message.id);
        answers.delete(message.id);
        if (message.error) reject(new Error(message.error.message));
        else resolve(message.result);
    };
    const send = (method, params = {}) =>
        new Promise((resolve, reject) => {
            const id = ++lastID;
            const timer = setTimeout(() => reject(new Error(`no answer to ${method}`)), TIMEOUT);
            answers.set(id, {
                resolve: (result) => resolve(result, clearTimeout(timer)),
                reject: (error) => reject(error, clearTimeout(timer)),
            });
            socket.send(JSON.stringify({ id, method, params }));
        });
    return new Promise((resolve, reject) => {
        socket.onopen = () => resolve({ send, listeners });
        socket.onerror = () => reject(new Error('no connection to Chrome'));
    });
}

async function openTab(port) {
    const answer = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' });
    const tab = await connect((await answer.json()).webSocketDebuggerUrl);
    for (const domain of ['Page', 'Runtime', 'Log']) await tab.send(`${domain}.enable`);
    // The animations of a tab behind the others would be paused
    await tab.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    return tab;
}

async function evaluate(tab, expression) {
    const { result, exceptionDetails } = await tab.send('Runtime.evaluate', {
        expression,
        awaitPromise: true,
        returnByValue: true,
    });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
}

// Console.error and Console.warn of src/utils/browser.js are console.info with a coloured line
const EXTENSION_ERROR = /border-left: 2px solid (red|goldenrod)/;

function readError({ method, params }) {
    if (method === 'Runtime.exceptionThrown') {
        return params.exceptionDetails.exception?.description ?? params.exceptionDetails.text;
    }
    if (method === 'Log.entryAdded') {
        const { level, text, url = '' } = params.entry;
        // Not ours: an image of another website, the icon Chrome looks for by itself
        const isOurs = url.startsWith('http://127.0.0.1') && !url.endsWith('/favicon.ico');
        return level === 'error' && isOurs ? `${text} ${url}` : undefined;
    }
    if (method !== 'Runtime.consoleAPICalled') return undefined;
    const values = params.args.map(({ value, description }) => `${value ?? description}`);
    if (params.type !== 'error' && !EXTENSION_ERROR.test(values[1])) return undefined;
    return values.filter((value) => !value.startsWith('%c') && !EXTENSION_ERROR.test(value)).join(' ');
}

// The page loads its data after the browser's load event: ready once nothing has changed in it for a while
const READY = `(async () => {
    const isReady = () => document.querySelector('#joorney-page-container > *, #joorney-popup > *');
    const end = Date.now() + 5000;
    while (!isReady() && Date.now() < end) await new Promise((resolve) => setTimeout(resolve, 20));
    if (!isReady()) throw new Error('the page stays empty');
    let last = Date.now();
    const observer = new MutationObserver(() => { last = Date.now(); });
    observer.observe(document.body, { childList: true, subtree: true });
    const latest = Date.now() + 1500;
    while (Date.now() - last < 250 && Date.now() < latest) await new Promise((resolve) => setTimeout(resolve, 50));
    observer.disconnect();
    await document.fonts.ready;
})()`;

// One tab at a time, in front: Chrome may never answer for a tab behind the others
let lastScreenshot = Promise.resolve();
function takeScreenshot(tab, name, width) {
    const screenshot = lastScreenshot.then(async () => {
        await tab.send('Page.bringToFront');
        const { cssContentSize } = await tab.send('Page.getLayoutMetrics');
        const { data } = await tab.send('Page.captureScreenshot', {
            captureBeyondViewport: true,
            clip: { x: 0, y: 0, width, height: cssContentSize.height, scale: 1 },
        });
        fs.writeFileSync(path.join(screenshots, `${name}.png`), Buffer.from(data, 'base64'));
    });
    lastScreenshot = screenshot.catch(() => undefined);
    return screenshot;
}

// Until its load event: arriving late, it would be taken for the one of the next address
async function openPage(tab, url) {
    const loaded = new Promise((resolve) => {
        const onLoad = ({ method }) => method === 'Page.loadEventFired' && resolve(tab.listeners.delete(onLoad));
        tab.listeners.add(onLoad);
        setTimeout(resolve, TIMEOUT).unref();
    });
    await tab.send('Page.navigate', { url });
    await loaded;
}

async function check(tab, { name, url, width, tour, action, reducedMotion, timezone }, port) {
    const errors = [];
    const listener = (message) => {
        const error = readError(message);
        if (error) errors.push(error);
    };
    await tab.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
    await tab.send('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-reduced-motion', value: reducedMotion ? 'reduce' : '' }],
    });
    await tab.send('Emulation.setTimezoneOverride', { timezoneId: timezone ?? '' });
    // Loaded before the listener: the errors of the previous page are not for this one
    await openPage(tab, 'about:blank');
    tab.listeners.add(listener);
    try {
        await openPage(tab, `http://127.0.0.1:${port}${url}`);
        await evaluate(tab, READY);
        errors.push(...(await evaluate(tab, 'joorneyCheck.findOverflows()')));
        if (tour) errors.push(...(await evaluate(tab, `joorneyCheck.findMissingTargets('${tour}')`)));
        if (action) await evaluate(tab, `joorneyCheck.runAction('${action}')`);
        if (screenshots) {
            await takeScreenshot(tab, name, width);
        }
    } catch (error) {
        errors.push(error.message);
    }
    tab.listeners.delete(listener);
    return [...new Set(errors)].map((error) => `${name}: ${error}`);
}

async function getDebugPort(profile) {
    const file = path.join(profile, 'DevToolsActivePort');
    for (let i = 0; i < 100; i++) {
        if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8').split('\n')[0];
        await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error('Chrome does not start');
}
//#endregion

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'joorney-options-check-'));
const chrome = spawn(
    process.env.CHROME ?? 'google-chrome',
    [
        '--headless=new',
        // The tabs run together: the timers of the hidden ones would run once a second
        '--disable-background-timer-throttling',
        // Those a policy installs on this computer arrive in the first seconds, and interrupt the pages being loaded
        '--disable-extensions',
        '--no-first-run',
        '--hide-scrollbars',
        '--remote-debugging-port=0',
        `--user-data-dir=${profile}`,
        'about:blank',
    ],
    { stdio: 'ignore' }
);
const exited = new Promise((resolve) => {
    chrome.on('close', resolve);
    chrome.on('error', resolve);
});

const failures = [];
let done = 0;
try {
    const debugPort = await getDebugPort(profile);
    const queue = [...cases];
    await Promise.all(
        Array.from({ length: Math.min(TABS, cases.length) }, async () => {
            const tab = await openTab(debugPort);
            while (queue.length) {
                failures.push(...(await check(tab, queue.shift(), port)));
                done++;
            }
        })
    );
} catch (error) {
    failures.push(error.message);
}
chrome.kill();
await exited;
server.close();
fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 });

if (done < cases.length) failures.push(`stopped after ${done} of ${cases.length} checks`);
for (const failure of failures) console.error(`✗ ${failure}`);
console.info(`${done} checks done, ${failures.length} error(s)`);
process.exit(failures.length ? 1 : 0);
