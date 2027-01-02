import { spawn } from 'node:child_process';

export const TIMEOUT = 8000;

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Extensions can only be loaded through the debugging pipe, not through the port
export function startChrome(profile) {
    const chrome = spawn(
        process.env.CHROME ?? 'google-chrome',
        [
            '--headless=new',
            '--no-first-run',
            '--remote-debugging-pipe',
            '--enable-unsafe-extension-debugging',
            '--window-size=1920,1000',
            `--user-data-dir=${profile}`,
            'about:blank',
        ],
        { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] }
    );
    const [, , , input, output] = chrome.stdio;
    // Chrome stopped: what waits for an answer says so
    for (const pipe of [input, output]) pipe.on('error', () => undefined);
    const answers = new Map();
    const listeners = new Set();
    let lastID = 0;
    let buffer = '';
    output.setEncoding('utf8');
    output.on('data', (data) => {
        const messages = (buffer + data).split('\0');
        buffer = messages.pop();
        for (const text of messages) {
            const message = JSON.parse(text);
            if (!message.id) {
                for (const listener of listeners) listener(message);
                continue;
            }
            const { resolve, reject, method } = answers.get(message.id);
            answers.delete(message.id);
            if (message.error) reject(new Error(`${method}: ${message.error.message}`));
            else resolve(message.result);
        }
    });
    const send = (method, params = {}, sessionId = undefined) =>
        new Promise((resolve, reject) => {
            const id = ++lastID;
            const timer = setTimeout(() => reject(new Error(`no answer to ${method}`)), TIMEOUT);
            answers.set(id, {
                method,
                resolve: (result) => resolve(result, clearTimeout(timer)),
                reject: (error) => reject(error, clearTimeout(timer)),
            });
            input.write(`${JSON.stringify({ id, method, params, sessionId })}\0`);
        });
    return { chrome, send, listeners };
}

export async function attach(browser, targetId) {
    const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
    const send = (method, params) => browser.send(method, params, sessionId);
    const evaluate = async (code, ...values) => {
        const expression = typeof code === 'string' ? code : `(${code})(...${JSON.stringify(values)})`;
        const { result, exceptionDetails } = await send('Runtime.evaluate', {
            expression,
            awaitPromise: true,
            returnByValue: true,
        });
        if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
        return result.value;
    };
    return { sessionId, send, evaluate };
}

export async function until(read, description, timeout = TIMEOUT) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
        // The page can be between two addresses
        const value = await read().catch(() => undefined);
        if (value) return value;
        await sleep(50);
    }
    throw new Error(`waited too long for ${description}`);
}
