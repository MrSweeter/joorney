import ContentFeature from '../../generic/content.js';
import { generateStatusLine } from '../../html_generator.js';
import { ToastManager } from '../../toast/index.js';
import { Console, Runtime, StorageSync, sendRuntimeMessage } from '../../utils/browser.js';
import { t } from '../../utils/i18n.js';
import { MESSAGE_ACTION } from '../../utils/messaging.js';
import { createRecordFormURL } from '../../utils/url_manager.js';
import { sanitizeVersion } from '../../utils/version.js';
import configuration from './configuration.js';
import { isReadOnly, isSupportedEditor } from './editors.js';
import { DATA, dispatch, EVENT } from './events.js';
import {
    getDefinition,
    getEditedModel,
    getFieldDetails,
    getGroups,
    getMethods,
    isInScope,
    resolvePaths,
} from './model.js';
import { isDownloadedTheme } from './themes.js';
import { isToolNeeded, THEME, TOOL, TOOLS } from './tools.js';
import { createToolsMenu } from './tools_menu.js';

const LINE_NAME = 'joorney_advanced_code_editor_line';
const PAGE_SCRIPT = 'page/advanced_code_editor.js';

// State of the editors in Joorney mode. Kept between two navigations: the feature is created again (e.g. once a new
// record is saved), the editor stays
const joorneyEditors = new WeakMap();
// Started by themselves once: an editor switched back to standard stays so
const autoStartedEditors = new WeakSet();
const loadedFiles = new Map();

// Ace lives in the page, out of reach of a content script. Nothing is added to the page before the user asks for it
async function loadPageScripts(tools) {
    const files = new Set(tools.flatMap((tool) => tool.files));
    for (const file of [...files, PAGE_SCRIPT]) {
        if (!loadedFiles.has(file)) loadedFiles.set(file, loadPageScript(file));
        try {
            await loadedFiles.get(file);
        } catch (error) {
            // The next click tries again
            loadedFiles.delete(file);
            throw error;
        }
    }
    dispatch(document, EVENT.LOADED, { files: [...files] });
}

function loadPageScript(file) {
    return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = Runtime.getURL(file);
        script.onload = () => {
            script.remove();
            resolve();
        };
        script.onerror = () => {
            script.remove();
            reject(new Error(t('advancedCodeEditor_loadError', file)));
        };
        document.head.appendChild(script);
    });
}

function getModeLabel(state) {
    if (!state) return t('advancedCodeEditor_lineOff');
    const hasPopup = state.tools.includes(TOOL.SUGGESTIONS) || state.tools.includes(TOOL.SNIPPETS);
    return hasPopup ? t('advancedCodeEditor_lineOnSuggestions') : t('advancedCodeEditor_lineOn');
}

function getPositionLabel({ line, column, selected, cursors }) {
    return [
        t('advancedCodeEditor_position', String(line), String(column)),
        selected && t('advancedCodeEditor_selected', String(selected)),
        cursors > 1 && t('advancedCodeEditor_cursors', String(cursors)),
    ]
        .filter(Boolean)
        .join(' · ');
}

const getToggle = (line) => line.querySelector('.joorney-status-toggle');
const getMenuToggle = (line) => line.querySelector('.joorney-status-menu-toggle');
const getFullScreenToggle = (line) => line.querySelector('.joorney-status-action');

/**
 * @param {{tools: string[], position?: object, isFullScreen?: boolean}} [state] none for the standard editor
 */
function showState(line, state) {
    const toggle = getToggle(line);
    const fullScreen = getFullScreenToggle(line);
    line.classList.toggle('joorney-status-on', Boolean(state));
    line.classList.toggle('joorney-full-screen-line', Boolean(state?.isFullScreen));
    toggle.setAttribute('aria-pressed', String(Boolean(state)));
    toggle.querySelector('img').src = Runtime.getURL(state ? 'images/icon_128.svg' : 'images/icon_128_grey.svg');
    toggle.querySelector('span').textContent = getModeLabel(state);
    line.querySelector('.joorney-status-info').textContent = state?.position ? getPositionLabel(state.position) : '';
    getMenuToggle(line).hidden = !state;
    fullScreen.hidden = !state?.tools.includes(TOOL.FULL_SCREEN);
    fullScreen.textContent = state?.isFullScreen
        ? t('advancedCodeEditor_leaveFullScreen')
        : t('advancedCodeEditor_fullScreen');
}

// For the command palette: the page script can't read the texts of the extension
const getLabels = () => ({
    toggleFullScreen: t('advancedCodeEditor_commandToggleFullScreen'),
    leaveFullScreen: t('advancedCodeEditor_commandLeaveFullScreen'),
});

async function readSettings(version) {
    const settings = await StorageSync.get(configuration.defaultSettings);
    return {
        tools: TOOLS.filter((tool) => settings[tool.setting] && isToolNeeded(tool, version)),
        display: {
            theme: settings.advancedCodeEditorTheme,
            fontSize: settings.advancedCodeEditorFontSize,
            wrap: settings.advancedCodeEditorWrap,
            shortHelp: settings.advancedCodeEditorShortHelp,
        },
    };
}

