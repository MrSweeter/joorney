// Run in the page by index.js. Plays the content script: loads the files of the tools, turns the mode on, answers the
// requests.
import { DATA, dispatch, EVENT } from '../../../src/features/advancedCodeEditor/events.js';
import { isToolNeeded, TOOL, TOOLS } from '../../../src/features/advancedCodeEditor/tools.js';

const { tools: requested, version } = document.querySelector('script[data-tools]').dataset;
const requestedTools = TOOLS.filter(({ id }) => requested === 'all' || id === requested);
const tools = requestedTools.filter((tool) => isToolNeeded(tool, version));
// The one of Odoo has to work too
const has = (id) => requestedTools.some((tool) => tool.id === id);
const errors = [];
const check = (condition, label) => {
    if (!condition) errors.push(label);
};
window.addEventListener('error', ({ message }) => errors.push(`uncaught: ${message}`));
const warn = console.warn;
console.warn = (...args) => {
    if (args[0] === '[Joorney]') errors.push(args.map(String).join(' '));
    warn(...args);
};

const wait = (delay) => new Promise((resolve) => setTimeout(resolve, delay));
async function until(condition, label) {
    for (let attempt = 0; attempt < 60; attempt++) {
        const value = condition();
        if (value) return value;
        await wait(25);
    }
    errors.push(`timeout: ${label}`);
    return undefined;
}

function load(file) {
    return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = `/repo/${file}`;
        script.onload = resolve;
        script.onerror = () => reject(new Error(file));
        document.head.appendChild(script);
    });
}

function press(editor, key, keyCode, modifiers = {}) {
    const target = editor.textInput.getElement();
    const event = new KeyboardEvent('keydown', { key, keyCode, bubbles: true, cancelable: true, ...modifiers });
    target.dispatchEvent(event);
    return event;
}

function createEditor(mode, value, field) {
    const form = document.createElement('div');
    form.className = 'o_form_renderer';
    form.innerHTML = `
        <div class="o_field_widget" name="model_id"><input value="Contact"></div>
        <div class="o_field_widget" name="${field}">
            <div class="joorney-status-line joorney-editor-mode"></div><div class="w-100"></div>
        </div>`;
    document.body.appendChild(form);
    const element = form.querySelector('.w-100');
    // Same as Odoo's CodeEditor
    const editor = window.ace.edit(element);
    editor.setOptions({ maxLines: 200, showPrintMargin: false, useWorker: false });
    editor.session.setValue(value);
    editor.session.setMode(`ace/mode/${mode}`);
    return editor;
}

function getSnapshot(editor) {
    const { commands } = editor.commands;
    const { session } = editor;
    return JSON.stringify({
        commands: Object.keys(commands)
            .sort()
            .map((name) => [name, String(commands[name].exec), commands[name].bindKey]),
        keys: Object.entries(editor.commands.commandKeyBinding)
            .map(([key, command]) => [key, [command].flat().map((item) => item.name ?? item)])
            .sort(([a], [b]) => (a < b ? -1 : 1)),
        maxLines: editor.getOption('maxLines'),
        theme: editor.getTheme(),
        fontSize: editor.getFontSize(),
        wrap: session.getOption('wrap'),
        tabSize: session.getTabSize(),
        softTabs: session.getUseSoftTabs(),
        annotations: session.getAnnotations(),
        completers: editor.completers,
        live: Boolean(editor.getOption('enableLiveAutocompletion')),
        value: session.getValue(),
        classes: editor.container.className.replace(/\bace_(focus|dark|tm|monokai|dracula)\b|ace-\S+/g, '').trim(),
    });
}

const toggle = (editor, enabled, hasFocus = true, changes = {}) =>
    dispatch(editor.container, EVENT.TOGGLE, {
        enabled,
        hasFocus,
        version,
        tools: tools.map(({ id }) => id),
        display: { theme: 'monokai', fontSize: 18, wrap: true },
        labels: { toggleFullScreen: 'Toggle full screen', leaveFullScreen: 'Leave full screen' },
        ...changes,
    });

async function insert(editor, text, caption) {
    for (const char of text) {
        editor.execCommand('insertstring', char);
        // Ace filters the open popup after the key
        await wait(10);
    }
    const completion = await until(
        () =>
            editor.completer?.activated &&
            editor.completer.completions?.filtered.find((item) => item.caption === caption),
        `'${caption}' in the popup`
    );
    if (completion) editor.completer.insertMatch(completion);
}

