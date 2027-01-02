// Check Message Actions: its rules first, then on real Odoo servers in a headless Chrome with the extension. On each kind
// of message, the buttons must be the actions Odoo's own "..." menu has, and do the same. They run together,
// with two Chromes for each address.
// Not in the CI: it needs Chrome (CHROME=<path>, google-chrome by default), and Odoo databases with CRM, the demo data,
// admin/admin and demo/demo. It writes in them: never on a database you keep.
// The content script is built from the sources, the rest comes from bundle/ (npm run build).
// Usage: npm run message-actions-check -- [--screenshots=<folder>] [--only=<check>,<check>] [http://localhost:8069 ...]
// Without address, only the rules are checked. Exit code 1 on error.
import assert from 'node:assert/strict';
import { ACTIONS, actionsToShow, findActions, READER } from '../../src/features/messageActions/actions.js';
import { sleep, until } from './lib/chrome.js';
import { CHATTER, OdooPage } from './lib/odoo_page.js';
import { origins, runChecks } from './lib/run.js';

const ALL_IDS = ACTIONS.map(({ id }) => id);
const SETTINGS = {
    messageActionsEnabled: true,
    messageActionsWhitelistMode: false,
    messageActionsVisible: ALL_IDS,
    messageActionsReaderFull: false,
    showSimulatedClicks: false,
    pinMessageEnabled: false,
    followUnfollowEnabled: false,
    assignMeTaskEnabled: false,
    supportedVersions: ['17.0', '18.0', '19.0', '20.0'],
};
const MENU = '.o-mail-Message-moreMenu';
const GROUP = '.joorney-message-actions';

//#region Odoo page
class MessagePage extends OdooPage {
    async openRecord(id, { hasButtons = true } = {}) {
        await this.openForm('crm.lead', id);
        if (hasButtons) await this.waitFor(GROUP);
        await sleep(300);
    }

    // A message is called by a word of its text. Odoo can draw it again: looked for each time
    async message(name) {
        const isFound = await this.evaluate(
            (chatter, word) => {
                let found = false;
                for (const message of document.querySelectorAll(`${chatter} .o-mail-Message`)) {
                    const roots = [message, ...message.querySelectorAll('*')].map((node) => node.shadowRoot);
                    const text = [message, ...roots.filter(Boolean)].map((node) => node.textContent).join(' ');
                    const isIt = text.includes(word);
                    if (isIt) message.setAttribute('data-check', word);
                    else message.removeAttribute('data-check');
                    found ||= isIt;
                }
                return found;
            },
            CHATTER,
            name
        );
        if (!isFound) throw new Error(`no message "${name}"`);
        return `${CHATTER} .o-mail-Message[data-check="${name}"]`;
    }

