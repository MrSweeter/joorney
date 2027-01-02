import { getChatterLayout, updateChatterLayout } from '../../api/local.js';
import ContentFeature from '../../generic/content.js';
import { Runtime, StorageSync } from '../../utils/browser.js';
import { MESSAGE_ACTION } from '../../utils/messaging.js';
import { BAR_CLASS, createBar, updateBar } from './bar.js';
import configuration from './configuration.js';
import { clampWidth, MODE, recordKey, usableMode } from './layout.js';
import { countActivities, MessageWatcher } from './news.js';

const CHATTER_CLASS = 'o-mail-Form-chatter';
// Chatter of a dialog or inside the sheet, form edited in Studio, task shared on the portal
const LEFT_ALONE = '.modal, .o_form_sheet, .o_in_studio, .o_project_sharing';
const MODE_ATTRIBUTE = 'data-joorney-chatter';
const SIZED_ATTRIBUTE = 'data-joorney-chatter-sized';
const WIDTH_VARIABLE = '--joorney-chatter-width';
// Escape closes these, or belongs to the text being written: the focus mode stays. The composer always has a
// NavigableList, empty until a suggestion opens
const ESCAPE_TARGETS = 'input, textarea, select, [contenteditable="true"]';
const ESCAPE_OVERLAYS = '.modal, .o_popover, .o-dropdown--menu, .dropdown-menu.show, .o-mail-NavigableList .o-open';

const root = document.documentElement;
const setWidth = (width) => root.style.setProperty(WIDTH_VARIABLE, `${width}px`);

/**
 * Odoo's nodes never move, Owl owns them: the layout is attributes and a variable on <html>, the style of
 * html_generator.css does the rest, and only on a chatter with the bar of Joorney.
 */
export default class ChatterLayoutContentFeature extends ContentFeature {
    constructor() {
        super(configuration);
        this.layout = null;
        this.enabled = null;
        this.focusedRecord = null;
        this.watcher = new MessageWatcher();
        this.onClick = this.onClick.bind(this);
        this.onPointerDown = this.onPointerDown.bind(this);
        this.onDoubleClick = this.onDoubleClick.bind(this);
        this.onKeyDown = this.onKeyDown.bind(this);
        this.onNavigation = this.onNavigation.bind(this);
    }

    async loadFeature(_url) {
        const [settings, layout] = await Promise.all([StorageSync.get(this.defaultSettings), getChatterLayout()]);
        if (this._unloaded) return;
        this.enabled = {
            resize: settings.chatterLayoutResizeEnabled,
            hide: settings.chatterLayoutHideEnabled,
            focus: settings.chatterLayoutFocusEnabled,
        };
        if (!Object.values(this.enabled).includes(true)) return;
        this.layout = { ...layout, mode: usableMode(layout.mode, this.enabled) };

        document.addEventListener('keydown', this.onKeyDown);
        Runtime.onMessage.addListener(this.onNavigation);
        this.applyLayout();
        this.syncChatters();
    }

    unload() {
        super.unload();
        document.removeEventListener('keydown', this.onKeyDown);
        // The listeners of an orphaned script are already gone
        Runtime?.onMessage?.removeListener(this.onNavigation);
        for (const bar of document.querySelectorAll(`.${BAR_CLASS}`)) bar.remove();
        root.removeAttribute(MODE_ATTRIBUTE);
        root.removeAttribute(SIZED_ATTRIBUTE);
        root.style.removeProperty(WIDTH_VARIABLE);
        this.layout = null;
    }

    // Popup options are read from storage on each load
    async onPopupMessage(_msg) {}

    //#region Chatters of the page
    async onDocumentDOMChange(_mutations) {
        if (!this.layout) return;
        this.leaveFocusOnRecordChange();
        this.syncChatters();
    }

    onNavigation(msg) {
        if (msg.action === MESSAGE_ACTION.TO_CONTENT.TAB_NAVIGATION) this.leaveFocusOnRecordChange();
    }

    // Odoo can render the form again without the bar
    syncChatters() {
        for (const chatter of document.getElementsByClassName(CHATTER_CLASS)) {
            let bar = chatter.querySelector(`:scope > .${BAR_CLASS}`);
            if (!bar) {
                if (chatter.closest(LEFT_ALONE)) continue;
                bar = this.addBar(chatter);
            }
            updateBar(bar, {
                mode: this.mode,
                activities: countActivities(chatter),
                hasNewMessage: this.watcher.update(chatter, this.mode === MODE.HIDDEN),
            });
        }
    }