export default class AdvancedCodeEditorContentFeature extends ContentFeature {
    constructor() {
        super(configuration);
        this.onDataRequest = this.onDataRequest.bind(this);
        this.onEditorState = this.onEditorState.bind(this);
        this.onOpen = this.onOpen.bind(this);
        // Live collection: cheap to read at each DOM change
        this._editorElements = document.getElementsByClassName('ace_editor');
        this._lines = new Map();
        this._modeObserver = null;
        this._isAutoStart = false;
    }

    // "19.3" for "saas~19.3": the versions are compared as numbers
    get version() {
        return sanitizeVersion(this.versionInfo.version);
    }

    async loadFeature(_url) {
        document.addEventListener(EVENT.DATA_REQUEST, this.onDataRequest);
        document.addEventListener(EVENT.STATE, this.onEditorState);
        document.addEventListener(EVENT.OPEN, this.onOpen);
        this._modeObserver = new MutationObserver(() => {
            if (!this.unloadIfOrphaned()) this.updateLines();
        });
        this._modeObserver.observe(document.documentElement, {
            attributeFilter: ['data-mode'],
            subtree: true,
        });
        this.updateLines();

        const { advancedCodeEditorAutoStart } = await StorageSync.get(configuration.defaultSettings);
        if (this._unloaded || !advancedCodeEditorAutoStart) return;
        this._isAutoStart = true;
        this.updateLines();
    }

    unload() {
        super.unload();
        this._modeObserver?.disconnect();
        document.removeEventListener(EVENT.DATA_REQUEST, this.onDataRequest);
        document.removeEventListener(EVENT.STATE, this.onEditorState);
        document.removeEventListener(EVENT.OPEN, this.onOpen);
        for (const line of this._lines.values()) line.remove();
        this._lines.clear();
    }

    async onDocumentDOMChange(_mutations) {
        this.updateLines();
    }

    // Ace cuts what goes over its own element, so the line is outside, before it: Odoo removes the editor alone
    updateLines() {
        for (const [element, line] of this._lines) {
            // The website editor goes from HTML to SCSS, a view gets its model: the same editor may change
            if (element.isConnected && isSupportedEditor(element)) continue;
            line.remove();
            this._lines.delete(element);
        }
        for (const element of this._editorElements) {
            // Ace also builds its own popups as editors
            if (element.classList.contains('ace_autocomplete') || !isSupportedEditor(element)) continue;
            if (!this._lines.has(element)) this._lines.set(element, this.createLine(element));
            const line = this._lines.get(element);
            if (line.nextElementSibling !== element) element.before(line);
            if (this._isAutoStart) this.autoStart(element, line);
        }
    }

    createLine(element) {
        const line = generateStatusLine({ name: LINE_NAME, title: t('advancedCodeEditor_lineTitle') });
        line.classList.add('joorney-editor-mode');
        showState(line, joorneyEditors.get(element));
        line.onmousedown = (event) => {
            // The editor keeps its focus and its cursor
            event.preventDefault();
            event.stopPropagation();
        };
        getToggle(line).onclick = () => this.toggleJoorneyMode(element, line);
        getFullScreenToggle(line).onclick = () => dispatch(element, EVENT.TOGGLE_FULL_SCREEN);
        const menuToggle = getMenuToggle(line);
        menuToggle.textContent = t('optionsAdvancedCodeEditor_toolsTitle');
        line.append(
            createToolsMenu(menuToggle, {
                tools: TOOLS.filter((tool) => isToolNeeded(tool, this.version)),
                onChange: (setting) => this.changeSetting(element, setting),
                // Not the element itself: the focus of Ace is on its input
                onEscape: () => element.querySelector('.ace_text-input')?.focus({ preventScroll: true }),
            })
        );
        return line;
    }

    async autoStart(element, line) {
        if (autoStartedEditors.has(element) || joorneyEditors.has(element) || isReadOnly(element)) return;
        autoStartedEditors.add(element);
        try {
            await this.startJoorneyMode(element, line, { hasFocus: false });
        } catch (error) {
            // Nobody asked for this editor: it stays standard, a click says what is wrong
            Console.warn(error);
        }
    }

    async toggleJoorneyMode(element, line) {
        if (this.unloadIfOrphaned()) return;
        if (joorneyEditors.has(element)) {
            // First: leaving the full screen answers with a state, for an editor that has none anymore
            joorneyEditors.delete(element);
            showState(line);
            dispatch(element, EVENT.TOGGLE, { enabled: false, hasFocus: true });
            return;
        }
        try {
            await this.startJoorneyMode(element, line, { hasFocus: true });
        } catch (error) {
            ToastManager.error(this.configuration.id, t('common_error_title'), error.message);
        }
    }