    // The buttons show on hover
    async hover(name) {
        const message = await this.message(name);
        await this.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'center' }), message);
        const { x, y, width } = await this.rect(message);
        await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x + width / 2, y: y + 8 });
        await sleep(100);
        return message;
    }

    // [ODOO] the editor saves with a link, or with the keyboard only
    async saveEdit() {
        await this.send('Input.dispatchKeyEvent', {
            type: 'keyDown',
            key: 'Enter',
            code: 'Enter',
            modifiers: 2,
            windowsVirtualKeyCode: 13,
        });
        await this.send('Input.dispatchKeyEvent', {
            type: 'keyUp',
            key: 'Enter',
            code: 'Enter',
            modifiers: 2,
            windowsVirtualKeyCode: 13,
        });
        await sleep(500);
    }

    async buttons(name) {
        return this.evaluate(
            (message, group) => {
                const bar = document.querySelector(`${message} .o-mail-Message-actions`);
                return {
                    joorney: Array.from(
                        bar.querySelectorAll(`${group} button`),
                        (button) => button.dataset.joorneyAction
                    ),
                    odoo: Array.from(bar.querySelectorAll('button[name]'), (button) => button.name),
                };
            },
            await this.message(name),
            GROUP
        );
    }

    async hasMore(name) {
        const bar = `${await this.message(name)} .o-mail-Message-actions`;
        return this.evaluate(
            (s) => Boolean(document.querySelector(`${s} :is([name^="more-action"], i.fa-ellipsis-h, i.fa-ellipsis-v)`)),
            bar
        );
    }

    async clickMore(name) {
        const message = await this.hover(name);
        await this.evaluate((s) => {
            const bar = document.querySelector(`${s} .o-mail-Message-actions`);
            const more =
                bar.querySelector('[name^="more-action"]') ??
                bar.querySelector('i.fa-ellipsis-h, i.fa-ellipsis-v').closest('button');
            more.setAttribute('data-check-more', '');
        }, message);
        await this.click(`${message} [data-check-more]`);
        await this.waitFor(MENU);
    }

    // What Odoo itself offers, by the ids of actions.js
    async menuActions(name) {
        // [ODOO] < 20.0 shows the few actions of a system message without a menu
        if (!(await this.hasMore(name))) return [];
        await this.clickMore(name);
        const items = await this.evaluate(
            (menu) =>
                Array.from(document.querySelectorAll(`${menu} [role="menuitem"]`), (item) => ({
                    name: item.getAttribute('name'),
                    classes: Array.from(item.querySelectorAll('i'), (icon) => icon.className).join(' '),
                })),
            MENU
        );
        await this.press('Escape');
        await until(() => this.evaluate((menu) => !document.querySelector(menu), MENU), 'the menu to close');
        const isAction = (action, item) =>
            item.name
                ? action.odooIDs.includes(item.name)
                : action.menuIcons?.some((icon) => item.classes.split(' ').includes(icon));
        return items.map((item) => ACTIONS.find((action) => isAction(action, item))?.id).filter(Boolean);
    }

    async act(name, action) {
        const message = await this.hover(name);
        return this.clickWatching(`${message} ${GROUP} [data-joorney-action="${action}"]`, MENU);
    }

    // Each frame: the menu Joorney clicks in must never be seen. Returns the count of frames where it was
    async clickWatching(selector, menu) {
        await this.evaluate((watched) => {
            globalThis.seenFrames = 0;
            globalThis.isWatching = true;
            const watch = () => {
                if (document.querySelector(watched)?.checkVisibility({ visibilityProperty: true }))
                    globalThis.seenFrames++;
                if (globalThis.isWatching) requestAnimationFrame(watch);
            };
            watch();
        }, menu);
        await this.click(selector);
        await sleep(700);
        return this.evaluate(() => {
            globalThis.isWatching = false;
            return globalThis.seenFrames;
        });
    }

    // The focus is in the editor of a message
    isEditing() {
        return this.evaluate(() => Boolean(document.activeElement.closest('.o-mail-Message .o-mail-Composer')));
    }

    isMenuOpen() {
        return this.evaluate(
            (menu) => Boolean(document.querySelector(menu)?.checkVisibility({ visibilityProperty: true })),
            MENU
        );
    }
}
//#endregion

//#region Rules
const MESSAGE = {
    isSystem: false,
    isNote: false,
    isEmail: false,
    isDeleted: false,
    isOwn: true,
    isAdmin: false,
    hasText: true,
    hasMenu: true,
    shownByOdoo: [],
};