const CODE = "if record:\n  if user:\n    log('a')\n  log('b')\n";

async function checkPython() {
    const editor = createEditor('python', CODE, 'code');
    const states = [];
    editor.container.addEventListener(EVENT.STATE, (event) => states.push(JSON.parse(event.detail)));
    editor.container.addEventListener(EVENT.DATA_REQUEST, (event) => {
        const { id } = JSON.parse(event.detail);
        dispatch(editor.container, EVENT.DATA_RESPONSE, {
            id,
            fields: { country_id: { string: 'Country', type: 'many2one' } },
        });
    });
    // Before the mode: without the file, Ace's loader never answers again
    editor.execCommand('find');
    await wait(100);
    editor.searchBox?.hide();

    const before = getSnapshot(editor);
    toggle(editor, true);
    check(!editor.session.getUndoManager().canUndo(), 'the code changed');
    check(editor.getFontSize() === 18, 'font size');
    check(editor.session.getUseWrapMode(), 'wrap');

    if (has(TOOL.STATUS_BAR)) {
        editor.gotoLine(2, 3);
        await until(() => states.some(({ position }) => position?.line === 2 && position.column === 4), 'position');
    }
    if (has(TOOL.SEARCH)) {
        press(editor, 'f', 70, { ctrlKey: true });
        await until(() => editor.searchBox?.active, 'search opened by Ctrl+F');
        editor.searchBox?.hide();
        press(editor, 'h', 72, { ctrlKey: true });
        await until(
            () => editor.searchBox?.active && editor.searchBox.replaceOption.checked,
            'replace opened by Ctrl+H'
        );
        editor.searchBox?.hide();
    }
    if (has(TOOL.PALETTE)) {
        check(!editor.commands.commands.showSettingsMenu, 'settings menu still there');
        press(editor, 'F1', 112);
        const palette = await until(() => document.querySelector('.ace_prompt_container'), 'palette opened by F1');
        if (has(TOOL.FULL_SCREEN)) {
            editor.cmdLine.setValue('Toggle full', 1);
            await until(() => palette?.textContent.includes('Toggle full screen'), 'full screen in the palette');
        }
        press(editor.cmdLine, 'Escape', 27);
        await until(() => !document.querySelector('.ace_prompt_container'), 'palette closed by Esc');
        press(editor, 'l', 76, { ctrlKey: true });
        await until(() => document.querySelector('.ace_prompt_container'), 'go to line opened by Ctrl+L');
        press(editor.cmdLine, 'Escape', 27);
        await until(() => !document.querySelector('.ace_prompt_container'), 'go to line closed by Esc');
    }
    if (has(TOOL.FULL_SCREEN)) await checkFullScreen(editor, states);

    editor.focus();
    editor.navigateFileEnd();
    if (has(TOOL.SUGGESTIONS)) {
        await insert(editor, 'record.', 'country_id');
        check(editor.getValue().endsWith('record.country_id'), 'suggestion inserted');
        editor.insert('\n');
    }
    if (has(TOOL.SNIPPETS)) {
        editor.navigateLineStart();
        await insert(editor, 'notif', 'notif');
        const code = editor.getValue();
        check(code.includes("'message': 'Done',") && !code.includes('$'), `snippet inserted: ${code}`);
        check(editor.getSelectedText() === 'Done', 'first blank selected');
        press(editor, 'Tab', 9);
        check(editor.getSelectedText() === 'success', 'Tab goes to the next blank');
        check(!editor.completer?.activated, 'popup left open');
    }

    editor.session.setValue(CODE);
    toggle(editor, false);
    check(getSnapshot(editor) === before, `not back to standard:\n${before}\n${getSnapshot(editor)}`);
}

