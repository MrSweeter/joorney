import { bindChoices } from '../../../options/src/ui/choices.js';
import OptionCustomizationFeature, { noteHTML } from '../../generic/option_customization.js';
import { escapeHTML } from '../../html_generator.js';
import { Console, StorageSync, SYNC_ITEM_BYTES, sendTabMessage, syncItemBytes, Tabs } from '../../utils/browser.js';
import { t } from '../../utils/i18n.js';
import { iconHTML } from '../../utils/icons.js';
import { MESSAGE_ACTION } from '../../utils/messaging.js';
import { JOORNEY_LOADER, JOORNEY_LOADER_LABEL, resolveLoaderImage, withBuiltInLoader } from './loader.js';

// '' is Odoo's own spinner: no image, the content script removes its style
const DEFAULT_LOADER = '';

/**
 * Loaders of the feature page: one drawing per loader (Joorney, Odoo's default, the stored images), the
 * selected one is written in `<id>Image` and pushed to the open Odoo tabs like the popup does.
 */
export default class AwesomeLoadingShareOptionCustomizationFeature extends OptionCustomizationFeature {
    constructor(configuration) {
        super(configuration);
        this.images = [];
        this.selected = DEFAULT_LOADER;
        this.confirming = undefined;
        this.adding = false;
        this.newUrl = '';
        this.error = '';
        this.tilesEl = undefined;
        this.addEl = undefined;
        // data-action of the buttons -> handler, called with the button's data-value
        this.actions = {
            'ask-delete': (value) => this.askDelete(value),
            keep: (value) => this.keepImage(value),
            remove: (value) => this.deleteImage(value),
            'start-add': () => this.startAdd(),
            add: () => this.addImage(),
            'cancel-add': () => this.cancelAdd(),
        };
    }

    blockHTML() {
        return `
            <div id="joorney_awe_loading_tiles" class="joorney-loaders" role="radiogroup" aria-label="${escapeHTML(t('optionsAwl_group'))}"></div>
            <div id="joorney_awe_loading_add" class="joorney-loader-add"></div>
            ${noteHTML(t('optionsAwl_help'))}
        `;
    }

    async load(container) {
        await super.load(container);

        this.tilesEl = document.getElementById('joorney_awe_loading_tiles');
        this.addEl = document.getElementById('joorney_awe_loading_add');
        bindChoices(this.tilesEl, (value) => this.pick(value));
        for (const element of [this.tilesEl, this.addEl]) element.onclick = (e) => this.onClick(e);
        this.addEl.onkeydown = (e) => this.onKeydown(e);
        this.addEl.oninput = (e) => {
            if (e.target.matches('input')) this.newUrl = e.target.value;
        };

        const configuration = await StorageSync.get(this.configuration.defaultSettings);
        // The built-in loader is injected at render time, so it is never stored
        this.images = this.cleanImages(configuration.awesomeLoadingImages);
        this.selected = configuration[this.imageKey] ?? DEFAULT_LOADER;

        this.render();
    }

    get imageKey() {
        return `${this.configuration.id}Image`;
    }

    cleanImages(images) {
        return Array.from(new Set(images || []))
            .filter((img) => img !== JOORNEY_LOADER)
            .sort();
    }

    //#region CRUD
    async readImages() {
        const { awesomeLoadingImages } = await StorageSync.get({ awesomeLoadingImages: [] });
        return this.cleanImages(awesomeLoadingImages);
    }

    async saveImages(images) {
        this.images = this.cleanImages(images);
        await StorageSync.set({ awesomeLoadingImages: this.images });
    }

    async select(value) {
        this.selected = value;
        await StorageSync.set({ [this.imageKey]: value });
        await this.notifyTabs(value);
    }

