import { escapeHTML } from '../../../src/html_generator.js';

/**
 * One of several, without radio buttons: rows (choicesHTML), drawn tiles or tabs, any
 * [role="radiogroup"] or [role="tablist"] whose items carry their value in 'data-value'.
 */

const GROUP = '[role="radiogroup"], [role="tablist"]';
const ITEM = '[role="radio"], [role="tab"]';
const MOVES = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };

const stateAttribute = (item) => (item.getAttribute('role') === 'tab' ? 'aria-selected' : 'aria-checked');

/**
 * @param {string} label name of the group, for screen readers
 * @param {{value: string, label: string, help?: string}[]} options
 * @param {string} current value of the current option
 * @param {string} [attributes] of the group, e.g. an id
 */
export function choicesHTML(label, options, current, attributes = '') {
    const rows = options.map(
        ({ value, label: name, help }) => `
            <button type="button" role="radio" class="joorney-choice" data-value="${escapeHTML(value)}" aria-checked="${value === current}" tabindex="${value === current ? 0 : -1}">
                <span class="joorney-choice-label">${escapeHTML(name)}</span>
                ${help ? `<span class="joorney-choice-help">${escapeHTML(help)}</span>` : ''}
            </button>
        `
    );
    return `<div class="joorney-choices" role="radiogroup" aria-label="${escapeHTML(label)}" ${attributes}>${rows.join('')}</div>`;
}

export function setChoice(group, value) {
    const items = [...group.querySelectorAll(ITEM)];
    // Nothing chosen: the first one still takes the focus
    const current = items.find((item) => item.dataset.value === value) ?? items[0];
    for (const item of items) {
        item.setAttribute(stateAttribute(item), String(item.dataset.value === value));
        item.tabIndex = item === current ? 0 : -1;
    }
}

/**
 * Click and arrow keys of a group. The new choice is shown at once, then onChange(value) is called.
 * @param {HTMLElement} group
 * @param {(value: string) => void} onChange
 */
export function bindChoices(group, onChange) {
    const choose = (item) => {
        if (item.getAttribute(stateAttribute(item)) === 'true') return;
        setChoice(group, item.dataset.value);
        onChange(item.dataset.value);
    };
    group.addEventListener('click', (event) => {
        const item = event.target.closest(ITEM);
        if (item?.closest(GROUP) === group && !item.disabled) choose(item);
    });
    group.addEventListener('keydown', (event) => {
        // Alt+Left is the browser's Back
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        const item = event.target.closest(ITEM);
        if (!item || !(event.key in MOVES)) return;
        event.preventDefault();
        const items = [...group.querySelectorAll(ITEM)].filter(({ disabled }) => !disabled);
        const next = items[(items.indexOf(item) + MOVES[event.key] + items.length) % items.length];
        next.focus();
        choose(next);
    });
}
