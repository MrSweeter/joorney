// Check Chatter Layout on real Odoo servers, in a headless Chrome with the extension: the place and the size of the
// chatter, what is drawn over what, and what is remembered. Each address has its own Chrome, they run together.
// Not in the CI: it needs Chrome (CHROME=<path>, google-chrome by default), and Odoo databases with CRM, Accounting,
// Studio, the demo data and admin/admin. It writes in them: never on a database you keep.
// The content script is built from the sources, the rest comes from bundle/ (npm run build).
// Usage: npm run chatter-check -- [--screenshots=<folder>] [--only=<check>,<check>] http://localhost:8069 [...]
// Exit code 1 on error.
import { sleep, until } from './lib/chrome.js';
import { CHATTER, OdooPage } from './lib/odoo_page.js';
import { runChecks } from './lib/run.js';

const SETTINGS = {
    chatterLayoutEnabled: true,
    chatterLayoutWhitelistMode: false,
    chatterLayoutHideEnabled: true,
    pinMessageEnabled: false,
    followUnfollowEnabled: false,
    assignMeTaskEnabled: false,
    supportedVersions: ['17.0', '18.0', '19.0', '20.0'],
};
const STRIP_WIDTH = 28;

//#region Odoo page
class ChatterPage extends OdooPage {
    async openRecord(model, id, { hasBar = true } = {}) {
        await this.openForm(model, id);
        if (hasBar) await this.waitFor(`${CHATTER} > .joorney-chatter-bar`);
    }

    async drag(selector, deltaX, deltaY) {
        const { x, y, width, height } = await until(() => this.rect(selector), `${selector} to drag`);
        const from = [x + width / 2, y + height / 2];
        await this.mouse('mousePressed', ...from);
        for (const part of [0.3, 0.7, 1])
            await this.mouse('mouseMoved', from[0] + deltaX * part, from[1] + deltaY * part);
        await this.mouse('mouseReleased', from[0] + deltaX, from[1] + deltaY);
        await sleep(300);
    }

    action(name) {
        return this.click(`${CHATTER} [data-joorney-action="${name}"]`);
    }

    mode() {
        return this.evaluate("document.documentElement.getAttribute('data-joorney-chatter')");
    }

    // Between the form and the chatter
    async emptySpace() {
        return Math.round((await this.rect(CHATTER)).x - (await this.rect('.o_form_sheet_bg')).right);
    }

    // What the user sees at the centre of an element is this element
    isOnTop(selector) {
        return this.evaluate((s) => {
            const element = document.querySelector(s);
            if (!element) return false;
            const { x, y, width, height } = element.getBoundingClientRect();
            return element.contains(document.elementFromPoint(x + width / 2, y + height / 2));
        }, selector);
    }
}
//#endregion

//#region Checks
const readLayout = ({ evaluate }) =>
    evaluate("chrome.storage.local.get('chatterLayout').then((all) => all.chatterLayout)");
const writeLayout = ({ evaluate }, layout) =>
    evaluate((chatterLayout) => chrome.storage.local.set({ chatterLayout }), layout);
const isClose = (a, b) => Math.abs(a - b) <= 2;

// Shared by the checks: records with what they need. Each check starts beside the form, at 1920px
async function prepareRecords(page) {
    const [withActivity] = await page.rpc('mail.activity', 'search_read', [
        [['res_model', '=', 'crm.lead']],
        ['res_id'],
    ]);
    const leads = await page.rpc('crm.lead', 'search', [[['id', '!=', withActivity.res_id]]], { limit: 1 });
    const activities = await page.rpc('mail.activity', 'search_count', [
        [
            ['res_model', '=', 'crm.lead'],
            ['res_id', '=', withActivity.res_id],
        ],
    ]);
    return { lead: withActivity.res_id, otherLead: leads[0], activities };
}

// With the action of the list, as from the menu
async function openFromList(page) {
    const [{ res_id: action }] = await page.rpc('ir.model.data', 'search_read', [
        [
            ['module', '=', 'crm'],
            ['name', '=', 'crm_lead_all_leads'],
        ],
        ['res_id'],
    ]);
    const isOld = page.version < 17.2;
    await page.goto(isOld ? `/web#action=${action}&model=crm.lead&view_type=list` : `/odoo/action-${action}`);
    await page.click('.o_data_row .o_data_cell[name="name"], .o_data_row .o_data_cell');
    await page.waitFor(`${CHATTER} > .joorney-chatter-bar`);
}

