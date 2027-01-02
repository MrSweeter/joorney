import { escapeHTML, odooIconHTML, stringToHTML } from '../../html_generator.js';
import { Console, StorageSync } from '../../utils/browser.js';
import { t } from '../../utils/i18n.js';
import { findBody, findEmailHost, readMessage } from './message.js';

const TITLE_ID = 'joorney_message_reader_author';
const ICONS = {
    newer: { fa: 'fa-chevron-left', oi: 'chevron_backward' },
    older: { fa: 'fa-chevron-right', oi: 'chevron_forward' },
    full: { fa: 'fa-expand', oi: 'fullscreen' },
    reduce: { fa: 'fa-compress', oi: 'fullscreen_exit' },
    close: { fa: 'fa-times', oi: 'close' },
};
// "..." that Odoo puts in place of a quoted text. [ODOO] 19.0+, [ODOO] < 19.0
const FOLD_BUTTONS = '.o-mail-ellipsis, .o-mail-read-more-less';

// The copies have no listener of Odoo: show what it folded, and only keep the links that lead somewhere
function prepareCopy(root) {
    for (const button of root.querySelectorAll(FOLD_BUTTONS)) button.remove();
    for (const quote of root.querySelectorAll('[data-o-mail-quote]')) quote.style.removeProperty('display');
    for (const link of root.querySelectorAll('a[href]')) {
        if (link.getAttribute('href').startsWith('#')) link.removeAttribute('href');
        else Object.assign(link, { target: '_blank', rel: 'noopener noreferrer' });
    }
}

// Only clones nodes Odoo already sanitized, never parses their HTML again
function copyBody(element) {
    const body = findBody(element);
    const copy = body.cloneNode(true);
    prepareCopy(copy);
    const host = findEmailHost(body);
    if (!host) return copy;
    const shadow = copy.children[Array.from(body.children).indexOf(host)].attachShadow({ mode: 'open' });
    for (const node of host.shadowRoot.childNodes) shadow.append(node.cloneNode(true));
    prepareCopy(shadow);
    return copy;
}

// A chatter starts with its newest message
function findReadable(chatter) {
    return Array.from(chatter.querySelectorAll('.o-mail-Message:not(.joorney-sim *)')).filter(
        (element) => readMessage(element, false).hasText
    );
}

/** A message in a large window of the page, read only */
export class MessageReader {
    constructor() {
        this.dialog = null;
        this.chatter = null;
        this.element = null;
        this.onClick = this.onClick.bind(this);
        this.onKeyDown = this.onKeyDown.bind(this);
    }

    async open(element) {
        const { messageActionsReaderFull } = await StorageSync.get({ messageActionsReaderFull: false });
        // The page went to another record meanwhile
        if (!element.isConnected) return;
        this.close();
        this.chatter = element.closest('.o-mail-Form-chatter');
        this.dialog = stringToHTML(`
            <dialog class="joorney-reader bg-view" aria-labelledby="${TITLE_ID}">
                <header>
                    <div><strong id="${TITLE_ID}"></strong> <small data-role="date"></small></div>
                    <span data-role="position" role="status"></span>
                    ${this.buttonHTML('newer', t('messageActions_newer'))}
                    ${this.buttonHTML('older', t('messageActions_older'))}
                    ${this.buttonHTML('full', t('messageActions_full'))}
                    ${this.buttonHTML('close', t('messageActions_close'))}
                </header>
                <div data-role="body" tabindex="0"></div>
            </dialog>
        `);
        this.dialog.addEventListener('click', this.onClick);
        this.dialog.addEventListener('keydown', this.onKeyDown);
        this.dialog.addEventListener('close', () => this.close());
        this.setFull(messageActionsReaderFull);
        document.body.append(this.dialog);
        this.show(element);
        this.dialog.showModal();
        this.find('body').focus();
    }

    close() {
        const { dialog } = this;
        this.dialog = null;
        this.chatter = null;
        this.element = null;
        // Closed first: the browser then gives the focus back
        dialog?.close();
        dialog?.remove();
    }

    // The page went to another record under the window
    closeIfOrphaned() {
        if (this.dialog && !this.chatter.isConnected) this.close();
    }

    find(role) {
        return this.dialog.querySelector(`[data-role="${role}"]`);
    }

    buttonHTML(name, label) {
        return `<button type="button" data-joorney-action="${name}" title="${escapeHTML(label)}" aria-label="${escapeHTML(label)}">${odooIconHTML(ICONS[name])}</button>`;
    }

    setFull(isFull) {
        this.dialog.classList.toggle('is-full', isFull);
        // Changed in place: the button keeps the focus
        const button = this.dialog.querySelector('[data-joorney-action="full"]');
        const label = isFull ? t('messageActions_reduce') : t('messageActions_full');
        button.title = label;
        button.ariaLabel = label;
        button.innerHTML = odooIconHTML(isFull ? ICONS.reduce : ICONS.full);
    }

    async toggleFull() {
        const isFull = !this.dialog.classList.contains('is-full');
        this.setFull(isFull);
        await StorageSync.set({ messageActionsReaderFull: isFull });
    }

    show(element) {
        this.element = element;
        const date = element.querySelector('.o-mail-Message-date');
        this.dialog.querySelector(`#${TITLE_ID}`).textContent =
            element.querySelector('.o-mail-Message-author')?.textContent.trim() ?? '';
        this.find('date').textContent = date?.title || date?.textContent.trim() || '';
        const body = this.find('body');
        body.replaceChildren(copyBody(element));
        body.scrollTo(0, 0);

        const messages = findReadable(this.chatter);
        const index = messages.indexOf(element);
        this.find('position').textContent = `${index + 1} / ${messages.length}`;
        this.dialog.querySelector('[data-joorney-action="newer"]').disabled = index <= 0;
        this.dialog.querySelector('[data-joorney-action="older"]').disabled = index >= messages.length - 1;
    }

    step(delta) {
        const messages = findReadable(this.chatter);
        const index = messages.indexOf(this.element);
        // The message left the page meanwhile: back to the newest one
        const next = index < 0 ? messages[0] : messages[index + delta];
        if (next) this.show(next);
    }

    onClick(event) {
        event.stopPropagation();
        // Only the backdrop is the dialog itself
        if (event.target === this.dialog) {
            this.close();
            return;
        }
        const name = event.target.closest('[data-joorney-action]')?.dataset.joorneyAction;
        if (name === 'close') this.close();
        else if (name === 'full') this.toggleFull().catch((ex) => Console.warn(ex));
        else if (name) this.step(name === 'newer' ? -1 : 1);
    }

    onKeyDown(event) {
        // The shortcuts of Odoo are for the page behind
        event.stopPropagation();
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        if (event.key === 'ArrowLeft') this.step(-1);
        else if (event.key === 'ArrowRight') this.step(1);
    }
}
