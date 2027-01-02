// Run in the page by index.js, bundled with the content script: the line above the editor and its Tools menu, with a
// 'chrome' in memory. The page script is the built one, loaded by the content script itself.
import { chromeStub } from '../../../gh-page/src/chrome_stub.js';
import { loadSessionInfo } from '../../../src/api/session.js';
import AdvancedCodeEditorContentFeature from '../../../src/features/advancedCodeEditor/content.js';
import { DATA, dispatch, EVENT, NAME } from '../../../src/features/advancedCodeEditor/events.js';
import { isToolNeeded, TOOLS } from '../../../src/features/advancedCodeEditor/tools.js';

const { version } = document.querySelector('script[data-version]').dataset;
const storage = chromeStub.storage.sync;
const errors = [];
const check = (condition, label) => {
    if (!condition) errors.push(label);
};
window.addEventListener('error', ({ message }) => errors.push(`uncaught: ${message}`));
window.addEventListener('unhandledrejection', ({ reason }) => errors.push(`uncaught: ${reason}`));

const wait = (delay) => new Promise((resolve) => setTimeout(resolve, delay));
async function until(condition, label) {
    for (let attempt = 0; attempt < 60; attempt++) {
        if (condition()) return;
        await wait(25);
    }
    errors.push(`timeout: ${label}`);
}

function createEditor() {
    const parent = document.createElement('div');
    parent.innerHTML = '<div class="w-100"></div>';
    document.body.append(parent);
    const element = parent.firstElementChild;
    const editor = window.ace.edit(element);
    editor.setOptions({ maxLines: 200, showPrintMargin: false, useWorker: false });
    editor.session.setValue('if record:\n    log(record)\n');
    editor.session.setMode('ace/mode/python');
    element.dataset.mode = 'python';
    return editor;
}

const hasOdooSearch = Boolean(window.ace.require('ace/ext/searchbox'));

// Closed while the files are loading: no part of the editor takes its extensions
async function checkClosed() {
    const editor = createEditor();
    const feature = await startFeature();
    find(editor, '.joorney-status-toggle').click();
    editor.container.parentElement.remove();
    editor.destroy();
    await until(() => window.ace.require('ace/ext/language_tools'), 'files loaded for a closed editor');
    // The page script comes last
    await wait(300);
    check(!window.ace.require('ace/ext/prompt'), 'palette left to the standard editors');
    check(Boolean(window.ace.require('ace/ext/searchbox')) === hasOdooSearch, 'search left to the standard editors');
    feature.unload();
}

async function startFeature() {
    const feature = new AdvancedCodeEditorContentFeature();
    feature.versionInfo = { version };
    feature.observeDOMChange();
    await feature.loadFeature();
    return feature;
}

const getLine = (editor) => editor.container.previousElementSibling;
const find = (editor, selector) => getLine(editor).querySelector(selector);
const getControl = (editor, setting) => find(editor, `[data-setting="${setting}"]`);
const isMenuOpen = (editor) => find(editor, '.joorney-status-menu').matches(':popover-open');
const press = (target) => {
    const event = new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
};

async function openMenu(editor) {
    const menu = find(editor, '.joorney-status-menu');
    find(editor, '.joorney-status-menu-toggle').click();
    // The focus goes to the menu once it is ready
    await until(() => document.activeElement === menu, 'menu opened');
    await wait(20);
}

function select(editor, setting, value) {
    const control = getControl(editor, setting);
    control.value = value;
    control.dispatchEvent(new Event('change', { bubbles: true }));
}