// From the Tools menu: only what changed restarts
async function checkChanges() {
    const editor = createEditor('python', CODE, 'code');
    const { commands } = editor.commands;
    const before = getSnapshot(editor);
    const ids = tools.map(({ id }) => id);
    const without = (...removed) => ids.filter((id) => !removed.includes(id));
    const isFullScreen = () => editor.container.classList.contains('joorney-full-screen');

    toggle(editor, true);
    editor.gotoLine(2, 3);
    editor.insert('x');
    await wait(50);
    dispatch(editor.container, EVENT.TOGGLE_FULL_SCREEN);
    editor.execCommand('find');
    await until(() => editor.searchBox?.active, 'search opened before the changes');
    const { completers } = editor;
    const { find } = commands;

    toggle(editor, true, false, {
        tools: without(TOOL.PALETTE),
        display: { theme: 'odoo', fontSize: 14, wrap: false },
    });
    check(editor.getFontSize() === 14, `font size changed: ${editor.getFontSize()}`);
    check(editor.getTheme() !== 'ace/theme/monokai', 'theme changed');
    check(!editor.session.getUseWrapMode(), 'wrap changed');
    check(isFullScreen(), 'full screen left by another tool');
    check(editor.searchBox.active, 'search closed by another tool');
    check(commands.find === find && editor.completers === completers, 'a tool restarted without a change');
    const { row, column } = editor.getCursorPosition();
    check(row === 1 && column === 4, `cursor moved: ${row} ${column}`);
    check(editor.session.getUndoManager().canUndo(), 'undo history lost');

    toggle(editor, true, false, { tools: without(TOOL.FULL_SCREEN) });
    check(!isFullScreen(), 'full screen still there without its tool');
    check(!commands.toggleFullScreen, 'full screen command still there');
    check(editor.getFontSize() === 18, 'font size back');

    toggle(editor, true, false, { tools: without(TOOL.SUGGESTIONS) });
    check(editor.completers !== completers && editor.completers?.length, 'snippets alone');
    toggle(editor, true, false, { tools: [] });
    check(!commands.toggleFullScreen, 'command left with every tool off');
    toggle(editor, true, false);
    check(commands.toggleFullScreen, 'tools not back');

    editor.searchBox?.hide();
    editor.session.setValue(CODE);
    toggle(editor, false);
    check(getSnapshot(editor) === before, `changes, not back to standard:\n${before}\n${getSnapshot(editor)}`);
}

async function checkFullScreen(editor, states) {
    const height = editor.container.offsetHeight;
    let escaped = 0;
    const onKeydown = ({ key }) => {
        if (key === 'Escape') escaped++;
    };
    window.addEventListener('keydown', onKeydown);
    dispatch(editor.container, EVENT.TOGGLE_FULL_SCREEN);
    await wait(50);
    const { top, width, bottom } = editor.container.getBoundingClientRect();
    check(top === 20 && bottom === innerHeight && width === innerWidth, `full screen: ${top} ${bottom} ${width}`);
    check(states.at(-1)?.isFullScreen || states.some(({ isFullScreen }) => isFullScreen), 'full screen state');

    if (has(TOOL.SEARCH)) {
        editor.execCommand('find');
        const { searchInput } = editor.searchBox;
        searchInput.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true, cancelable: true })
        );
        await until(() => !editor.searchBox.active, 'search closed by Esc');
        check(editor.container.classList.contains('joorney-full-screen'), 'Esc of the search left the full screen');
        editor.focus();
    }
    press(editor, 'Escape', 27);
    await wait(50);
    check(!editor.container.classList.contains('joorney-full-screen'), 'Esc leaves the full screen');
    check(editor.container.offsetHeight === height, `height ${editor.container.offsetHeight}, not ${height}`);
    check(escaped === 0, 'Esc reached Odoo');
    press(editor, 'Escape', 27);
    check(escaped === 1, 'Esc kept from Odoo out of full screen');
    window.removeEventListener('keydown', onKeydown);
}

async function checkXML() {
    const editor = createEditor('xml', '<data>\n    \n</data>', 'arch_db');
    const before = getSnapshot(editor);
    // Started without a click: the user may be typing in another field
    const input = document.querySelector('.o_form_renderer input');
    input.focus();
    let hasState = false;
    editor.container.addEventListener(
        EVENT.STATE,
        () => {
            hasState = true;
        },
        { once: true }
    );
    toggle(editor, true, false);
    check(document.activeElement === input, 'the editor took the focus');
    check(hasState, 'no state after the start');
    editor.focus();

    if (has(TOOL.SNIPPETS)) {
        editor.gotoLine(2, 4);
        await insert(editor, '<xpath-a', 'xpath-after');
        const [, line] = editor.getValue().split('\n');
        check(line === '    <xpath expr="//field[@name=\'name\']" position="after">', `xpath snippet: ${line}`);
    }
    // The website editor changes the session
    const { session } = editor;
    const other = new window.ace.EditSession('<a/>');
    other.setUseWorker(false);
    other.setMode('ace/mode/xml');
    editor.setSession(other);
    check(other.getUseWrapMode(), 'wrap of another session');
    editor.setSession(session);

    editor.session.setValue('<data>\n    \n</data>');
    toggle(editor, false);
    check(getSnapshot(editor) === before, `XML not back to standard:\n${before}\n${getSnapshot(editor)}`);
}

