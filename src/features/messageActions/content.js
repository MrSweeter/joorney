import { getSessionData, SessionKey } from '../../api/session.js';
import ContentFeature from '../../generic/content.js';
import { ensureJoorneyStyle, escapeHTML, injectedTitle, odooIconHTML, stringToHTML } from '../../html_generator.js';
import { StorageSync } from '../../utils/browser.js';
import { t } from '../../utils/i18n.js';
import { sanitizeVersion } from '../../utils/version.js';
import { actionsToShow, findActions, READER } from './actions.js';
import configuration from './configuration.js';
import { clickAction, findMoreButton } from './menu.js';
import { BAR, GROUP_CLASS, readMessage } from './message.js';
import { MessageReader } from './reader.js';

const MESSAGES = '.o-mail-Form-chatter .o-mail-Message';
// Form edited in Studio, task shared on the portal
const LEFT_ALONE = '.o_in_studio, .o_project_sharing';

// Same test as Odoo (web/core/browser/feature_detection.js): it has another menu there
function isMobileOS() {
    const isIPad = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
    return isIPad || /Android|iPad|iPhone|iPod|webOS|BlackBerry|Windows Phone/i.test(navigator.userAgent);
}

export default class MessageActionsContentFeature extends ContentFeature {
    constructor() {
        super(configuration);
        this.chosen = [];
        this.reader = new MessageReader();
        this.onClick = this.onClick.bind(this);
    }

    async loadFeature(_url) {
        if (isMobileOS()) return;
        const { messageActionsVisible } = await StorageSync.get(this.defaultSettings);
        if (this._unloaded) return;
        this.chosen = findActions(messageActionsVisible);
        this.version = Number.parseFloat(sanitizeVersion(this.versionInfo.version));
        this.isAdmin = Boolean(getSessionData(SessionKey.IS_ADMIN));
        if (!this.chosen.length) return;
        ensureJoorneyStyle();
        this.syncMessages();
    }

    unload() {
        super.unload();
        this.chosen = [];
        this.reader.close();
        for (const group of document.querySelectorAll(`.${GROUP_CLASS}`)) group.remove();
    }

    async onDocumentDOMChange(_mutations) {
        if (!this.chosen.length) return;
        this.reader.closeIfOrphaned();
        this.syncMessages();
    }

    //#region Buttons
    syncMessages() {
        for (const element of document.querySelectorAll(MESSAGES)) {
            const bar = element.querySelector(BAR);
            if (bar && !element.closest(LEFT_ALONE)) this.syncBar(bar, readMessage(element, this.isAdmin));
        }
    }

    // Writes only what is different: a change of the page calls it again
    syncBar(bar, message) {
        const current = bar.querySelector(`.${GROUP_CLASS}`);
        const actions = actionsToShow(this.chosen, message, this.version);
        const key = actions.map(({ id }) => id).join();
        const moreButton = findMoreButton(bar);
        // [ODOO] < 17.2 the button is in the box of its menu
        const next = moreButton?.closest('.o-dropdown') ?? moreButton;
        if (current?.dataset.joorneyKey === key && current.nextElementSibling === next) return;

        current?.remove();
        if (!actions.length) return;
        const group = stringToHTML(
            `<span class="${GROUP_CLASS}" role="group" data-joorney-key="${escapeHTML(key)}">${actions.map((action) => this.buttonHTML(action)).join('')}</span>`
        );
        group.addEventListener('click', this.onClick);
        if (next) next.before(group);
        else (bar.querySelector('.btn-group') ?? bar.firstElementChild ?? bar).append(group);
    }

    buttonHTML({ id, labelKey, fa, oi }) {
        const label = t(labelKey);
        // The others are standard actions of Odoo, only their place is new
        const title = id === READER ? injectedTitle(label) : label;
        return `<button type="button" data-joorney-action="${id}" title="${escapeHTML(title)}" aria-label="${escapeHTML(label)}">${odooIconHTML({ fa, oi })}</button>`;
    }
    //#endregion

    async onClick(event) {
        // Odoo selects the message that gets a click
        event.stopPropagation();
        if (this.unloadIfOrphaned()) return;
        const id = event.target.closest('[data-joorney-action]')?.dataset.joorneyAction;
        const [action] = findActions([id]);
        if (!action) return;
        if (action.id === READER) {
            this.reader.open(event.currentTarget.closest('.o-mail-Message'));
            return;
        }
        await clickAction(event.currentTarget.closest(BAR), action);
    }
}
