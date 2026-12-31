import ContentFeature from '../../generic/content.js';
import { generateStatusLine } from '../../html_generator.js';
import { ToastManager } from '../../toast/index.js';
import { Console, Runtime } from '../../utils/browser.js';
import { t } from '../../utils/i18n.js';
import { sanitizeVersion } from '../../utils/version.js';
import configuration from './configuration.js';
import { isSupportedEditor } from './editors.js';
import { DATA, dispatch, EVENT } from './events.js';
import { getEditedModel, getGroups, getMethods, isInScope, resolvePaths } from './model.js';
import { TOOLS } from './tools.js';

const LINE_NAME = 'joorney_advanced_code_editor_line';
const PAGE_SCRIPT = 'page/advanced_code_editor.js';

// State of the editors in Joorney mode. Kept between two navigations: the feature is created again (e.g. once a new
// record is saved), the editor stays
const joorneyEditors = new WeakMap();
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

const getToggle = (line) => line.querySelector('.joorney-status-toggle');

/**
 * @param {{tools: string[]}} [state] none for the standard editor
 */
function showState(line, state) {
    const toggle = getToggle(line);
    line.classList.toggle('joorney-status-on', Boolean(state));
    toggle.setAttribute('aria-pressed', String(Boolean(state)));
    toggle.querySelector('img').src = Runtime.getURL(state ? 'images/icon_128.svg' : 'images/icon_128_grey.svg');
    toggle.querySelector('span').textContent = state
        ? t('advancedCodeEditor_lineOnSuggestions')
        : t('advancedCodeEditor_lineOff');
}

export default class AdvancedCodeEditorContentFeature extends ContentFeature {
    constructor() {
        super(configuration);
        this.onDataRequest = this.onDataRequest.bind(this);
        this.onEditorState = this.onEditorState.bind(this);
        // Live collection: cheap to read at each DOM change
        this._editorElements = document.getElementsByClassName('ace_editor');
        this._lines = new Map();
        this._modeObserver = null;
    }

    // "19.3" for "saas~19.3": the versions are compared as numbers
    get version() {
        return sanitizeVersion(this.versionInfo.version);
    }

    async loadFeature(_url) {
        document.addEventListener(EVENT.DATA_REQUEST, this.onDataRequest);
        document.addEventListener(EVENT.STATE, this.onEditorState);
        this._modeObserver = new MutationObserver(() => {
            if (!this.unloadIfOrphaned()) this.updateLines();
        });
        this._modeObserver.observe(document.documentElement, {
            attributeFilter: ['data-mode'],
            subtree: true,
        });
        this.updateLines();
    }

    unload() {
        super.unload();
        this._modeObserver?.disconnect();
        document.removeEventListener(EVENT.DATA_REQUEST, this.onDataRequest);
        document.removeEventListener(EVENT.STATE, this.onEditorState);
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
        return line;
    }

    async toggleJoorneyMode(element, line) {
        if (this.unloadIfOrphaned()) return;
        if (joorneyEditors.has(element)) {
            joorneyEditors.delete(element);
            showState(line);
            dispatch(element, EVENT.TOGGLE, { enabled: false });
            return;
        }
        try {
            await this.startJoorneyMode(element, line);
        } catch (error) {
            ToastManager.error(this.configuration.id, t('common_error_title'), error.message);
        }
    }

    async startJoorneyMode(element, line) {
        const button = getToggle(line);
        button.disabled = true;
        try {
            await loadPageScripts(TOOLS);
            if (!element.isConnected) return;
            const state = { tools: TOOLS.map(({ id }) => id) };
            joorneyEditors.set(element, state);
            showState(line, state);
            dispatch(element, EVENT.TOGGLE, { enabled: true, version: this.version, tools: state.tools });
        } finally {
            button.disabled = false;
        }
    }

    onEditorState(event) {
        if (this.unloadIfOrphaned()) return;
        const element = event.target;
        const state = joorneyEditors.get(element);
        if (!state) return;
        const line = this._lines.get(element);
        if (line) showState(line, state);
    }

    async onDataRequest(event) {
        if (this.unloadIfOrphaned()) return;
        const element = event.target;
        const { id, ...request } = JSON.parse(event.detail);
        dispatch(element, EVENT.DATA_RESPONSE, { id, ...(await this.getData(element, request)) });
    }

    // Suggestions are a bonus while typing: no toast when Odoo refuses to answer
    async getData(element, { kind, model, path, others = [], scope, viewType }) {
        try {
            if (kind === DATA.GROUPS) return { names: await getGroups() };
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