//#region Names: links, help on hover
const NAMES_CODE = "record.country_id\nrecord.action_go()\nfoo\nenv['res.partner']\nenv['foo.bar']\n";
const COUNTRY = { string: 'Country', type: 'many2one', relation: 'res.country', help: 'Where <b>it</b> is' };

const DETAILS = {
    required: true,
    readonly: false,
    store: false,
    searchable: true,
    company_dependent: false,
    translate: true,
    depends: ['zip', 'city'],
    relation_field: 'partner_ids',
    domain: [],
    selection: Array.from({ length: 12 }, (_, index) => [`v${index}`, `<i>${index}</i>`]),
};
const getCountryHelp = (flags) =>
    [
        'Country',
        'res.partner.country_id many2one res.country',
        'Where <b>it</b> is',
        ...flags,
        'dependszip, city',
        'inversepartner_ids',
        `values${DETAILS.selection
            .slice(0, 10)
            .map(([value, label]) => `'${value}' ${label}`)
            .join('\n')}\n... +2`,
    ].join('');
const ALL_FLAGS = [
    'requiredTrue',
    'readonlyFalse',
    'storeFalse',
    'searchableTrue',
    'company_dependentFalse',
    'translateTrue',
];
const UNUSUAL_FLAGS = ['requiredTrue', 'storeFalse', 'translateTrue'];
const ANSWERS = {
    [DATA.METHODS]: { methods: { action_go: '(self, force=False)' } },
    [DATA.FIELD_DETAILS]: { details: DETAILS },
    [DATA.FIELDS]: { model: 'res.partner', fields: { country_id: COUNTRY } },
};

function answerNames(editor) {
    editor.container.addEventListener(EVENT.DATA_REQUEST, (event) => {
        const { id, kind, definition } = JSON.parse(event.detail);
        const answer = kind === DATA.DEFINITION ? { exists: definition.name === 'res.partner' } : ANSWERS[kind];
        dispatch(editor.container, EVENT.DATA_RESPONSE, { id, ...answer });
    });
}

function sendMouse(editor, names, [row, column], modifiers = {}) {
    const { renderer } = editor;
    const { pageX, pageY } = renderer.textToScreenCoordinates(row, column);
    const place = { clientX: pageX - scrollX + 1, clientY: pageY - scrollY + renderer.lineHeight / 2 };
    for (const name of names) {
        renderer
            .getMouseEventTarget()
            .dispatchEvent(
                new MouseEvent(name, { bubbles: true, cancelable: true, detail: 1, ...place, ...modifiers })
            );
    }
}
const move = (editor, place, modifiers) => sendMouse(editor, ['mousemove'], place, modifiers);
async function click(editor, place, modifiers) {
    // Ace takes two close clicks for a double one
    await wait(500);
    sendMouse(editor, ['mousedown', 'mouseup', 'click'], place, modifiers);
    await wait(50);
}
const getCursorCount = (editor) => editor.selection.rangeCount || 1;