async function checkMenu(editor) {
    const menuToggle = find(editor, '.joorney-status-menu-toggle');
    check(menuToggle.hidden, 'Tools button on a standard editor');
    find(editor, '.joorney-status-toggle').click();
    await until(() => !menuToggle.hidden && find(editor, '.joorney-status-info').textContent, 'Joorney mode');

    await openMenu(editor);
    const shown = [...getLine(editor).querySelectorAll('[role="switch"]')].map(({ dataset }) => dataset.setting);
    const expected = TOOLS.filter((tool) => isToolNeeded(tool, version)).map(({ setting }) => setting);
    check(
        shown.join() === [...expected, 'advancedCodeEditorWrap', 'advancedCodeEditorShortHelp'].join(),
        `tools in the menu: ${shown}`
    );
    check(getControl(editor, 'advancedCodeEditorPalette').checked, 'palette on in the menu');
    check(!getControl(editor, 'advancedCodeEditorWrap').checked, 'wrap off in the menu');
    check(getControl(editor, 'advancedCodeEditorShortHelp').checked, 'short help on in the menu');

    let leaked = 0;
    const onEvent = () => leaked++;
    for (const name of ['change', 'input', 'click']) document.addEventListener(name, onEvent);
    const { commands } = editor.commands;
    getControl(editor, 'advancedCodeEditorPalette').click();
    // Hidden by the palette
    await until(() => commands.showSettingsMenu, 'palette off');
    const saved = await storage.get(['advancedCodeEditorPalette']);
    check(saved.advancedCodeEditorPalette === false, 'palette not saved');
    check(commands.toggleFullScreen, 'another tool stopped');
    check(isMenuOpen(editor), 'menu closed by a change');

    select(editor, 'advancedCodeEditorFontSize', '20');
    await until(() => editor.getFontSize() === 20, 'font size');
    const { advancedCodeEditorFontSize } = await storage.get(['advancedCodeEditorFontSize']);
    check(advancedCodeEditorFontSize === 20, `font size saved as ${JSON.stringify(advancedCodeEditorFontSize)}`);
    select(editor, 'advancedCodeEditorTheme', 'monokai');
    const [{ textContent: themeLabel }] = getControl(editor, 'advancedCodeEditorTheme').selectedOptions;
    check(themeLabel === 'Monokai (Odoo dark)', `label of the theme of Odoo: ${themeLabel}`);
    await until(() => editor.getTheme() === 'ace/theme/monokai', 'theme');
    await checkDownloadedTheme(editor);
    getControl(editor, 'advancedCodeEditorStatusBar').click();
    await until(() => !find(editor, '.joorney-status-info').textContent, 'cursor position gone');
    check(leaked === 0, `${leaked} events of the menu reached Odoo`);
    for (const name of ['change', 'input', 'click']) document.removeEventListener(name, onEvent);
    await checkSlowTheme(editor);
}

async function checkDownloadedTheme(editor) {
    const { sendMessage } = chromeStub.runtime;
    const requests = [];
    chromeStub.runtime.sendMessage = async ({ action, theme }) => {
        requests.push([action, theme].join(' '));
        // Offline for the other themes
        return theme === 'dracula' ? { cssClass: 'ace-dracula', cssText: '', isDark: true } : undefined;
    };
    select(editor, 'advancedCodeEditorTheme', 'dracula');
    await until(() => editor.container.classList.contains('ace-dracula'), 'downloaded theme');
    select(editor, 'advancedCodeEditorTheme', 'one_dark');
    await until(() => !editor.container.classList.contains('ace-dracula'), 'theme of Odoo when the download fails');
    check(find(editor, '.joorney-status-info').textContent, 'a failed download stopped the tools');
    check(requests.join() === 'GET_EDITOR_THEME dracula,GET_EDITOR_THEME one_dark', `themes asked: ${requests}`);
    chromeStub.runtime.sendMessage = sendMessage;
}

// The download never ends
async function checkSlowTheme(editor) {
    const { sendMessage } = chromeStub.runtime;
    chromeStub.runtime.sendMessage = () => new Promise(() => {});
    select(editor, 'advancedCodeEditorTheme', 'nord_dark');
    await wait(50);
    const button = find(editor, '.joorney-status-toggle');
    button.click();
    check(editor.getFontSize() !== 20, 'back to the standard editor');
    button.click();
    await until(() => editor.getFontSize() === 20, 'tools without waiting for the theme');
    check(!button.disabled, 'button waiting for the theme');
    select(editor, 'advancedCodeEditorFontSize', '16');
    await until(() => editor.getFontSize() === 16, 'change without waiting for the theme');
    select(editor, 'advancedCodeEditorTheme', 'odoo');
    await wait(50);
    chromeStub.runtime.sendMessage = sendMessage;
}

