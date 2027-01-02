import fs from 'node:fs';
import path from 'node:path';
import { sleep, until } from './chrome.js';

export const CHATTER = '.o-mail-Form-chatter';

// A tab on an Odoo server. A check extends it with what its feature adds to the page
export class OdooPage {
    constructor(tab, origin, screenshots) {
        Object.assign(this, tab, { origin, screenshots, loads: 0, logs: [] });
    }

    async setSize(width, height = 1000) {
        await this.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
        // Odoo waits 200ms before it renders the form again
        await sleep(600);
    }

    async goto(address) {
        // Chrome draws nothing in a tab behind another one (the options open at the installation), and Odoo waits for a
        // frame to render
        await this.send('Page.bringToFront');
        await this.send('Emulation.setFocusEmulationEnabled', { enabled: true });
        // Another search each time: the same path with another hash would not load the page (Odoo 17)
        const url = new URL(address, this.origin);
        url.searchParams.set('check', ++this.loads);
        await this.send('Page.navigate', { url: url.href });
        const isLoaded = (load) =>
            performance.getEntriesByType('navigation')[0].name.includes(`check=${load}`) &&
            document.readyState === 'complete';
        await until(() => this.evaluate(isLoaded, this.loads), address);
    }

    async login(user) {
        await this.send('Network.clearBrowserCookies');
        await this.goto('/web/login');
        await this.evaluate((login) => {
            document.querySelector('input[name="login"]').value = login;
            document.querySelector('input[name="password"]').value = login;
            document.querySelector('form.oe_login_form').submit();
        }, user);
        // The first time, Odoo builds its assets
        await until(() => this.evaluate("Boolean(document.querySelector('.o_web_client'))"), 'the login', 60_000);
        const version = await this.evaluate('odoo.info?.server_version ?? odoo.session_info?.server_version');
        this.version = Number.parseFloat(version.replace('saas~', ''));
        this.user = user;
    }

    rpc(model, method, params = [], kwargs = {}) {
        return this.evaluate(
            async (body) => {
                const response = await fetch(`/web/dataset/call_kw/${body.params.model}/${body.params.method}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(body),
                });
                const { result, error } = await response.json();
                if (error) throw new Error(error.data.message);
                return result;
            },
            { jsonrpc: '2.0', method: 'call', params: { model, method, args: params, kwargs } }
        );
    }

    // Ready with its messages
    async openForm(model, id) {
        // [ODOO] < 17.2
        await this.goto(this.version < 17.2 ? `/web#id=${id}&model=${model}&view_type=form` : `/odoo/${model}/${id}`);
        await this.waitFor(`${CHATTER} .o-mail-Message`);
    }

    waitFor(selector) {
        return until(() => this.evaluate((s) => Boolean(document.querySelector(s)), selector), selector);
    }

    rect(selector) {
        return this.evaluate((s) => {
            // Odoo has some buttons twice, one of them hidden
            const element = [...document.querySelectorAll(s)].find((found) => found.checkVisibility());
            if (!element) return null;
            const { x, y, width, height, right, bottom } = element.getBoundingClientRect();
            return { x, y, width, height, right, bottom };
        }, selector);
    }

    // Real mouse: what is drawn over the target gets the click
    mouse(type, x, y, clickCount = 1) {
        const buttons = type === 'mouseReleased' ? 0 : 1;
        return this.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount });
    }

    async click(selector, clickCount = 1) {
        const { x, y, width, height } = await until(() => this.rect(selector), `${selector} to click`);
        for (let count = 1; count <= clickCount; count++) {
            await this.mouse('mousePressed', x + width / 2, y + height / 2, count);
            await this.mouse('mouseReleased', x + width / 2, y + height / 2, count);
        }
        await sleep(100);
    }

    async press(key) {
        const windowsVirtualKeyCode = { Escape: 27, ArrowLeft: 37, ArrowRight: 39 }[key];
        for (const type of ['keyDown', 'keyUp'])
            await this.send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode });
        await sleep(200);
    }

    async screenshot(name) {
        if (!this.screenshots) return;
        const { data } = await this.send('Page.captureScreenshot');
        fs.writeFileSync(
            path.join(this.screenshots, `${this.version ?? new URL(this.origin).port}-${name}.png`),
            Buffer.from(data, 'base64')
        );
    }
}