async function checkLinks() {
    const ctrlKey = true;
    const editor = createEditor('python', NAMES_CODE, 'code');
    answerNames(editor);
    const opened = [];
    editor.container.addEventListener(EVENT.OPEN, (event) => opened.push(JSON.parse(event.detail)));
    const before = getSnapshot(editor);
    toggle(editor, true);
    await wait(100);
    const isMarked = () => editor.container.classList.contains('joorney-link-hover');

    move(editor, [0, 10]);
    await wait(50);
    check(!isMarked(), 'link without Ctrl');
    move(editor, [0, 10], { ctrlKey });
    await until(() => isMarked() && editor.container.querySelector('.joorney-link'), 'link under the mouse');
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Control' }));
    check(!isMarked(), 'link left once Ctrl is released');
    move(editor, [0, 11], { ctrlKey });
    await until(isMarked, 'link again');
    move(editor, [1, 10], { ctrlKey });
    await wait(50);
    check(!isMarked(), 'link on a method');
    move(editor, [3, 8], { ctrlKey });
    await until(isMarked, 'link on a model');
    move(editor, [4, 8], { ctrlKey });
    await wait(50);
    check(!isMarked(), 'link on a model that Odoo does not have');

    await click(editor, [0, 10], { ctrlKey });
    const expected = JSON.stringify([{ kind: 'field', name: 'country_id', model: 'res.partner' }]);
    check(JSON.stringify(opened) === expected, `opened: ${JSON.stringify(opened)}`);
    check(getCursorCount(editor) === 1, 'Ctrl+click added a cursor');
    await click(editor, [1, 10], { ctrlKey });
    await click(editor, [2, 1], { ctrlKey });
    await click(editor, [0, 10]);
    check(opened.length === 1, `opened without a link: ${JSON.stringify(opened)}`);
    await click(editor, [0, 3], { ctrlKey, altKey: true });
    check(getCursorCount(editor) === 2, 'Ctrl+Alt+click adds a cursor');
    check(opened.length === 1, 'Ctrl+Alt+click opened a link');
    editor.exitMultiSelectMode();

    move(editor, [0, 10], { ctrlKey });
    await until(isMarked, 'link before the end');
    toggle(editor, false);
    check(getSnapshot(editor) === before, `links, not back to standard:\n${before}\n${getSnapshot(editor)}`);
    await click(editor, [1, 1]);
    await click(editor, [0, 10], { ctrlKey });
    check(opened.length === 1 && getCursorCount(editor) === 2, 'Ctrl+click of a standard editor');
}

async function checkHover() {
    const editor = createEditor('python', NAMES_CODE, 'code');
    answerNames(editor);
    const count = document.querySelectorAll('.ace_tooltip').length;
    toggle(editor, true);
    await wait(100);
    const getText = () => {
        const content = document.querySelector('.joorney-hover');
        return content?.checkVisibility() ? content.textContent : undefined;
    };

    move(editor, [0, 10]);
    const text = await until(getText, 'help of a field');
    check(text === getCountryHelp(ALL_FLAGS), `help of a field: ${text}`);
    check(document.querySelector('.ace_tooltip.ace_dark .joorney-hover'), 'theme of the help');
    press(editor, 'a', 65);
    check(!getText(), 'help left by a key');
    move(editor, [1, 10]);
    const signature = await until(getText, 'help of a method');
    check(signature === 'action_go(self, force=False)', `help of a method: ${signature}`);
    move(editor, [2, 1]);
    await wait(500);
    check(!getText(), 'help of an unknown name');

    // As from the Tools menu, in an editor already in Joorney mode
    toggle(editor, true, true, { display: { theme: 'monokai', fontSize: 18, wrap: true, shortHelp: true } });
    move(editor, [0, 10]);
    const shortText = await until(getText, 'short help of a field');
    check(shortText === getCountryHelp(UNUSUAL_FLAGS), `short help of a field: ${shortText}`);
    press(editor, 'a', 65);

    // The answer comes after the end
    move(editor, [0, 2]);
    toggle(editor, false);
    await wait(500);
    check(!getText(), 'help in a standard editor');
    check(document.querySelectorAll('.ace_tooltip').length === count, 'tooltip left in the page');
}
//#endregion

// Odoo is too slow to answer the first time
async function checkSlowAnswer() {
    const editor = createEditor('python', NAMES_CODE, 'code');
    let requests = 0;
    const count = () => requests++;
    editor.container.addEventListener(EVENT.DATA_REQUEST, count);
    toggle(editor, true);
    await wait(100);
    const ctrlKey = true;
    const isMarked = () => editor.container.classList.contains('joorney-link-hover');
    move(editor, [3, 8], { ctrlKey });
    // The request gives up after 3 s, and the name is asked again 3 s later
    await wait(3200);
    check(requests === 1 && !isMarked(), `${requests} requests without an answer`);
    answerNames(editor);
    move(editor, [3, 9], { ctrlKey });
    await wait(50);
    check(requests === 1, 'asked again at once');
    await wait(3000);
    move(editor, [3, 8], { ctrlKey });
    await until(isMarked, 'link after a slow answer');
    toggle(editor, false);
}

