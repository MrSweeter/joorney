import { bindChoices } from '../../../options/src/ui/choices.js';
import OptionCustomizationFeature from '../../generic/option_customization.js';
import { escapeHTML } from '../../html_generator.js';
import { Console, StorageSync, SYNC_ITEM_BYTES, sendTabMessage, syncItemBytes, Tabs } from '../../utils/browser.js';
import { t } from '../../utils/i18n.js';
import { iconHTML } from '../../utils/icons.js';
import { MESSAGE_ACTION } from '../../utils/messaging.js';
import {
    builtInLoaderName,
    isBuiltInLoader,
    JOORNEY_LOADER,
    resolveLoaderImage,
    withBuiltInLoaders,
} from './loader.js';

// '' is Odoo's own spinner: no image, the content script removes its style
const DEFAULT_LOADER = '';

// Fewer requests to the hosts of half-typed addresses
const PREVIEW_DELAY = 400;

/**
 * Loaders of the feature page: one drawing per loader (the built-in ones, Odoo's default, the stored images), the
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

    async load() {
        const container = document.querySelector(`div[data-feature-customization="awesomeLoading"]`);
        if (!container) throw new Error(`Invalid state for feature: ${this.configuration.id}`);
        container.classList.remove('d-none');

        this.tilesEl = document.getElementById('joorney_awe_loading_tiles');
        this.addEl = document.getElementById('joorney_awe_loading_add');
        bindChoices(this.tilesEl, (value) => this.pick(value));
        for (const element of [this.tilesEl, this.addEl]) element.onclick = (e) => this.onClick(e);
        this.addEl.onkeydown = (e) => this.onKeydown(e);
        this.addEl.oninput = (e) => {
            if (!e.target.matches('input')) return;
            this.newUrl = e.target.value;
            clearTimeout(this.previewTimer);
            this.previewTimer = setTimeout(() => this.updateNewPreview(), PREVIEW_DELAY);
        };

        const configuration = await StorageSync.get(this.configuration.defaultSettings);
        // The built-in loaders are injected at render time, so they are never stored
        this.images = this.cleanImages(configuration.awesomeLoadingImages);
        this.selected = configuration[this.imageKey] ?? DEFAULT_LOADER;

        this.render();
        await this.setupSettingSwitches(container);
    }

    // The content script reads the setting when it draws the loader again
    async onSettingSwitch() {
        // The popup or another options page may have changed the image since this page was drawn
        const { [this.imageKey]: stored } = await StorageSync.get({ [this.imageKey]: DEFAULT_LOADER });
        if (stored !== this.selected) {
            this.selected = stored;
            this.render();
        }
        await this.notifyTabs(stored);
    }

    get imageKey() {
        return `${this.configuration.id}Image`;
    }

    cleanImages(images) {
        return Array.from(new Set(images || []))
            .filter((img) => !isBuiltInLoader(img))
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
        if (isBuiltInLoader(value)) return { name: builtInLoaderName(value, t), detail: t('optionsAwl_builtIn') };
        if (value === DEFAULT_LOADER) return { name: t('common_default'), detail: t('optionsAwl_odoo') };
        try {
            const url = new URL(value);
            return { name: url.pathname.split('/').filter(Boolean).pop() ?? url.host, detail: url.host, full: value };
        } catch {
            return { name: value, detail: '' };
        }
    }

    // On the light and the dark theme of Odoo
    previewHTML(value) {
        const loader =
            value === DEFAULT_LOADER
                ? '<span class="joorney-loader-odoo"><span class="joorney-loader-ring"></span></span>'
                : `<img src="${escapeHTML(resolveLoaderImage(value))}" alt="" loading="lazy">`;
        return ['is-light', 'is-dark']
            .map((theme) => `<span class="joorney-loader-theme ${theme}">${loader}</span>`)
            .join('');
    }

    // The image of the address in the form, as soon as it is a valid one
    newPreviewHTML() {
        const { href } = this.validateUrl(this.newUrl);
        if (href) return `<span class="joorney-loader-art">${this.previewHTML(href)}</span>`;
        return `<span class="joorney-loader-art is-empty">${iconHTML('add_photo_alternate')}</span>`;
    }

    // Only the image: a whole render would move the cursor out of the field
    updateNewPreview() {
        if (!this.adding) return;
        this.addEl.querySelector('.joorney-loader-art').outerHTML = this.newPreviewHTML();
        this.replaceBrokenImages(this.addEl);
    }

    // A remote image that does not load must not leave an empty box
    replaceBrokenImages(container) {
        for (const img of container.querySelectorAll('.joorney-loader-art img')) {
            img.onerror = () => {
                img.parentElement.innerHTML = iconHTML('image');
            };
        }
    }

    loaderHTML(value, tabbable) {
        const { name, detail, full = `${name}. ${detail}` } = this.describe(value);
        const attr = escapeHTML(value);
        const label = escapeHTML(full);
        const isOwn = value !== DEFAULT_LOADER && !isBuiltInLoader(value);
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
            return `
                <button type="button" class="joorney-loader-new" data-action="start-add">
                    <span class="joorney-loader-art is-empty">${iconHTML('add')}</span>
                    <b>${escapeHTML(t('optionsAwl_add'))}</b>
                </button>
            `;
        }
        return `
            ${this.newPreviewHTML()}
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
        clearTimeout(this.previewTimer);
        const [joorney, ...others] = withBuiltInLoaders(this.images);
        const all = [joorney, DEFAULT_LOADER, ...others];
        // Nothing chosen: the first one still takes the focus
        const tabbable = all.includes(this.selected) ? this.selected : joorney;
        this.tilesEl.innerHTML = all.map((value) => this.loaderHTML(value, value === tabbable)).join('');
        this.addEl.innerHTML = this.addHTML();
        for (const element of [this.tilesEl, this.addEl]) this.replaceBrokenImages(element);
        focus?.()?.focus({ preventScroll: true });
    }
    //#endregion
}