function checkRules() {
    const show = (message, version = 20, chosen = ALL_IDS) =>
        actionsToShow(findActions(chosen), { ...MESSAGE, ...message }, version).map(({ id }) => id);
    const shows = (id, message, version) => show(message, version, [id]).length === 1;

    assert.deepEqual(
        show({}, 20, ['edit', 'unknown', 'reader', 'edit']),
        ['edit', 'reader'],
        'unknown and repeated ids'
    );
    assert.deepEqual(show({}, 20, ALL_IDS.toReversed()), show({}), "always the order of Odoo's menu");
    assert.deepEqual(show({ hasMenu: false }), [READER], 'without "...", Odoo already shows everything');
    assert.ok(!shows('edit', { shownByOdoo: ['edit'] }), 'never twice');
    assert.ok(!shows('pin', { shownByOdoo: ['unpin'] }), 'never twice, under its other name');

    assert.ok(shows('edit', {}), 'edit: own message');
    assert.ok(!shows('edit', { isOwn: false }), 'edit: message of someone else');
    assert.ok(shows('edit', { isOwn: false, isAdmin: true }), 'edit: administrator');
    for (const kind of ['isEmail', 'isSystem', 'isDeleted'])
        assert.ok(!shows('edit', { [kind]: true, isAdmin: true }), `edit: ${kind}`);
    assert.ok(shows('reply-to', { isNote: true, isOwn: false }, 19), 'reply: note of someone else');
    assert.ok(!shows('reply-to', { isNote: true }, 19), 'reply: own note');
    assert.ok(!shows('reply-to', { isNote: true, isOwn: false }, 18.4), 'reply: from 19.0');
    assert.ok(shows('reply-all', {}, 18.2) && !shows('reply-all', { isNote: true }, 18.2), 'reply all: not on a note');
    assert.ok(shows('forward', { isNote: true }, 18.2) && !shows('forward', {}, 18.1), 'forward: from 18.2');
    assert.ok(shows('pin', { isSystem: true }, 19.1) && !shows('pin', {}, 19), 'pin: from 19.1');
    assert.ok(shows('copy-link', {}, 18) && !shows('copy-link', {}, 17.4), 'copy the link: from 18.0');
    assert.ok(!shows(READER, { hasText: false }), 'reader: without text');
    console.info('rules: done');
}
//#endregion

//#region Checks
// The amount Odoo writes in the chatter when it changes
const TRACKING = '1,234.00';
const KINDS = ['Ownmessage', 'Ownnote', 'Othermessage', 'Othernote', 'Wideemail', TRACKING];

async function prepareRecords(page) {
    const context = { mail_create_nosubscribe: true, mail_auto_subscribe_no_notify: true };
    const [demo] = await page.rpc('res.users', 'search_read', [[['login', '=', 'demo']], ['partner_id']]);
    const create = { name: 'Message Actions', type: 'opportunity', user_id: demo.id };
    const [lead] = [await page.rpc('crm.lead', 'create', [[create]], { context })].flat();
    // Nobody to send an email to
    const followers = await page.rpc('mail.followers', 'search_read', [
        [
            ['res_model', '=', 'crm.lead'],
            ['res_id', '=', lead],
        ],
        ['partner_id'],
    ]);
    await page.rpc('crm.lead', 'message_unsubscribe', [[lead], followers.map(({ partner_id }) => partner_id[0])]);
    const post = (body, values = {}) =>
        page.rpc('crm.lead', 'message_post', [[lead]], {
            body,
            message_type: 'comment',
            subtype_xmlid: 'mail.mt_comment',
            context,
            ...values,
        });
    const note = { subtype_xmlid: 'mail.mt_note' };
    const other = { author_id: demo.partner_id[0] };
    const html = `<p>Wideemail <a href="https://example.com/">site</a></p>
        <table width="1500"><tr><td style="color: rgb(1, 2, 3);">Left</td><td align="right">Right</td></tr></table>
        <div data-o-mail-quote="1">Quotedtext</div>`;
    await post(html, { ...other, message_type: 'email', body_is_html: true });
    await post('Othermessage', other);
    await post('Othernote', { ...other, ...note });
    await post('Ownnote', note);
    await post('Ownmessage');
    await page.rpc('crm.lead', 'write', [[lead], { expected_revenue: 1234, priority: '2' }]);
    return { lead };
}

async function compareWithMenu(page, expect, kinds) {
    for (const kind of kinds) {
        await page.hover(kind);
        const { joorney, odoo } = await page.buttons(kind);
        const guessed = joorney.filter((id) => id !== READER).sort();
        const offered = (await page.menuActions(kind)).sort();
        expect(guessed.join() === offered.join(), `${kind}: [${guessed}] shown, [${offered}] in the menu of Odoo`);
        const twice = findActions(joorney).filter(({ odooIDs }) => odooIDs.some((id) => odoo.includes(id)));
        expect(!twice.length, `${kind}: ${twice.map(({ id }) => id)} shown twice`);
    }
}