    addBar(chatter) {
        const bar = createBar(this.enabled);
        bar.addEventListener('click', this.onClick);
        bar.addEventListener('pointerdown', this.onPointerDown);
        bar.addEventListener('dblclick', this.onDoubleClick);
        chatter.prepend(bar);
        return bar;
    }
    //#endregion

    //#region Layout
    get mode() {
        return this.focusedRecord === null ? this.layout.mode : MODE.FOCUS;
    }

    applyLayout() {
        root.setAttribute(MODE_ATTRIBUTE, this.mode);
        root.toggleAttribute(SIZED_ATTRIBUTE, this.enabled.resize && this.layout.width !== null);
        if (this.layout.width !== null) setWidth(this.layout.width);
    }

    changeLayout(values) {
        Object.assign(this.layout, values);
        updateChatterLayout(values);
        this.refresh();
    }

    refresh() {
        this.applyLayout();
        this.syncChatters();
        // Odoo only computes the status bar and the columns of the lists again when the window changes
        window.dispatchEvent(new Event('resize'));
    }
    //#endregion

    //#region Focus
    setFocus(focused) {
        // Never stored, and only for this record: another form would open without its fields
        this.focusedRecord = focused ? recordKey(window.location) : null;
        this.refresh();
    }

    leaveFocusOnRecordChange() {
        if (!this.layout || this.focusedRecord === null) return;
        if (this.focusedRecord !== recordKey(window.location)) this.setFocus(false);
    }

    onKeyDown(event) {
        if (event.key !== 'Escape' || this.unloadIfOrphaned()) return;
        if (this.focusedRecord === null || event.defaultPrevented) return;
        if (event.target.closest?.(ESCAPE_TARGETS) || document.querySelector(ESCAPE_OVERLAYS)) return;
        this.setFocus(false);
    }
    //#endregion

    //#region Bar
    onClick(event) {
        const action = event.target.closest('[data-joorney-action]')?.dataset.joorneyAction;
        if (!action || this.unloadIfOrphaned()) return;
        if (action === 'focus') {
            this.setFocus(this.focusedRecord === null);
            return;
        }
        if (action === 'reset') {
            this.changeLayout({ width: null });
            return;
        }
        const mode = this.mode === MODE.HIDDEN ? MODE.DOCKED : MODE.HIDDEN;
        this.focusedRecord = null;
        this.changeLayout({ mode });
    }

    onDoubleClick(event) {
        if (!event.target.closest('.joorney-chatter-handle') || this.unloadIfOrphaned()) return;
        this.changeLayout({ width: null });
    }

    onPointerDown(event) {
        if (event.button !== 0 || this.unloadIfOrphaned()) return;
        if (event.target.closest('.joorney-chatter-handle')) this.dragWidth(event, event.currentTarget.parentElement);
    }

    // Saved once released, and only if it moved: a double click on the handle is two presses
    dragWidth(event, chatter) {
        event.preventDefault();
        const handle = event.target;
        const { left, right } = chatter.getBoundingClientRect();
        // Right-to-left languages have the chatter on the left of the form
        const isRightToLeft = getComputedStyle(chatter).direction === 'rtl';
        const fixedEdge = isRightToLeft ? left : right;
        const offset = (isRightToLeft ? right : left) - event.clientX;
        const available = chatter.parentElement.clientWidth;
        let width = null;
        const onMove = (move) => {
            if (width === null && move.clientX === event.clientX) return;
            const distance = fixedEdge - move.clientX - offset;
            width = clampWidth(isRightToLeft ? -distance : distance, available);
            setWidth(width);
            root.toggleAttribute(SIZED_ATTRIBUTE, true);
        };
        const onEnd = () => {
            handle.removeEventListener('pointermove', onMove);
            handle.removeEventListener('lostpointercapture', onEnd);
            if (width !== null && this.layout) this.changeLayout({ width });
        };
        handle.setPointerCapture(event.pointerId);
        handle.addEventListener('pointermove', onMove);
        handle.addEventListener('lostpointercapture', onEnd);
    }
    //#endregion
}