// What Odoo answers, by model
const RECORDS = {
    'ir.model.fields': { id: 12 },
    'ir.model': { id: 34 },
    'ir.model.data': { id: 1, model: 'res.groups', res_id: 56 },
    'ir.actions.actions': { id: 78, type: 'ir.actions.act_window' },
};
const LINKS = [
    [{ kind: NAME.FIELD, name: 'country_id', model: 'res.partner' }, 'ir.model.fields/12'],
    [{ kind: NAME.MODEL, name: 'res.partner' }, 'ir.model/34'],
    [{ kind: NAME.VARIABLE, name: 'record', model: 'res.partner' }, 'ir.model/34'],
    [{ kind: NAME.XML_ID, name: 'base.group_user' }, 'res.groups/56'],
    [{ kind: NAME.ACTION, name: '78' }, 'ir.actions.act_window/78'],
];

async function checkLinks(editor) {
    const { fetch, open } = window;
    let opened;
    window.open = (url) => {
        opened = url;
        return window;
    };
    window.fetch = async ({ url }) => {
        const model = url.match(/call_kw\/([\w.]+)\/search_read/)[1];
        return new Response(JSON.stringify({ result: [RECORDS[model]] }));
    };
    for (const [name, record] of LINKS) {
        opened = undefined;
        dispatch(editor.container, EVENT.OPEN, name);
        await until(() => opened, `link of ${JSON.stringify(name)}`);
        check(opened === `${location.origin}/odoo/${record}`, `link of ${JSON.stringify(name)}: ${opened}`);
    }
    opened = undefined;
    window.fetch = async () => new Response(JSON.stringify({ result: [] }));
    dispatch(editor.container, EVENT.OPEN, { kind: NAME.MODEL, name: 'unknown.model' });
    await wait(100);
    check(!opened, `link of an unknown model: ${opened}`);
    Object.assign(window, { fetch, open });
}

async function checkDefinition(editor) {
    const { fetch } = window;
    const answers = [];
    const onResponse = (event) => answers.push(JSON.parse(event.detail).exists);
    editor.container.addEventListener(EVENT.DATA_RESPONSE, onResponse);
    for (const [name, result] of [
        ['some.model', [{ id: 1 }]],
        ['other.model', []],
    ]) {
        window.fetch = async () => new Response(JSON.stringify({ result }));
        const definition = { kind: NAME.MODEL, name };
        dispatch(editor.container, EVENT.DATA_REQUEST, { id: 1, kind: DATA.DEFINITION, definition });
        await until(() => answers.length === (result.length ? 1 : 2), `definition of ${name}`);
    }
    check(answers.join() === 'true,false', `definitions: ${answers}`);
    editor.container.removeEventListener(EVENT.DATA_RESPONSE, onResponse);
    window.fetch = fetch;
}

async function checkFieldDetails(editor) {
    const { fetch } = window;
    let kwargs;
    window.fetch = async (request) => {
        ({ kwargs } = (await request.json()).params);
        return new Response(JSON.stringify({ result: { state: { store: false } } }));
    };
    let answer;
    const onResponse = (event) => {
        answer = event.detail;
    };
    editor.container.addEventListener(EVENT.DATA_RESPONSE, onResponse);
    const request = { id: 1, kind: DATA.FIELD_DETAILS, model: 'sale.order', name: 'state' };
    dispatch(editor.container, EVENT.DATA_REQUEST, request);
    await until(() => answer, 'details of a field');
    check(answer === '{"id":1,"details":{"store":false}}', `details of a field: ${answer}`);
    check(kwargs?.allfields.join() === 'state' && kwargs.attributes.includes('selection'), 'more than one field asked');
    editor.container.removeEventListener(EVENT.DATA_RESPONSE, onResponse);
    window.fetch = fetch;
}

