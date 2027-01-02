import { baseSettings } from '../../configuration.js';
import { escapeHTML, stringToHTML } from '../html_generator.js';
import { isSupportedOdoo } from '../utils/authorize.js';
import { Console, StorageSync } from '../utils/browser.js';
import { t } from '../utils/i18n.js';
import {
    buildContainer,
    buildToastItem,
    generateToastID,
    getToastBadge,
    ToastContainerElementID,
    toastDelayMillis,
    toastDurationMillis,
    toastFadeInOutDurationMillis,
} from './html.js';

export async function loadToast(versionInfo) {
    const { isOdoo, version } = versionInfo;
    if (!isOdoo) return;
    if (!version) return;

    const odooSupported = await isSupportedOdoo(version);
    if (!odooSupported) return;
    await ToastManager.load();
}

const existingToast = {};
const maximumNotification = 3;

export const ToastManager = {
    async load() {
        const container = buildContainer();
        const existElement = document.getElementById(container.id);
        if (existElement) existElement.remove();

        document.documentElement.appendChild(container);
        this.toastMode = (await StorageSync.get(baseSettings))?.toastMode ?? 'ui';
        this.toastType = JSON.parse((await StorageSync.get(baseSettings))?.toastType);
    },

    isDisabled() {
        return this.toastMode === 'disabled';
    },

    isLogConsole() {
        return this.toastMode === 'log';
    },

    isLargeMode() {
        return this.toastMode === 'large-ui';
    },

    info(feature, title, message, force = false) {
        return this._notify(feature, title, message, 'info', force);
    },

    /**
     * @param {{ label: string, onClick: function }} [action] a button, the toast then stays until it is closed
     */
    warn(feature, title, message, force = false, action = undefined) {
        return this._notify(feature, title, message, 'warning', force, action);
    },

    error(feature, title, message, force = false) {
        return this._notify(feature, title, message, 'danger', force);
    },

    success(feature, title, message, force = false) {
        return this._notify(feature, title, message, 'success', force);
    },

    async _notify(feature, title, message, type, force, action = undefined) {
        if (!this.toastType) {
            // Not loaded (unsupported version, non-Odoo page...): fallback to console
            Console.warn(`[${feature}] ${title}: ${message}`);
            return false;
        }
        if (this.isDisabled()) return false;
        if (!this.toastType[type]) return false;

        const existing = Object.entries(existingToast).find((entry) => entry[1].msg === message);
        if (existing) {
            // Console antispam entry, no UI to update
            if (existing[0].startsWith('log-')) return true;
            if (existing[1].id) clearTimeout(existing[1].id);
            this._updateui(existing, feature);
            return true;
        }

        const isLogConsole = this.isLogConsole();
        if (isLogConsole) {
            this._log(feature, title, message, type);
            return true;
        }

        if (!force && Object.keys(existingToast).length >= maximumNotification) {
            this._log(feature, title, message, type, false);
            this._ui('notification', '', t('toast_limitReached', maximumNotification), 'warning');
            return true;
        }

        if (this.isLargeMode()) {
            this._ui(feature, title, message, type, true, action);
            return true;
        }

        this._log(feature, title, message, type, false);
        this._ui(feature, title, message, type, false, action);

        return true;
    },

    _ui(feature, title, message, type, large, action = undefined) {
        const container = document.getElementById(ToastContainerElementID);
        if (!container) return;
        const item = buildToastItem(feature, title, message, type, large, action);
        container.appendChild(item);
        const toastID = item.id;
        existingToast[toastID] = { msg: message, id: this._show(toastID, action) };
    },

    _log(feature, title, message, type, antispam = true) {
        const itemID = generateToastID('log');
        if (antispam) existingToast[itemID] = { msg: message };
        switch (type) {
            case 'info':
                Console.info(`(${feature})\n${title}\n${message}`);
                break;
            case 'danger':
                Console.error(`(${feature})\n${title}\n${message}`);
                break;
            case 'warning':
                Console.warn(`(${feature})\n${title}\n${message}`);
                break;
            case 'success':
                Console.success(`(${feature})\n${title}\n${message}`);
                break;
            default:
                Console.log(`[${type}] (${feature})\n${title}\n${message}`);
        }
        if (antispam) {
            setTimeout(
                () => {
                    delete existingToast[itemID];
                },
                toastDelayMillis + toastFadeInOutDurationMillis + toastDurationMillis
            );
        }
    },

    _show(toastID, action) {
        const toast = document.getElementById(toastID);
        if (!toast) return;

        toast.style.display = 'flex';
        toast.style.transform = 'translateX(200%)';
        toast.style.transition = `transform ${toastFadeInOutDurationMillis}ms ease-in-out, opacity ${toastFadeInOutDurationMillis}ms ease-in-out`;
        setTimeout(() => {
            toast.style.transform = 'translateX(0%)';
            toast.style.opacity = 1;
        }, toastDelayMillis);

        document.getElementById(`close-${toastID}`).onclick = () => this._hide(toastID);
        toast.onclick = () => this._hide(toastID);

        if (action) {
            // The click also reaches the toast, which closes
            toast.querySelector('.toast-action').onclick = () => action.onClick();
            return undefined;
        }

        return setTimeout(
            () => {
                this._hide(toastID);
            },
            toastDelayMillis + toastFadeInOutDurationMillis + toastDurationMillis
        );
    },

    _hide(toastID) {
        const toast = document.getElementById(toastID);
        if (!toast) return;
        const state = existingToast[toastID];
        if (state && typeof state === 'object' && state.id) {
            clearTimeout(state.id);
        }
        toast.style.transform = 'translateX(200%)';
        toast.style.opacity = 0;
        setTimeout(() => {
            toast.remove();
            delete existingToast[toastID];
        }, toastDelayMillis + toastFadeInOutDurationMillis);
    },

    _updateui(existing, feature) {
        const toast = document.getElementById(existing[0]);
        if (!toast) return true;

        const features = toast.getElementsByClassName('toast-feature')[0];
        const featureBadge = stringToHTML(`
                <span class="badge rounded-pill">${escapeHTML(getToastBadge(feature))}</span>
            `);
        features?.appendChild(featureBadge);

        const progress = toast.getElementsByClassName('toast-progress')[0];
        if (!progress) return true;

        progress.style.animation = 'none';
        progress.offsetWidth; // force re-render
        progress.style.animation = '';
        existingToast[existing[0]].id = setTimeout(() => {
            this._hide(existing[0]);
        }, toastDurationMillis + toastFadeInOutDurationMillis);
    },
};