    /**
     * @param {{hasFocus: boolean}} options whether the editor takes the focus
     */
    async startJoorneyMode(element, line, { hasFocus }) {
        const button = getToggle(line);
        button.disabled = true;
        try {
            const { tools, display } = await readSettings(this.version);
            await loadPageScripts(tools);
            if (!element.isConnected) return;
            const state = { tools: tools.map(({ id }) => id) };
            joorneyEditors.set(element, state);
            showState(line, state);
            // Without focus, nobody asked for this editor
            this.applySettings(element, state, display, { hasFocus, isSilent: !hasFocus });
        } finally {
            button.disabled = false;
        }
    }

    /**
     * From the Tools menu: saved for every editor, applied to this one. The others follow when they switch to Joorney mode.
     */
    async changeSetting(element, setting) {
        if (this.unloadIfOrphaned()) return;
        try {
            await StorageSync.set(setting);
            await this.updateJoorneyMode(element);
        } catch (error) {
            ToastManager.error(this.configuration.id, t('common_error_title'), error.message);
        }
    }

    /**
     * The tools don't wait for a theme to download: the editor keeps the theme it has until then, and takes the one of
     * Odoo if the download fails.
     */
    async applySettings(element, state, display, { hasFocus = false, isSilent = false } = {}) {
        const { version } = this;
        const { change } = state;
        const { theme } = display;
        const send = (settings) =>
            dispatch(element, EVENT.TOGGLE, {
                enabled: true,
                hasFocus: false,
                version,
                labels: getLabels(),
                tools: state.tools,
                ...settings,
            });

        const isMissing = isDownloadedTheme(theme) && theme !== state.theme;
        if (!isMissing) state.theme = theme;
        send({ hasFocus, display: { ...display, theme: state.theme ?? THEME.ODOO } });
        if (!isMissing) return;

        const themeStyle = await sendRuntimeMessage(MESSAGE_ACTION.TO_BACKGROUND.GET_EDITOR_THEME, { theme });
        // Back to the standard editor, closed or changed again meanwhile
        if (!element.isConnected || joorneyEditors.get(element) !== state || state.change !== change) return;
        state.theme = themeStyle ? theme : THEME.ODOO;
        send({ display: { ...display, theme: state.theme, themeStyle } });
        if (themeStyle || isSilent) return;
        ToastManager.warn(
            this.configuration.id,
            t('advancedCodeEditor_themeErrorTitle'),
            t('advancedCodeEditor_themeError')
        );
    }

    async updateJoorneyMode(element) {
        const state = joorneyEditors.get(element);
        if (!state) return;
        const change = Symbol('change');
        state.change = change;
        const { tools, display } = await readSettings(this.version);
        await loadPageScripts(tools);
        // Back to the standard editor, or changed again, while the files were loading
        if (joorneyEditors.get(element) !== state || state.change !== change) return;
        state.tools = tools.map(({ id }) => id);
        if (!state.tools.includes(TOOL.STATUS_BAR)) state.position = undefined;
        this.applySettings(element, state, display);
    }

    onEditorState(event) {
        if (this.unloadIfOrphaned()) return;
        const element = event.target;
        const state = joorneyEditors.get(element);
        if (!state) return;
        Object.assign(state, JSON.parse(event.detail));
        const line = this._lines.get(element);
        if (line) showState(line, state);
    }

    async onOpen(event) {
        if (this.unloadIfOrphaned()) return;
        const name = JSON.parse(event.detail);
        await this.tryCatch(async () => {
            const record = await getDefinition(name);
            if (!record) {
                ToastManager.warn(this.configuration.id, name.name, t('advancedCodeEditor_linkNotFound'));
                return;
            }
            // Another tab: the code may not be saved
            const url = createRecordFormURL(new URL('/odoo', window.location.origin), record.model, record.id);
            if (window.open(url)) return;
            // Too long after the click for the browser. The answer is now in the cache: the next one is fast enough
            ToastManager.warn(this.configuration.id, name.name, t('advancedCodeEditor_linkBlocked'));
        });
    }

    async onDataRequest(event) {
        if (this.unloadIfOrphaned()) return;
        const element = event.target;
        const { id, ...request } = JSON.parse(event.detail);
        dispatch(element, EVENT.DATA_RESPONSE, { id, ...(await this.getData(element, request)) });
    }

    // Suggestions are a bonus while typing: no toast when Odoo refuses to answer
    async getData(element, { kind, model, path, others = [], scope, viewType, name, definition }) {
        try {
            if (kind === DATA.GROUPS) return { names: await getGroups() };
            if (kind === DATA.FIELD_DETAILS) return { details: await getFieldDetails(model, name) };
            if (kind === DATA.DEFINITION) return { exists: Boolean(await getDefinition(definition)) };
            const paths = [{ model, path }, ...others];
            if (paths.some((value) => !value.model)) {
                const editedModel = await getEditedModel(element, window.location.href);
                if (!editedModel) return {};
                for (const value of paths) value.model ??= editedModel;
            }
            if (scope && !(await isInScope(paths[0].model, scope, viewType, window.location.href))) return {};
            if (kind === DATA.METHODS) return { methods: await getMethods(paths, this.version) };
            return await resolvePaths(paths);
        } catch (error) {
            Console.warn(error);
            return {};
        }
    }
}