const readClipboard = (page) => page.evaluate('navigator.clipboard.readText()');
const WIZARD = '.modal .o_mail_composer_form_view, .modal .o_form_view';

const ALL_CHECKS = {
    sameAsMenu: async (page, _records, expect) => {
        await compareWithMenu(page, expect, KINDS);
        await page.hover('Ownmessage');
        await page.screenshot('all-actions');
    },

    menuOrder: async (page, _records, expect) => {
        // [ODOO] < 19.0 has another order
        if (page.version < 19) return;
        const offered = await page.menuActions('Ownnote');
        const shown = (await page.buttons('Ownnote')).joorney.filter((id) => offered.includes(id));
        expect(shown.join() === offered.join(), `[${shown}] shown, [${offered}] in the menu of Odoo`);
        await page.hover('Ownnote');
        await page.screenshot('menu-order');
    },

    chosen: async (page, { lead }, expect, { setSettings }) => {
        await setSettings({ messageActionsVisible: ['reader', 'copy-link', 'edit'] });
        await page.openRecord(lead);
        // Edit is not in the menu of the messages of the user ([ODOO] 19.0)
        await page.hover('Othermessage');
        const { joorney } = await page.buttons('Othermessage');
        // [ODOO] 18.0+ has the link
        const expected = ['edit', 'copy-link', 'reader'].filter((id) => page.version >= 18 || id !== 'copy-link');
        expect(joorney.join() === expected.join(), `${joorney} instead of ${expected}`);
        await page.screenshot('chosen');
    },

    edit: async (page, { lead }, expect, { setSettings }) => {
        await setSettings({ messageActionsVisible: ['edit', 'copy-link', 'reader'] });
        await page.openRecord(lead);
        // [ODOO] 19.0+ has its own Edit button on the messages of the user: the message of someone else, as an
        // administrator
        const seen = await page.act('Othermessage', 'edit');
        expect(seen === 0, `the menu was seen during ${seen} frames`);
        await until(() => page.isEditing(), 'the focus in the editor');
        await page.send('Input.insertText', { text: ' changed' });
        await page.screenshot('editing');
        await page.saveEdit();
        const isSaved = () =>
            page.evaluate(
                (chatter) =>
                    Array.from(document.querySelectorAll(`${chatter} .o-mail-Message-body`)).some((body) =>
                        body.textContent.includes('Othermessage changed')
                    ),
                CHATTER
            );
        await until(isSaved, 'the new text');
        await sleep(300);
        await page.act('Othermessage', 'edit');
        await until(() => page.isEditing(), 'the same message edited again');
        await page.press('Escape');
    },

    clipboard: async (page, _records, expect) => {
        if (page.version < 18) return;
        const seen = await page.act('Othermessage', 'copy-link');
        expect(seen === 0, `the menu was seen during ${seen} frames`);
        expect(/\/mail\/message\/\d+$/.test(await readClipboard(page)), `link: ${await readClipboard(page)}`);
    },

    sending: async (page, { lead }, expect) => {
        const wizards = [];
        if (page.version >= 18.2) wizards.push('reply-all', 'forward');
        for (const action of wizards) {
            // [ODOO] 20.0+ shows some of them itself
            const kind = [];
            for (const name of ['Othermessage', 'Ownmessage', 'Wideemail'])
                if ((await page.buttons(name)).joorney.includes(action)) kind.push(name);
            if (!kind.length) continue;
            await page.act(kind[0], action);
            await until(() => page.rect(WIZARD), `the window of ${action}`).catch((error) =>
                expect(false, error.message)
            );
            await page.openRecord(lead);
        }
        if (page.version >= 19 && (await page.buttons('Othernote')).joorney.includes('reply-to')) {
            await page.act('Othernote', 'reply-to');
            expect(await page.rect('.o-mail-Chatter .o-mail-Composer'), 'Reply opens the composer');
        }
    },

    pin: async (page, { lead }, expect) => {
        if (page.version < 19.1) return;
        await page.act('Ownnote', 'pin');
        // [ODOO] 20.0+ does not ask
        const pinned = await page.rpc('mail.message', 'search_count', [
            [
                ['res_id', '=', lead],
                ['model', '=', 'crm.lead'],
                ['pinned_at', '!=', false],
            ],
        ]);
        expect(pinned || (await page.rect('.modal')), 'Pin asks, or pins');
        await page.press('Escape');
    },

    // A wrong guess: Odoo does not offer the action of the button
    notInMenu: async (page, _records, expect) => {
        const { odooIDs, menuIcons } = ACTIONS.find(({ id }) => id === 'edit');
        await page.evaluate(
            (menu, names, icons) => {
                // Before Joorney reads the menu: the observers are called in the order of their creation
                const observer = new MutationObserver(() => {
                    const opened = document.querySelector(menu);
                    if (!opened) return;
                    observer.disconnect();
                    for (const name of names) opened.querySelector(`[name="${name}"]`)?.setAttribute('name', 'other');
                    for (const icon of icons) opened.querySelector(`i.${icon}`)?.classList.remove(icon);
                });
                observer.observe(document.documentElement, { childList: true, subtree: true });
            },
            MENU,
            odooIDs,
            menuIcons ?? []
        );
        await page.act('Othermessage', 'edit');
        expect(await page.isMenuOpen(), 'the menu of Odoo stays open');
        expect(
            page.logs.some((log) => log.includes('it does not have the item')),
            'a warning in the console'
        );
        await page.screenshot('not-in-menu');
        await page.press('Escape');
        await sleep(300);
        await page.clickMore('Othermessage');
        expect(await page.isMenuOpen(), 'the menu of Odoo still works');
        await page.press('Escape');
    },

    // Switch of the Technical page
    shownClicks: async (page, _records, expect, { setSettings }) => {
        await setSettings({ showSimulatedClicks: true });
        const seen = await page.act('Othermessage', 'edit');
        expect(seen > 10, `the menu was seen during ${seen} frames only`);
        expect(!(await page.isEditing()), 'nothing is clicked yet');
        await page.screenshot('shown-click');
        await until(() => page.isEditing(), 'the editor');
        expect(!(await page.isMenuOpen()), 'the menu closes');
    },

    // The menu of another message is open when the user clicks. It opens over the messages below: the click is above
    openMenu: async (page) => {
        await page.clickMore('Othermessage');
        await page.act('Othernote', 'edit');
        await until(() => page.isEditing(), 'the editor');
    },

    composerKept: async (page, _records, expect) => {
        await page.click('.o-mail-Chatter-logNote');
        await page.waitFor('.o-mail-Composer-input, .o-mail-Composer [contenteditable="true"]');
        await sleep(300);
        await page.send('Input.insertText', { text: 'Not sent yet' });
        await page.act('Ownmessage', page.version >= 18 ? 'copy-link' : 'reader');
        await page.press('Escape');
        const text = await page.evaluate(() => {
            const input = document.querySelector('.o-mail-Chatter .o-mail-Composer :is(textarea, [contenteditable])');
            return input?.value ?? input?.textContent;
        });
        expect(text?.includes('Not sent yet'), `text of the composer: ${text}`);
    },

    reader: async (page, _records, expect) => {
        const read = () =>
            page.evaluate(() => {
                const dialog = document.querySelector('.joorney-reader');
                if (!dialog) return null;
                const host = [...dialog.querySelectorAll('*')].find((node) => node.shadowRoot);
                const cell = host?.shadowRoot.querySelector('td');
                const quote = host?.shadowRoot.querySelector('[data-o-mail-quote]');
                return {
                    author: dialog.querySelector('strong').textContent,
                    date: dialog.querySelector('small').textContent,
                    text: dialog.querySelector('[data-role="body"]').textContent + (host?.shadowRoot.textContent ?? ''),
                    position: dialog.querySelector('[data-role="position"]').textContent,
                    color: cell && getComputedStyle(cell).color,
                    isQuoteShown: quote?.checkVisibility(),
                    link: host?.shadowRoot.querySelector('a')?.target,
                    width: dialog.getBoundingClientRect().width,
                    isWholePage:
                        dialog.offsetWidth === document.documentElement.clientWidth &&
                        dialog.offsetHeight === window.innerHeight,
                };
            });
        await page.act('Wideemail', 'reader');
        const email = await read();
        expect(email?.text.includes('Wideemail'), 'the email is shown');
        expect(email?.author && email.date, `author and date: ${email?.author}, ${email?.date}`);
        expect(email?.color === 'rgb(1, 2, 3)', `the style of the email: ${email?.color}`);
        expect(email?.isQuoteShown, 'the quoted text is unfolded');
        expect(email?.link === '_blank', 'the links open in a tab');
        expect(email?.width > 1000, `${email?.width}px wide`);
        await page.screenshot('reader');
        const fullButton = '.joorney-reader [data-joorney-action="full"]';
        await page.click(fullButton);
        expect((await read()).isWholePage, 'it fills the page');
        await page.screenshot('reader-full');
        await page.click(fullButton);
        expect((await read()).width === email.width, 'and goes back to its width');
        await page.click(fullButton);
        await page.press('ArrowLeft');
        expect((await read()).text.includes('Othermessage'), 'left arrow: the newer message');
        await page.press('ArrowRight');
        expect((await read()).position === email.position, 'right arrow: back to the email');
        await page.press('Escape');
        expect((await read()) === null, 'Escape closes it');
        expect(await page.rect('.o_form_view'), 'and nothing else');
        await page.act('Ownnote', 'reader');
        const note = await read();
        expect(note?.text.includes('Ownnote'), 'a note');
        expect(note?.isWholePage, 'it opens again in the last size');
        await page.click(fullButton);
        await page.mouse('mousePressed', 5, 5);
        await page.mouse('mouseReleased', 5, 5);
        expect((await read()) === null, 'a click outside closes it');
    },

    // To look at: run with --screenshots
    darkTheme: async (page, { lead }) => {
        // Odoo follows the system when its cookie does not agree
        const setTheme = async (value) => {
            await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value }] });
            await page.send('Network.setCookie', { name: 'color_scheme', value, url: page.origin });
        };
        await setTheme('dark');
        await page.openRecord(lead);
        await page.hover('Ownmessage');
        await page.screenshot('dark-actions');
        await page.act('Wideemail', 'reader');
        await page.screenshot('dark-reader');
        await setTheme('light');
    },

    // Its own changes would call it again without end
    idle: async (page, _records, expect) => {
        await page.hover('Ownmessage');
        await sleep(500);
        const changes = await page.evaluate(async () => {
            let count = 0;
            const observer = new MutationObserver((mutations) => {
                count += mutations.length;
            });
            observer.observe(document.documentElement, { childList: true, subtree: true });
            await new Promise((resolve) => setTimeout(resolve, 1500));
            observer.disconnect();
            return count;
        });
        expect(changes < 20, `${changes} changes of the page in 1.5s`);
    },

    // From the next record, without loading the page
    nextRecord: async (page, _records, expect) => {
        await page.goto(
            page.version < 17.2
                ? '/web#action=crm.crm_lead_opportunities&view_type=list'
                : '/odoo/action-crm.crm_lead_all_leads'
        );
        await page.click('.o_data_row .o_data_cell[name="name"], .o_data_row .o_data_cell');
        await page.waitFor(GROUP);
        const address = await page.evaluate('location.href');
        await page.click('.o_pager_next');
        await until(() => page.evaluate((old) => location.href !== old, address), 'the next record');
        await until(() => page.evaluate("Boolean(document.querySelector('.o-mail-Message'))"), 'its messages');
        await sleep(700);
        // A message without menu may have nothing for Joorney to show
        const missing = await page.evaluate(
            (chatter, group) =>
                Array.from(document.querySelectorAll(`${chatter} .o-mail-Message-actions`)).filter(
                    (bar) =>
                        bar.querySelector('[name^="more-action"], i.fa-ellipsis-h, i.fa-ellipsis-v') &&
                        !bar.querySelector(group)
                ).length,
            CHATTER,
            GROUP
        );
        expect(missing === 0, `${missing} messages without buttons`);
    },

    // Joorney also changes the chatter with these
    neighbours: async (page, { lead }, expect, { setSettings }) => {
        await setSettings(
            Object.fromEntries(
                ['pinMessage', 'followUnfollow', 'assignMeTask'].flatMap((name) => [
                    [`${name}Enabled`, true],
                    [`${name}WhitelistMode`, false],
                ])
            )
        );
        await page.openRecord(lead);
        // Pin Message waits 2s
        await sleep(2500);
        await compareWithMenu(page, expect, ['Ownmessage', 'Othernote']);
        await page.screenshot('neighbours');
    },

    // Uses the same hidden click (clickInMenu of src/utils/util.js)
    followUnfollow: async (page, { lead }, expect, { setSettings }) => {
        // [ODOO] < 18.3 has its own button
        if (page.version < 18.3) return;
        await setSettings({ followUnfollowEnabled: true, followUnfollowWhitelistMode: false });
        await page.openRecord(lead);
        const isFollowed = async () => {
            const [{ message_is_follower }] = await page.rpc('crm.lead', 'read', [[lead], ['message_is_follower']]);
            return message_is_follower;
        };
        for (const followed of [!(await isFollowed()), await isFollowed()]) {
            const seen = await page.clickWatching('.joorney_follow_unfollow_button', '.o-mail-Followers-dropdown');
            expect(seen === 0, `the menu was seen during ${seen} frames`);
            await until(async () => (await isFollowed()) === followed, followed ? 'the follow' : 'the unfollow');
            const isShown = await page.evaluate(() =>
                document.querySelector('.joorney_follow_unfollow_button').classList.contains('text-success')
            );
            expect(isShown === followed, `the button shows ${isShown ? 'Following' : 'Follow'}`);
        }
        await page.click('.o-mail-Followers-button');
        await page.waitFor('.o-mail-Followers-dropdown');
        const isVisible = await page.evaluate(() =>
            document.querySelector('.o-mail-Followers-dropdown').checkVisibility({ visibilityProperty: true })
        );
        expect(isVisible, 'the menu of Odoo still shows');
        await page.press('Escape');
    },

    discuss: async (page, _records, expect) => {
        await page.goto(page.version < 17.2 ? '/web#action=mail.action_discuss' : '/odoo/discuss');
        await page.waitFor('.o-mail-Discuss');
        await sleep(1000);
        expect(!(await page.evaluate((group) => document.querySelector(group), GROUP)), 'nothing in Discuss');
    },

    notAllowed: async (page, { lead }, expect, { setSettings }) => {
        for (const settings of [
            { messageActionsWhitelistMode: true },
            { messageActionsEnabled: false },
            { messageActionsVisible: [] },
        ]) {
            await setSettings({ ...SETTINGS, ...settings });
            await page.openRecord(lead, { hasButtons: false });
            await sleep(1000);
            const count = await page.evaluate((group) => document.querySelectorAll(group).length, GROUP);
            expect(count === 0, `${JSON.stringify(settings)}: Odoo is unchanged`);
        }
    },

    normalUser: async (page, { lead }, expect) => {
        await page.login('demo');
        await page.openRecord(lead);
        await compareWithMenu(page, expect, KINDS);
    },
};
//#endregion

checkRules();
// Two Chromes on each address take half the time
if (origins.length)
    await runChecks({
        Page: MessagePage,
        settings: SETTINGS,
        prepareRecords,
        start: (page, { lead }) => page.openRecord(lead),
        checks: ALL_CHECKS,
        shares: 2,
    });