    // Same message as the popup. The popup never picks '' (Default); here it means no image: false removes the
    // style, '' would be ignored by the content script. Nothing is injected while the feature is deactivated.
    async notifyTabs(image) {
        const enabled = (await StorageSync.get({ [`${this.configuration.id}Enabled`]: false }))[
            `${this.configuration.id}Enabled`
        ];
        if (!enabled) return;
        // The wildcard * for scheme only matches http or https, same pattern as content_scripts in manifest
        const tabs = await Tabs.query({ url: '*://*/*' });
        for (const tab of tabs) {
            sendTabMessage(tab.id, MESSAGE_ACTION.TO_CONTENT.POPUP_HAS_CHANGE, {
                [this.imageKey]: image || false,
                url: tab.url,
            });
        }
    }

    validateUrl(raw) {
        const value = (raw || '').trim().replace(/\s/g, '');
        if (!value) return { error: t('optionsPreferences_error_missingUrl') };
        let href;
        try {
            const url = new URL(value);
            if (url.protocol === 'https:') href = url.href;
        } catch (ex) {
            Console.warn(ex);
        }
        if (!href) return { error: t('optionsPreferences_error_invalidUrl') };
        return { href };
    }

    async addImage() {
        const { href, error } = this.validateUrl(this.newUrl);
        if (error) return this.fail(error);
        const images = await this.readImages();
        if (images.includes(href)) return this.fail(t('optionsAwl_errorDuplicate'));

        // One sync item for the list of both loaders: refused past the quota, say it before trying
        const next = this.cleanImages([...images, href]);
        const bytes = syncItemBytes('awesomeLoadingImages', next);
        if (bytes > SYNC_ITEM_BYTES) {
            return this.fail(t('optionsPreferences_error_syncQuota', String(bytes), String(SYNC_ITEM_BYTES)));
        }
        try {
            await this.saveImages(next);
        } catch (error) {
            Console.error(error);
            return this.fail(t('optionsPreferences_error_save', error?.message ?? String(error)));
        }
        this.adding = false;
        this.newUrl = '';
        this.error = '';
        await this.select(href);
        this.render(() => this.findLoader(href));
    }

    fail(error) {
        this.error = error;
        this.render(() => this.addEl.querySelector('input'));
    }

    async deleteImage(image) {
        const images = await this.readImages();
        await this.saveImages(images.filter((img) => img !== image));
        this.confirming = undefined;
        if (this.selected === image) await this.select(JOORNEY_LOADER);
        this.render(() => this.findLoader(this.selected));
    }
    //#endregion

    //#region Event
    find(selector, value) {
        return Array.from(this.tilesEl.querySelectorAll(selector)).find((el) => el.dataset.value === value);
    }

    findLoader(value) {
        return this.find('[role="radio"]', value);
    }

    async onClick(event) {
        const el = event.target.closest('button[data-action]');
        if (el) await this.actions[el.dataset.action]?.(el.dataset.value);
    }

    async pick(value) {
        this.confirming = undefined;
        await this.select(value);
        this.render(() => this.findLoader(value));
    }

    askDelete(value) {
        this.confirming = value;
        this.render(() => this.find('[data-action="keep"]', value));
    }

    keepImage(value) {
        this.confirming = undefined;
        this.render(() => this.find('[data-action="ask-delete"]', value));
    }

    startAdd() {
        this.adding = true;
        this.error = '';
        this.newUrl = '';
        this.render(() => this.addEl.querySelector('input'));
    }

    cancelAdd() {
        this.adding = false;
        this.error = '';
        this.newUrl = '';
        this.render(() => this.addEl.querySelector('[data-action="start-add"]'));
    }

    async onKeydown(event) {
        if (!event.target.matches('input')) return;
        const handler = { Enter: () => this.addImage(), Escape: () => this.cancelAdd() }[event.key];
        if (!handler) return;
        event.preventDefault();
        await handler();
    }
    //#endregion

    //#region UI
    // name and detail of a loader: the file and the host of an image
    describe(value) {
        if (value === JOORNEY_LOADER) return { name: JOORNEY_LOADER_LABEL, detail: t('optionsAwl_builtIn') };
        if (value === DEFAULT_LOADER) return { name: t('common_default'), detail: t('optionsAwl_odoo') };
        try {
            const url = new URL(value);
            return { name: url.pathname.split('/').filter(Boolean).pop() ?? url.host, detail: url.host, full: value };
        } catch {
            return { name: value, detail: '' };
        }
    }

