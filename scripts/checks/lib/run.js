import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { attach, startChrome } from './chrome.js';
import { buildExtension, loadExtension } from './extension.js';

// [--screenshots=<folder>] [--only=<check>,<check>] [http://localhost:8069 ...]
const args = process.argv.slice(2);
const getOption = (name) => args.find((arg) => arg.startsWith(`--${name}=`))?.slice(`--${name}=`.length);
const screenshots = getOption('screenshots');
const only = getOption('only')?.split(',');
export const origins = args.filter((arg) => !arg.startsWith('--')).map((arg) => new URL(arg).origin);

// Chromes to stop, with the end of each one
const running = new Map();

async function stopChromes(chromes = [...running.keys()]) {
    for (const chrome of chromes) chrome.kill();
    await Promise.all(chromes.map((chrome) => running.get(chrome)));
}

async function checkOrigin(origin, checks, { Page, settings, prepareRecords, start }, temporary) {
    const errors = [];
    const profile = fs.mkdtempSync(path.join(temporary, 'profile-'));
    const browser = startChrome(profile);
    running.set(browser.chrome, new Promise((resolve) => browser.chrome.on('close', resolve).on('error', resolve)));
    let done = 0;
    let version = origin;
    let page;
    try {
        const extension = await loadExtension(browser, path.join(temporary, 'extension'), settings);
        const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
        const tab = await attach(browser, targetId);
        await tab.send('Page.enable');
        await tab.send('Runtime.enable');
        await browser.send('Browser.grantPermissions', {
            origin,
            permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'],
        });
        // Unsaved changes: the page asks before it leaves
        browser.listeners.add(({ method, params, sessionId }) => {
            if (method === 'Page.javascriptDialogOpening' && sessionId === tab.sessionId)
                tab.send('Page.handleJavaScriptDialog', { accept: true }).catch(() => undefined);
            if (method === 'Runtime.exceptionThrown') errors.push(`${version}: error in the page`);
            if (method === 'Runtime.consoleAPICalled') page?.logs.push(params.args.map(({ value }) => value).join(' '));
        });
        page = new Page(tab, origin, screenshots);
        await page.setSize(1920);
        await page.login('admin');
        version = page.version;
        const records = await prepareRecords(page);
        // Without the messages, each check would only wait for them in turn
        await start(page, records);
        for (const [name, check] of checks) {
            const expect = (condition, text) => condition || errors.push(`${version} ${name}: ${text}`);
            try {
                await extension.setSettings(settings);
                await page.setSize(1920);
                if (page.user !== 'admin') await page.login('admin');
                await start(page, records);
                await check(page, records, expect, extension);
            } catch (error) {
                errors.push(`${version} ${name}: ${error.message}`);
                await page.screenshot(`error-${name}`).catch(() => undefined);
            }
            done++;
        }
    } catch (error) {
        errors.push(`${version}: ${error.message}`);
        await page?.screenshot('error').catch(() => undefined);
    }
    await stopChromes([browser.chrome]);
    for (const error of new Set(errors)) console.error(`✗ ${error}`);
    console.info(`${version}: ${done} of ${checks.length} checks done`);
    return new Set(errors).size;
}

/**
 * Run the checks of a feature on each address of the command line, all together, and exit: with the code 1 on error.
 * @param {object} feature
 * @param {typeof import('./odoo_page.js').OdooPage} feature.Page
 * @param {object} feature.settings written again before each check, whatever the previous one left
 * @param {(page) => Promise<object>} feature.prepareRecords once for each Chrome, as an administrator
 * @param {(page, records) => Promise} feature.start opens what each check starts from
 * @param {Object<string, (page, records, expect, extension) => Promise>} feature.checks by name
 * @param {number} [feature.shares] Chromes for each address, which share the checks. Each one has its own records
 */
export async function runChecks({ checks: allChecks, shares = 1, ...feature }) {
    const unknown = only?.filter((name) => !(name in allChecks)) ?? [];
    if (!origins.length || unknown.length) {
        console.error(unknown.length ? `✗ no check named ${unknown.join(', ')}` : '✗ no address of an Odoo server');
        process.exit(1);
    }
    const checks = Object.entries(allChecks).filter(([name]) => !only || only.includes(name));
    if (screenshots) fs.mkdirSync(screenshots, { recursive: true });

    // Removed on any exit, a run stopped by hand included: a Chrome still running would write in it again
    const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'joorney-check-'));
    process.on('exit', () => fs.rmSync(temporary, { recursive: true, force: true, maxRetries: 5 }));
    for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => stopChromes().then(() => process.exit(1)));

    await buildExtension(path.join(temporary, 'extension'));
    const counts = await Promise.all(
        origins.flatMap((origin) =>
            Array.from({ length: Math.min(shares, checks.length) }, (_, share) =>
                checkOrigin(
                    origin,
                    checks.filter((_check, index) => index % shares === share),
                    feature,
                    temporary
                )
            )
        )
    );
    const failures = counts.reduce((total, count) => total + count, 0);
    console.info(`${failures} error(s)`);
    process.exit(failures ? 1 : 0);
}
