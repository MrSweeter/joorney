import OptionCustomizationFeature from '../../generic/option_customization.js';
import { escapeHTML } from '../../html_generator.js';
import { StorageSync } from '../../utils/browser.js';
import { SUPPORTED_VERSION } from '../../utils/constant.js';
import { t } from '../../utils/i18n.js';
import { iconHTML } from '../../utils/icons.js';
import { ACTIONS, findActions, READER } from './actions.js';
import configuration from './configuration.js';

const VISIBLE = 'messageActionsVisible';
const BAR_ID = 'joorney_message_actions_bar';
const MENU_ID = 'joorney_message_actions_menu';
const FROM_ID = 'joorney_message_actions_from';

export default class MessageActionsOptionCustomizationFeature extends OptionCustomizationFeature {
    constructor() {
        super(configuration);
        this.visible = [];
        // One after the other: each reads what is stored first
        this.changes = Promise.resolve();
    }

    async load() {
        await super.load();
        this.bar = document.getElementById(BAR_ID);
        this.menu = document.getElementById(MENU_ID);
        this.visible = await this.getVisible();
        this.render();
        this.follow();
        this.menu.addEventListener('click', (event) => {
            const button = event.target.closest('[data-id]');
            if (button) this.toggle(button.dataset.id);
        });
    }

    unload() {
        super.unload();
        if (this.followState) StorageSync.onChanged?.removeListener(this.followState);
        this.followState = null;
    }

    // Another options tab, or an import
    follow() {
        const { bar } = this;
        this.followState = async (changes) => {
            if (!bar.isConnected) {
                this.unload();
                return;
            }
            if (!changes[VISIBLE]) return;
            const visible = await this.getVisible();
            if (visible.join() === this.visible.join()) return;
            this.visible = visible;
            this.render();
        };
        StorageSync.onChanged?.addListener(this.followState);
    }

    async getVisible() {
        const settings = await StorageSync.get({ [VISIBLE]: this.defaultSettings[VISIBLE] });
        return findActions(settings[VISIBLE]).map(({ id }) => id);
    }

    toggle(id) {
        this.changes = this.changes
            .then(async () => {
                const visible = await this.getVisible();
                const next = visible.includes(id) ? visible.filter((other) => other !== id) : [...visible, id];
                // Before the save: its own change must not draw the page (follow)
                this.visible = findActions(next).map((action) => action.id);
                await StorageSync.set({ [VISIBLE]: this.visible });
            })
            // Not saved: show what is stored
            .catch(async () => {
                this.visible = await this.getVisible();
            })
            .then(() => {
                this.render();
                this.menu.querySelector(`[data-id="${id}"]`).focus();
            });
    }

    //#region Render
    render() {
        this.bar.innerHTML = findActions(this.visible)
            .map(({ id, icon }) => iconHTML(icon, { classes: id === READER ? 'is-apart' : '' }))
            .join('');
        this.menu.innerHTML = ACTIONS.map((action) => this.rowHTML(action, this.visible.includes(action.id))).join('');
    }

    rowHTML({ id, icon, labelKey, whereKey, from = SUPPORTED_VERSION[0] }, isOn) {
        const label = escapeHTML(t(labelKey));
        const whereID = `joorney_message_actions_${id}_where`;
        const fromID = `joorney_message_actions_${id}_from`;
        return `
            <button type="button" class="joorney-ma-row${id === READER ? ' is-apart' : ''}" data-id="${id}" aria-pressed="${isOn}" aria-label="${label}" aria-describedby="${whereID} ${FROM_ID} ${fromID}">
                ${iconHTML(icon)}
                <b>${label}</b>
                <span id="${whereID}">${escapeHTML(t(whereKey))}</span>
                <span id="${fromID}">${escapeHTML(from)}</span>
            </button>
        `;
    }
    //#endregion
}