const ALL_CHECKS = {
    resize: async (page, { lead, otherLead }, expect, extension) => {
        const before = await page.rect(CHATTER);
        expect(await page.rect('.joorney-chatter-handle'), 'the handle shows beside the form');
        await page.screenshot('docked');
        const cursorAt = (y) =>
            page.evaluate((...point) => getComputedStyle(document.elementFromPoint(...point)).cursor, before.x + 4, y);
        expect((await cursorAt(before.y + before.height / 2)) === 'col-resize', 'the grip can be dragged');
        expect((await cursorAt(before.y + 200)) !== 'col-resize', 'nothing to drag away from the grip');
        await page.drag('.joorney-chatter-handle', -150, 0);
        const wider = await page.rect(CHATTER);
        expect(isClose(wider.width, before.width + 150), `${before.width}px + 150 gives ${wider.width}px`);
        expect(isClose((await readLayout(extension)).width, wider.width), 'the width is stored');
        expect((await page.emptySpace()) <= 2, 'no empty space beside a wider chatter');
        await page.openRecord('crm.lead', otherLead);
        expect(isClose((await page.rect(CHATTER)).width, wider.width), 'same width on another record');
        await page.drag('.joorney-chatter-handle', -1500, 0);
        expect((await page.rect('.o_form_sheet_bg')).width >= 698, 'the form keeps 700px');
        await page.drag('.joorney-chatter-handle', 1200, 0);
        expect(isClose((await page.rect(CHATTER)).width, 350), 'the chatter keeps 350px');
        expect((await page.emptySpace()) <= 2, `${await page.emptySpace()}px empty beside a narrow chatter`);
        const hiddenButtons = await page.evaluate(() => {
            const { scrollWidth, clientWidth } = document.querySelector('.o-mail-Chatter-topbar');
            return scrollWidth - clientWidth;
        });
        expect(hiddenButtons <= 0, `the buttons of Odoo fit in a narrow chatter: ${hiddenButtons}px more`);
        await page.screenshot('narrow');
        await page.setSize(2560);
        expect((await page.emptySpace()) <= 2, `${await page.emptySpace()}px empty on a wide screen`);
        await page.setSize(1920);
        await page.action('reset');
        expect(isClose((await page.rect(CHATTER)).width, before.width), 'button: back to the width of Odoo');
        expect(!(await page.rect('[data-joorney-action="reset"]')), 'nothing left to reset');
        await page.drag('.joorney-chatter-handle', -150, 0);
        await page.click('.joorney-chatter-handle', 2);
        expect(isClose((await page.rect(CHATTER)).width, before.width), 'double click: back to the width of Odoo');
        expect((await readLayout(extension)).width === null, 'double click: no stored width');
        await page.openRecord('crm.lead', lead);
    },

    twoTabs: async (page, _records, expect, extension) => {
        await page.drag('.joorney-chatter-handle', -100, 0);
        // What another tab stores meanwhile
        await writeLayout(extension, { mode: 'docked', width: 500 });
        await page.action('hide');
        await sleep(200);
        const { mode, width } = await readLayout(extension);
        expect(mode === 'hidden' && width === 500, `the width of the other tab is kept: ${mode}, ${width}`);
        await page.action('hide');
        await page.click('.joorney-chatter-handle', 2);
    },

    hide: async (page, { lead, otherLead, activities }, expect) => {
        const form = await page.rect('.o_form_sheet_bg');
        await page.action('hide');
        expect(isClose((await page.rect(CHATTER)).width, STRIP_WIDTH), 'only a strip is left');
        const wider = await page.rect('.o_form_sheet_bg');
        expect(wider.width > form.width && (await page.emptySpace()) <= 2, 'the form takes the place');
        expect(isClose((await page.rect(CHATTER)).right, 1920), 'the strip is at the edge');
        const count = () => page.evaluate("document.querySelector('.joorney-chatter-count').textContent");
        expect((await count()) === String(activities), `${await count()} activities instead of ${activities}`);
        expect(!(await page.rect('.joorney-chatter-dot')), 'no dot without a new message');
        await page.screenshot('hidden');

        await page.rpc('crm.lead', 'message_post', [[lead]], { body: 'News' });
        // Odoo reads the new messages once the record is saved
        await page.click('.o_field_priority .o_priority_star');
        if (await page.rect('.o_form_button_save')) await page.click('.o_form_button_save');
        await until(() => page.rect('.joorney-chatter-dot'), 'the dot of a new message', 6000).catch((error) =>
            expect(false, error.message)
        );

        await page.setSize(1300);
        const below = await page.rect(CHATTER);
        expect(below.width > 600 && below.height < 40, 'a horizontal strip under the form');
        await page.setSize(1920);
        await page.action('hide');
        expect((await page.mode()) === 'docked', 'shown again');
        expect(await page.rect('.o-mail-Chatter-topbar'), 'the chatter is back');
        await page.action('hide');
        expect(!(await page.rect('.joorney-chatter-dot')), 'the message was seen');
        await page.openRecord('crm.lead', otherLead);
        await sleep(500);
        expect(!(await page.rect('.joorney-chatter-dot')), 'no dot for the messages already there when the page loads');
    },

    foldedActivities: async (page, { activities }, expect) => {
        await page.click('.o-mail-ActivityList > div');
        await page.action('hide');
        const count = await page.evaluate("document.querySelector('.joorney-chatter-count').textContent");
        expect(count === String(activities), `folded: ${count} activities instead of ${activities}`);
    },

    focus: async (page, _records, expect, extension) => {
        const title = 'document.querySelector(\'.o_field_widget[name="name"] :is(input, textarea)\')';
        await page.evaluate(`${title}.focus(), ${title}.select()`);
        await page.send('Input.insertText', { text: 'Not saved yet' });
        await page.action('focus');
        expect(!(await page.rect('.o_form_sheet_bg')), 'the form is hidden');
        expect((await page.rect(CHATTER)).width > 1800, 'the chatter takes the page');
        expect((await readLayout(extension))?.mode !== 'focus', 'never stored');
        await page.screenshot('focus');
        await page.click('.o-mail-Chatter-logNote');
        await page.waitFor('.o-mail-Composer-input');
        await page.click('.o-mail-Composer-input');
        await page.press('Escape');
        expect((await page.mode()) === 'focus', 'Escape in the composer does not leave it');
        await page.evaluate('document.activeElement.blur()');
        await page.press('Escape');
        expect(await page.rect('.o_form_sheet_bg'), 'Escape brings the form back');
        expect((await page.evaluate(`${title}.value`)) === 'Not saved yet', 'the typed text is still there');
    },

    // From the list: the next record opens without loading the page
    nextRecord: async (page, _records, expect) => {
        await openFromList(page);
        await page.waitFor('.o_pager_next');
        await page.drag('.joorney-chatter-handle', -120, 0);
        const { width } = await page.rect(CHATTER);
        await page.evaluate((chatter) => {
            globalThis.widths = new Set();
            const read = () => {
                const element = document.querySelector(chatter);
                if (element) globalThis.widths.add(Math.round(element.getBoundingClientRect().width));
                requestAnimationFrame(read);
            };
            read();
        }, CHATTER);
        const address = await page.evaluate('location.href');
        const isNext = () => page.evaluate((old) => location.href !== old, address);
        await page.click('.o_pager_next');
        await until(isNext, 'the next record');
        await sleep(700);
        const widths = await page.evaluate('[...globalThis.widths]');
        expect(widths.length === 1 && isClose(widths[0], width), `no jump between records: ${widths}`);
        await page.action('focus');
        const second = await page.evaluate('location.href');
        await page.evaluate("document.querySelector('.o_pager_next').click()");
        await until(() => page.evaluate((old) => location.href !== old, second), 'the third record');
        await sleep(300);
        expect((await page.mode()) === 'docked' && (await page.rect('.o_form_sheet_bg')), 'the next form is shown');
        await page.action('hide');
        const third = await page.evaluate('location.href');
        await page.click('.o_pager_next');
        await until(() => page.evaluate((old) => location.href !== old, third), 'the fourth record');
        await until(() => page.evaluate("Boolean(document.querySelector('.o-mail-Message'))"), 'its messages');
        await sleep(500);
        expect(!(await page.rect('.joorney-chatter-dot')), 'no dot for the messages already there on the next record');
        await page.action('hide');
        await page.click('.joorney-chatter-handle', 2);
    },

    // Two new records have the same address: nothing would bring the form back
    newRecord: async (page, _records, expect) => {
        await openFromList(page);
        await page.click('.o_form_button_create');
        await page.waitFor('.o-chatter-disabled');
        await sleep(300);
        expect(!(await page.rect('[data-joorney-action="focus"]')), 'a new record always shows its form');
        expect(await page.rect('[data-joorney-action="hide"]'), 'its chatter can be hidden');
    },

    // As in Arabic: Odoo puts the chatter on the left of the form. Its own styles set the direction of inner elements,
    // and only mirror it with the language and rtlcss installed
    rightToLeft: async (page, _records, expect) => {
        await page.evaluate(() => {
            const style = document.createElement('style');
            style.textContent = 'body, body * { direction: rtl !important; }';
            document.head.append(style);
        });
        await sleep(300);
        const before = await page.rect(CHATTER);
        expect(before.x < 10, 'the chatter is on the left');
        const grip = await page.rect('.joorney-chatter-handle');
        expect(isClose(grip.right, before.right), `the grip is beside the form: ${grip.right}px, ${before.right}px`);
        await page.drag('.joorney-chatter-handle', 120, 0);
        const wider = await page.rect(CHATTER);
        expect(isClose(wider.width, before.width + 120), `${before.width}px + 120 gives ${wider.width}px`);
        await page.screenshot('right-to-left');
        await page.click('.joorney-chatter-handle', 2);
    },

    windowWidths: async (page, _records, expect) => {
        for (const width of [1540, 1410, 1390, 1200, 1000]) {
            await page.setSize(width);
            const { overflows, bars } = await page.evaluate((chatter) => {
                const { right } = document.querySelector(chatter).getBoundingClientRect();
                return {
                    overflows: right > innerWidth + 1,
                    bars: document.querySelectorAll('.joorney-chatter-bar').length,
                };
            }, CHATTER);
            expect(!overflows && bars === 1, `${width}px: ${bars} bar(s), overflows: ${overflows}`);
        }
        await page.screenshot('below');
        await page.setSize(700);
        expect(!(await page.rect('.joorney-chatter-line')), 'nothing on a phone');
    },

    // Vendor bill with a PDF: the chatter is inside the form
    preview: async (page, _records, expect) => {
        const [partner] = await page.rpc('res.partner', 'search', [[]], { limit: 1 });
        const created = await page.rpc('account.move', 'create', [[{ move_type: 'in_invoice', partner_id: partner }]]);
        const bill = [created].flat()[0];
        // The smallest file a PDF viewer opens
        const pdf = Buffer.from(
            '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 300]>>endobj\ntrailer<</Root 1 0 R>>'
        );
        const attachment = await page.rpc('ir.attachment', 'create', [
            [
                {
                    name: 'bill.pdf',
                    [page.version < 20 ? 'datas' : 'raw']: pdf.toString('base64'),
                    res_model: 'account.move',
                    res_id: bill,
                    mimetype: 'application/pdf',
                },
            ],
        ]);
        await page.rpc('account.move', 'message_post', [[bill]], { body: 'Bill', attachment_ids: [attachment].flat() });
        await page.openRecord('account.move', bill);
        await page.waitFor(`${CHATTER}.o-isInFormSheetBg`);
        expect(!(await page.rect('.joorney-chatter-handle')), 'no resize');
        expect(!(await page.rect('[data-joorney-action="focus"]')), 'no focus');
        await page.action('hide');
        expect((await page.rect(CHATTER)).height < 40, 'hide works');
        await page.action('hide');
        expect(await page.isOnTop('.o-mail-Chatter-sendMessage'), 'shown again');
        await page.screenshot('preview');
    },

    // Joorney also adds buttons and messages in the chatter with these
    neighbours: async (page, { lead }, expect, { setSettings }) => {
        const names = ['pinMessage', 'followUnfollow', 'assignMeTask'];
        const buttons = [];
        if (page.version <= 19.1) buttons.push('#joorney-pin-message-toggle');
        if (page.version >= 18.3) buttons.push('.joorney_follow_unfollow_button');
        if (page.version <= 19.1) {
            const domain = [
                ['model', '=', 'crm.lead'],
                ['res_id', '=', lead],
            ];
            const messages = await page.rpc('mail.message', 'search_read', [domain, ['starred']]);
            if (!messages.some(({ starred }) => starred))
                await page.rpc('mail.message', 'toggle_message_starred', [[messages[0].id]]);
        }
        await setSettings(
            Object.fromEntries(
                names.flatMap((name) => [
                    [`${name}Enabled`, true],
                    [`${name}WhitelistMode`, false],
                ])
            )
        );
        await page.openRecord('crm.lead', lead);
        for (const button of buttons) {
            await page.waitFor(button);
            expect(await page.isOnTop(button), `${button} can be used`);
        }
        await page.screenshot('neighbours');
        await page.action('hide');
        await sleep(300);
        expect(isClose((await page.rect(CHATTER)).width, STRIP_WIDTH), 'nothing more than the strip');
        expect(!(await page.rect('.joorney-chatter-dot')), 'a pin is not a new message');
    },

    otherScreens: async (page, { lead }, expect) => {
        // Studio needs an action
        await openFromList(page);
        await page.click('.o_web_studio_navbar_item');
        await page.waitFor('.o_web_studio_editor');
        await page.waitFor(CHATTER);
        await sleep(500);
        expect(!(await page.rect('.joorney-chatter-line')), 'nothing in Studio');
        await page.goto(page.version < 17.2 ? '/web#action=mail.action_discuss' : '/odoo/discuss');
        await page.waitFor('.o-mail-Discuss');
        await sleep(500);
        expect(!(await page.rect('.joorney-chatter-line')), 'nothing in Discuss');
        await page.openRecord('crm.lead', lead);
    },

    // To look at: run with --screenshots
    darkTheme: async (page, { lead }) => {
        // Odoo follows the system when its cookie does not agree
        const setTheme = async (value) => {
            await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value }] });
            await page.send('Network.setCookie', { name: 'color_scheme', value, url: page.origin });
        };
        await setTheme('dark');
        await page.openRecord('crm.lead', lead);
        await page.screenshot('dark-docked');
        await page.action('hide');
        await page.screenshot('dark-hidden');
        await page.action('hide');
        await setTheme('light');
    },

    // No button would bring the chatter back
    switchOff: async (page, { lead }, expect, { setSettings }) => {
        await page.action('hide');
        await setSettings({ chatterLayoutHideEnabled: false });
        await page.openRecord('crm.lead', lead);
        expect((await page.mode()) === 'docked', 'hide turned off: the chatter is shown');
        expect(!(await page.rect('[data-joorney-action="hide"]')), 'hide turned off: no button');
    },

    notAllowed: async (page, { lead }, expect, { setSettings }) => {
        for (const settings of [{ chatterLayoutWhitelistMode: true }, { chatterLayoutEnabled: false }]) {
            await setSettings(settings);
            await page.openRecord('crm.lead', lead, { hasBar: false });
            await sleep(1500);
            const traces = await page.evaluate(
                "document.querySelectorAll('[class*=\"joorney-chatter\"]').length + (document.documentElement.hasAttribute('data-joorney-chatter') ? 1 : 0)"
            );
            expect(traces === 0, `${JSON.stringify(settings)}: Odoo is unchanged`);
            await setSettings(SETTINGS);
        }
    },
};
//#endregion

await runChecks({
    Page: ChatterPage,
    settings: SETTINGS,
    prepareRecords,
    start: async (page, { lead }) => {
        await page.openRecord('crm.lead', lead);
        // Stored on the device: what the previous check left
        if ((await page.mode()) === 'hidden') await page.action('hide');
    },
    checks: ALL_CHECKS,
});