// What a name may hold after an "if": only known when it is the same model, whatever the path
async function checkOtherValues(editor) {
    const { fetch } = window;
    const fields = { partner_id: { type: 'many2one', relation: 'res.partner' }, name: { type: 'char' } };
    window.fetch = async () => new Response(JSON.stringify({ result: fields }));
    let answer;
    const onResponse = (event) => {
        answer = JSON.parse(event.detail);
    };
    editor.container.addEventListener(EVENT.DATA_RESPONSE, onResponse);
    const partner = { model: 'res.partner', path: [] };
    const order = { model: 'sale.order', path: [] };
    for (const [label, expected, [first, ...others]] of [
        ['same model', 'res.partner', [partner, { model: 'sale.order', path: ['partner_id'] }]],
        ['other model', undefined, [partner, { model: 'sale.order', path: ['partner_id'] }, order]],
        ['records or text', undefined, [partner, { model: 'sale.order', path: ['name'] }]],
        [
            'text',
            'char',
            [
                { model: 'sale.order', path: ['name'] },
                { model: 'res.partner', path: ['name'] },
            ],
        ],
        ['unknown field', undefined, [partner, { model: 'sale.order', path: ['foo'] }]],
    ]) {
        answer = undefined;
        dispatch(editor.container, EVENT.DATA_REQUEST, { id: 1, kind: DATA.FIELDS, ...first, others });
        await until(() => answer, `several values, ${label}`);
        const found = answer?.model ?? answer?.type;
        check(found === expected, `several values, ${label}: ${found}`);
    }
    editor.container.removeEventListener(EVENT.DATA_RESPONSE, onResponse);
    window.fetch = fetch;
}

async function request(editor, data) {
    let answer;
    const onResponse = (event) => {
        answer = JSON.parse(event.detail);
    };
    editor.container.addEventListener(EVENT.DATA_RESPONSE, onResponse);
    dispatch(editor.container, EVENT.DATA_REQUEST, { id: 1, ...data });
    await until(() => answer, `answer to ${JSON.stringify(data)}`);
    editor.container.removeEventListener(EVENT.DATA_RESPONSE, onResponse);
    return answer ?? {};
}

// The fields of an inherited view are only known when its changes are not in a sub-view
async function checkScope(editor) {
    const { fetch } = window;
    const fields = { line_ids: { type: 'one2many', relation: 'x.line' }, name: { type: 'char' } };
    const answers = { 'x.order': fields, 'x.line': { price: { type: 'float' } } };
    window.fetch = async ({ url }) =>
        new Response(JSON.stringify({ result: answers[Object.keys(answers).find((model) => url.includes(model))] }));
    for (const [label, expected, viewType, scope] of [
        ['field of the view', 'x.order', 'form', { roots: [], anchor: { path: [], name: 'name' } }],
        ['field of a sub-view', undefined, 'form', { roots: [], anchor: { path: [], name: 'price' } }],
        ['field in a named sub-view', 'x.order', 'form', { roots: [], anchor: { path: ['line_ids'], name: 'price' } }],
        ['list of a form', undefined, 'form', { roots: ['list'] }],
        ['list of a list', 'x.order', 'list', { roots: ['list'] }],
        ['list of an unknown view', undefined, undefined, { roots: ['list'] }],
    ]) {
        const { model } = await request(editor, { kind: DATA.FIELDS, model: 'x.order', path: [], viewType, scope });
        check(model === expected, `scope, ${label}: ${model}`);
    }
    window.fetch = fetch;
}

// Labels in the language of the user, and methods asked again after an error of the server
async function checkAnswers(editor) {
    const session = document.createElement('script');
    session.type = 'text/javascript';
    session.textContent = 'window.odoo ??= {}; odoo.__session_info__ = {"user_context": {"lang": "fr_BE"}};';
    document.head.append(session);
    await loadSessionInfo();

    const { fetch } = window;
    const languages = [];
    window.fetch = async (sent) => {
        languages.push((await sent.json()).params.kwargs.context?.lang);
        return new Response(JSON.stringify({ result: { name: { type: 'char' } } }));
    };
    await request(editor, { kind: DATA.FIELDS, model: 'x.lang', path: [] });
    await request(editor, { kind: DATA.FIELD_DETAILS, model: 'x.lang', name: 'name' });
    check(languages.join() === 'fr_BE,fr_BE', `language of the fields: ${languages}`);

    if (Number.parseFloat(version) >= 19) {
        const statuses = [502, 200];
        window.fetch = async (sent) => {
            if (typeof sent !== 'string') return new Response(JSON.stringify({ result: {} }));
            const status = statuses.shift();
            return new Response(JSON.stringify({ methods: { action_done: { signature: '()' } } }), { status });
        };
        const methods = { kind: DATA.METHODS, model: 'x.methods', path: [] };
        check(!(await request(editor, methods)).methods, 'methods of a server error');
        check((await request(editor, methods)).methods?.action_done, 'methods not asked again after an error');
    }
    window.fetch = fetch;
}