    previewHTML(value) {
        if (value === DEFAULT_LOADER) return '<span class="joorney-loader-ring"></span>';
        return `<img src="${escapeHTML(resolveLoaderImage(value))}" alt="" loading="lazy">`;
    }

    loaderHTML(value, tabbable) {
        const { name, detail, full = `${name}. ${detail}` } = this.describe(value);
        const attr = escapeHTML(value);
        const label = escapeHTML(full);
        const isOwn = value !== JOORNEY_LOADER && value !== DEFAULT_LOADER;
        const deleteLabel = escapeHTML(t('optionsAwl_deleteLabel', full));
        let actions = '';
        if (isOwn && this.confirming === value) {
            actions = `
                <div class="joorney-ask" role="alert">
                    <span>${escapeHTML(t('optionsAwl_confirmRemove'))}</span>
                    <button type="button" class="joorney-btn is-secondary is-small" data-action="keep" data-value="${attr}">${escapeHTML(t('optionsAwl_keep'))}</button>
                    <button type="button" class="joorney-btn is-small" data-action="remove" data-value="${attr}"
                        aria-label="${escapeHTML(t('optionsAwl_removeLabel', full))}">${escapeHTML(t('optionsAwl_remove'))}</button>
                </div>
            `;
        } else if (isOwn) {
            actions = `<button type="button" class="joorney-icon-btn" data-action="ask-delete" data-value="${attr}" title="${deleteLabel}" aria-label="${deleteLabel}">${iconHTML('delete')}</button>`;
        }
        return `
            <div class="joorney-loader">
                <button type="button" role="radio" aria-checked="${value === this.selected}" tabindex="${tabbable ? 0 : -1}"
                    data-value="${attr}" title="${label}" aria-label="${label}">
                    <span class="joorney-loader-art">${this.previewHTML(value)}</span>
                    <b>${escapeHTML(name)}</b>
                    <small>${escapeHTML(detail)}</small>
                </button>
                ${actions}
            </div>
        `;
    }

    addHTML() {
        if (!this.adding) {
            return `<button type="button" class="joorney-btn is-secondary" data-action="start-add">${iconHTML('add')}${escapeHTML(t('optionsAwl_add'))}</button>`;
        }
        return `
            <label class="joorney-label" for="joorney_awe_loading_new_image">${escapeHTML(t('optionsPreferences_imageUrl'))}</label>
            <div class="joorney-loader-form">
                <input id="joorney_awe_loading_new_image" class="joorney-input" type="text" inputmode="url"
                    autocomplete="off" placeholder="https://example.com/loader.gif" value="${escapeHTML(this.newUrl)}"
                    ${this.error ? 'aria-invalid="true" aria-describedby="joorney_awe_loading_error"' : ''}>
                <button type="button" class="joorney-btn" data-action="add">${escapeHTML(t('options_add'))}</button>
                <button type="button" class="joorney-btn is-secondary" data-action="cancel-add">${escapeHTML(t('optionsAwl_cancel'))}</button>
            </div>
            ${this.error ? `<p class="joorney-error" id="joorney_awe_loading_error" role="alert">${iconHTML('error')}<span>${escapeHTML(this.error)}</span></p>` : ''}
        `;
    }

    render(focus) {
        const [builtIn, ...stored] = withBuiltInLoader(this.images);
        const all = [builtIn, DEFAULT_LOADER, ...stored];
        // Nothing chosen: the first one still takes the focus
        const tabbable = all.includes(this.selected) ? this.selected : builtIn;
        this.tilesEl.innerHTML = all.map((value) => this.loaderHTML(value, value === tabbable)).join('');
        this.addEl.innerHTML = this.addHTML();

        // A remote image that does not load must not leave an empty box
        for (const img of this.tilesEl.querySelectorAll('.joorney-loader-art img')) {
            img.onerror = () => {
                img.parentElement.innerHTML = iconHTML('image');
            };
        }
        focus?.()?.focus({ preventScroll: true });
    }
    //#endregion
}