// Odoo destroys the editor of a closed record, still in Joorney mode
async function checkDestroy() {
    const { addEventListener, removeEventListener } = window;
    const listeners = new Set();
    window.addEventListener = (...args) => {
        listeners.add(args[1]);
        addEventListener.apply(window, args);
    };
    window.removeEventListener = (...args) => {
        listeners.delete(args[1]);
        removeEventListener.apply(window, args);
    };
    const warnings = [];
    const { warn } = console;
    console.warn = (...args) => warnings.push(args.join(' '));
    const tooltips = document.querySelectorAll('body > .ace_tooltip').length;
    const editor = createEditor('python', CODE, 'code');
    // Those of Ace itself
    listeners.clear();
    toggle(editor, true);
    await wait(50);
    check(listeners.size > 0, 'listeners of the page not counted');
    editor.destroy();
    editor.container.remove();
    await wait(50);
    check(!listeners.size, `${listeners.size} listeners left by a closed editor`);
    const left = document.querySelectorAll('body > .ace_tooltip').length - tooltips;
    check(left === 0, `${left} tooltips left by a closed editor`);
    check(!warnings.length, `closed editor: ${warnings}`);
    console.warn = warn;
    Object.assign(window, { addEventListener, removeEventListener });
}

async function checkTheme() {
    const editor = createEditor('python', CODE, 'code');
    const before = getSnapshot(editor);
    const themeStyle = {
        cssClass: 'ace-one-dark',
        cssText: '.ace-one-dark { background-color: rgb(1, 2, 3) }',
        isDark: true,
    };
    toggle(editor, true, true, { display: { theme: 'one_dark', themeStyle, fontSize: 0, wrap: false } });
    check(editor.getTheme() === 'ace/theme/one_dark', `downloaded theme: ${editor.getTheme()}`);
    check(getComputedStyle(editor.container).backgroundColor === 'rgb(1, 2, 3)', 'style of the downloaded theme');
    check(editor.container.classList.contains('ace_dark'), 'downloaded theme not dark');
    editor.navigateFileEnd();
    editor.execCommand('insertstring', 'l');
    await until(
        () => document.querySelector('.ace_autocomplete.ace-one-dark')?.checkVisibility(),
        'popup in the downloaded theme'
    );
    editor.completer?.detach();
    editor.session.setValue(CODE);
    toggle(editor, false);
    check(getSnapshot(editor) === before, `theme, not back to standard:\n${before}\n${getSnapshot(editor)}`);
}

// Ace shares its extensions with the whole page: an editor never switched to Joorney mode must not get them
async function checkStandard() {
    const editor = createEditor('python', CODE, 'code');
    press(editor, 'F1', 112);
    press(editor, 'f', 70, { ctrlKey: true });
    await wait(100);
    check(!document.querySelector('.ace_prompt_container'), 'F1 works in a standard editor');
    check(Boolean(editor.searchBox?.active) === hasOdooSearch, `Ctrl+F in a standard editor, Odoo's: ${hasOdooSearch}`);
}

const hasOdooSearch = Boolean(window.ace.require('ace/ext/searchbox'));
const search = TOOLS.find(({ id }) => id === TOOL.SEARCH);
check(isToolNeeded(search, version) !== hasOdooSearch, `search shipped by Odoo ${version}: ${hasOdooSearch}`);
try {
    for (const file of new Set(tools.flatMap(({ files }) => files))) await load(file);
    await load('bundle/page/advanced_code_editor.js');
    await checkPython();
    await checkXML();
    await checkStandard();
    if (has(TOOL.LINKS)) await checkLinks();
    if (has(TOOL.HOVER)) await checkHover();
    if (requested === TOOL.LINKS) await checkSlowAnswer();
    if (requested === 'all') {
        await checkTheme();
        await checkDestroy();
        await checkChanges();
    }
} catch (error) {
    errors.push(error.stack);
}
const index = new URLSearchParams(location.search).get('index');
const response = await fetch(`/result?index=${index}`, { method: 'POST', body: JSON.stringify(errors) });
location.href = await response.text();