async function checkFullScreen(editor) {
    let escaped = 0;
    const onKeydown = () => escaped++;
    window.addEventListener('keydown', onKeydown);
    const isFullScreen = () => editor.container.classList.contains('joorney-full-screen');
    press(document.activeElement);
    check(!isMenuOpen(editor), 'Esc closes the menu');
    check(editor.isFocused(), 'the editor has the focus after Esc');

    find(editor, '.joorney-status-action').click();
    await until(isFullScreen, 'full screen');
    await openMenu(editor);
    const { left, top, right, bottom } = find(editor, '.joorney-status-menu').getBoundingClientRect();
    check(left >= 0 && top >= 20 && right <= innerWidth && bottom <= innerHeight, `menu at ${left} ${top}`);
    const target = document.elementFromPoint((left + right) / 2, top + 12);
    check(target?.closest('.joorney-status-menu'), 'menu under the full screen');
    getControl(editor, 'advancedCodeEditorWrap').click();
    await until(() => editor.session.getUseWrapMode(), 'wrap');
    check(isFullScreen(), 'wrap left the full screen');
    press(document.activeElement);
    check(!isMenuOpen(editor) && isFullScreen(), 'Esc closes the menu only');

    await openMenu(editor);
    const control = getControl(editor, 'advancedCodeEditorFullScreen');
    control.click();
    await until(() => !isFullScreen(), 'full screen left with its tool');
    await until(() => document.activeElement === control, 'focus back in the menu');
    check(find(editor, '.joorney-status-action').hidden, 'full screen button still there');
    check(escaped === 0, 'Esc reached Odoo');

    // Every tool off: the way back stays
    for (const { setting } of TOOLS) {
        if (getControl(editor, setting)?.checked) getControl(editor, setting).click();
    }
    await wait(100);
    check(!find(editor, '.joorney-status-menu-toggle').hidden, 'Tools button gone with every tool off');

    // The record is closed with the menu open
    editor.container.parentElement.remove();
    await wait(50);
    press(document.body);
    check(escaped === 1, 'Esc kept from Odoo after the editor is gone');
    window.removeEventListener('keydown', onKeydown);
}

async function checkAutoStart(feature) {
    feature.unload();
    await storage.set({ advancedCodeEditorAutoStart: true });
    const input = document.createElement('input');
    document.body.append(input);
    const editor = createEditor();
    input.focus();
    const next = await startFeature();
    const isOn = () => getLine(editor)?.classList.contains('joorney-status-on');
    await until(isOn, 'auto start');
    check(document.activeElement === input, 'auto start took the focus');
    find(editor, '.joorney-status-toggle').click();
    document.body.append(document.createElement('div'));
    await wait(100);
    check(!isOn(), 'started again after the user left Joorney mode');
    next.unload();
    check(!document.querySelector('.joorney-status-line'), 'line left after unload');
}

// --serve: the open menu, to look at. In the URL: 'dark', 'full' (full screen) and 'lang=fr'
async function showMenu(params) {
    await storage.set({ advancedCodeEditorTheme: params.has('dark') ? 'monokai' : 'odoo' });
    const editor = createEditor();
    await startFeature();
    find(editor, '.joorney-status-toggle').click();
    await until(() => !find(editor, '.joorney-status-menu-toggle').hidden, 'Joorney mode');
    if (params.has('full')) find(editor, '.joorney-status-action').click();
    await openMenu(editor);
}

async function runChecks() {
    try {
        await checkClosed();
        const editor = createEditor();
        const feature = await startFeature();
        await checkMenu(editor);
        await checkLinks(editor);
        await checkDefinition(editor);
        await checkFieldDetails(editor);
        await checkOtherValues(editor);
        await checkScope(editor);
        await checkAnswers(editor);
        await checkFullScreen(editor);
        await checkAutoStart(feature);
    } catch (error) {
        errors.push(error.stack);
    }
    const response = await fetch(`/result?index=${params.get('index')}`, {
        method: 'POST',
        body: JSON.stringify(errors),
    });
    location.href = await response.text();
}

const params = new URLSearchParams(location.search);
if (params.has('view')) await showMenu(params);
else await runChecks();
