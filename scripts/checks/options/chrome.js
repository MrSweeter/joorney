// First: the modules of the extension read 'chrome' when they load
import '../../../gh-page/src/chrome_stub.js';
import { baseSettings, defaultEnabledFeatures, loadFeaturesConfiguration } from '../../../configuration.js';
import { chromeStub } from '../../../gh-page/src/chrome_stub.js';
import { getSituation } from '../../../gh-page/src/situations.js';
import { findTarget } from '../../../options/src/checklist/content.js';
import { tours } from '../../../options/src/checklist/tour.js';
import awesomeLoadingSmall from '../../../src/features/awesomeLoadingSmall/configuration.js';
import contextOdooMenus from '../../../src/features/contextOdooMenus/configuration.js';
import { MESSAGE_ACTION } from '../../../src/utils/messaging.js';
import announces from '../../../store/announce.json';
import { ACTIONS } from './actions.js';

/**
 * Loaded before the real options page or popup by scripts/checks/options/index.js: a browser, some settings, and what
 * the check looks for in the page.
 * In the address: 'with' lists the settings to turn on (dev, advanced), 'tours' to leave the tours to do,
 * 'homeTourDone' for all but the one of Home, and 'announcementClosed'; 'situation' is the tab of the popup.
 */

const params = new URLSearchParams(location.search);
const options = (params.get('with') ?? '').split(',');
const situation = getSituation(params.get('situation'));
const versionInfo = situation.version ? { isOdoo: true, version: situation.version } : { isOdoo: false };

chromeStub.storage.sync.set({
    ...baseSettings,
    // Stored by the installation, like these two lists the user changes
    ...awesomeLoadingSmall.defaultSettings,
    ...contextOdooMenus.defaultSettings,
    ...Object.fromEntries(
        defaultEnabledFeatures.flatMap((id) => [
            [`${id}Enabled`, true],
            [`${id}WhitelistMode`, false],
        ])
    ),
    assignMeTaskEnabled: true,
    assignMeTaskWhitelistMode: true,
    themeSwitchEnabled: true,
    themeSwitchWhitelistMode: true,
    unfocusAppEnabled: true,
    unfocusAppWhitelistMode: true,
    ambientEnabled: true,
    ambientWhitelistMode: false,
    adminDebugLoginRunbotEnabled: true,
    originsFilterOrigins: {
        'https://mycompany.odoo.com': { assignMeTask: true, unfocusApp: true, themeSwitch: true },
        'https://mycompany-staging-2026-12-upgrade.dev.odoo.com': { showMyBadge: true },
        'http://localhost:8069': {},
        'regex://^https://.*\\.odoo\\.com$': { themeSwitch: true },
        'regex://odoo-test': { assignMeTask: true },
    },
    unfocusAppOrigins: {
        'https://mycompany.odoo.com': { 'crm.crm_menu_root': 2, 'fleet.menu_root': 0, 'survey.menu_surveys': true },
        'http://localhost:8069': { 'sale.sale_menu_root': 0 },
    },
    windowActionFallbacks: { 'https://mycompany.odoo.com': { 'my-tasks': 'project.task' } },
    developerMode: options.includes('dev'),
    optionsAdvancedHostView: options.includes('advanced'),
});
// Done tours: their panel would cover the page
const isTourDone = ({ id }) =>
    !options.includes('tours') || (options.includes('homeTourDone') && id === 'tour_hostControls');
const toursDone = Object.values(tours)
    .filter(isTourDone)
    .flatMap(({ id, version }) => [
        [id, true],
        [`${id}_version`, version],
    ]);
chromeStub.storage.local.set({
    offs: situation.disabled ? [situation.origin] : [],
    ambient_dates: {
        'future-odoo-experience-cpt': {
            date_from: '2027-08-25T16:00:00.000Z',
            date_to: '2027-08-27T00:00:00.000Z',
            name: 'Odoo Experience Somewhere',
        },
    },
    ...Object.fromEntries(toursDone),
    ...(options.includes('announcementClosed') && {
        journey_announces: { [Object.values(announces).at(-1).hash]: true },
    }),
});
Object.assign(chromeStub.storage.sync, { QUOTA_BYTES: 102_400, QUOTA_BYTES_PER_ITEM: 8192 });
Object.assign(chromeStub.storage.local, { QUOTA_BYTES: 10_485_760 });
for (const area of [chromeStub.storage.sync, chromeStub.storage.local]) {
    area.getBytesInUse = async (keys = null) =>
        Object.entries(await area.get(keys)).reduce(
            (sum, [key, value]) => sum + `${key}${JSON.stringify(value)}`.length,
            0
        );
}

Object.assign(chromeStub.runtime, {
    getURL: (path) => new URL(`/${path.replace(/^\//, '')}`, location.origin).href,
    // The version of the last announcement: there is always one to show
    getManifest: () => ({ version: '3.0.0.26001', version_name: `${Object.keys(announces).at(-1)}-dev` }),
    sendMessage: async ({ action }) =>
        action === MESSAGE_ACTION.TO_BACKGROUND.GET_FEATURES_LIST
            ? { features: await loadFeaturesConfiguration() }
            : undefined,
});
Object.assign(chromeStub.tabs, {
    query: async () => [{ id: 1, url: `${situation.origin}/odoo` }],
    sendMessage: async (_tabId, { action }) =>
        action === MESSAGE_ACTION.TO_CONTENT.REQUEST_ODOO_INFO ? versionInfo : undefined,
});
// 'development': the announcement and the Odoo versions come from store/, not from GitHub
chromeStub.management.getSelf = async () => ({ installType: 'development' });

// The text itself is measured: a box can hide what comes out of it, and most boxes are wider than their text
function findOverflows() {
    const errors = [];
    const { scrollWidth, clientWidth } = document.documentElement;
    if (scrollWidth > clientWidth + 1) errors.push(`the page is ${scrollWidth}px wide`);
    const range = document.createRange();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
        const node = walker.currentNode;
        const block = node.data.trim() && node.parentElement.checkVisibility() && getBlock(node.parentElement);
        if (!block || isClipped(block)) continue;
        range.selectNodeContents(node);
        const text = range.getBoundingClientRect();
        const box = block.getBoundingClientRect();
        if (text.width && (text.right > box.right + 2 || text.left < box.left - 2)) {
            const name = block.id || block.className || block.tagName;
            errors.push(`"${node.data.trim().slice(0, 40)}" comes out of ${name}`);
        }
    }
    return [...new Set(errors)];
}

// The settings of a feature use the whole page, as the line of the tabs above them. Only the texts can stop before
function findNarrowSettings() {
    const panel = document.querySelector('.joorney-fpage-set');
    if (!panel?.checkVisibility()) return [];
    const width = document.querySelector('[role="tablist"]').clientWidth;
    const blocks = panel.querySelectorAll('[data-feature-customization], [data-feature-customization] > :is(div, ul)');
    return [panel, ...blocks]
        .filter((element) => element.checkVisibility() && element.offsetWidth < width)
        .map(
            (element) => `${element.id || element.className || 'the settings'}: ${element.offsetWidth}px of ${width}px`
        );
}

function getBlock(element) {
    let block = element;
    while (getComputedStyle(block).display === 'inline') block = block.parentElement;
    return block;
}

// On purpose: scrolled, cut with "...", or for screen readers only
function isClipped(block) {
    for (let element = block; element; element = element.parentElement) {
        const { overflowX, position, clip, clipPath } = getComputedStyle(element);
        if (element !== document.body && element !== document.documentElement && overflowX !== 'visible') return true;
        if (position === 'absolute' && (clip !== 'auto' || clipPath !== 'none')) return true;
        if (element.classList.contains('joorney-icon')) return true;
    }
    return false;
}

//#region Actions
async function waitFor(getValue, message) {
    const end = Date.now() + 2000;
    while (Date.now() < end) {
        const value = await getValue();
        if (value) return value;
        await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error(message);
}

const find = (selector) =>
    waitFor(
        () => [...document.querySelectorAll(selector)].find((element) => element.getClientRects().length > 0),
        `nothing on screen for ${selector}`
    );

const actionTools = {
    find,
    expect: (test, message) => waitFor(test, `not true: ${message}`),
    click: async (selector) => (await find(selector)).click(),
    // A text field, a list or a range
    type: async (selector, value) => {
        const field = await find(selector);
        field.focus();
        field.value = value;
        for (const type of ['input', 'change']) field.dispatchEvent(new Event(type, { bubbles: true }));
    },
    // Returns true when the page leaves the key to the browser
    press: async (selector, key, modifiers = {}) =>
        (await find(selector)).dispatchEvent(
            new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...modifiers })
        ),
    // Drags an item (src/utils/reorder.js) on the top or bottom half of a target: false when it is refused.
    // Throws when the item does not land where the line was
    drag: async (id, targetSelector, half = 'top') => {
        const rowSelector = `[draggable="true"][data-id="${id}"]`;
        const [row, target] = [await find(rowSelector), await find(targetSelector)];
        const { top, height } = target.getBoundingClientRect();
        const clientY = top + height * (half === 'top' ? 0.25 : 0.75);
        const dataTransfer = new DataTransfer();
        const fire = (element, type) =>
            element.dispatchEvent(new DragEvent(type, { dataTransfer, clientY, bubbles: true, cancelable: true }));
        fire(row, 'dragstart');
        const isAccepted = !fire(target, 'dragover');
        const lines = [...document.querySelectorAll('.is-line-before, .is-line-after, .is-over')];
        if (lines.length !== (isAccepted ? 1 : 0)) throw new Error(`${lines.length} lines while ${id} is dragged`);
        const [line] = lines;
        const isBefore = line?.classList.contains('is-line-before');
        const neighbour = line?.dataset.id;
        const isBand = line?.classList.contains('is-over');
        fire(target, 'drop');
        fire(row, 'dragend');
        if (document.querySelector('.is-line-before, .is-line-after, .is-over, .is-dragging'))
            throw new Error(`still shown as dragged after the drop: ${id}`);
        if (isAccepted && !isBand) {
            await waitFor(
                () => {
                    const moved = document.querySelector(rowSelector);
                    const beside = isBefore ? moved?.nextElementSibling : moved?.previousElementSibling;
                    return beside?.dataset.id === neighbour;
                },
                `${id} did not land where the line was, ${isBefore ? 'before' : 'after'} ${neighbour}`
            );
        }
        return isAccepted;
    },
    // expected: a value, or a function of the stored one
    expectStored: async (key, expected, area = 'sync') => {
        const read = async () => (await chromeStub.storage[area].get(key))[key];
        const test =
            typeof expected === 'function' ? expected : (value) => JSON.stringify(value) === JSON.stringify(expected);
        try {
            await waitFor(async () => test(await read()), '');
        } catch {
            throw new Error(`not saved as expected: ${key} is ${JSON.stringify(await read())}`);
        }
    },
};
//#endregion

globalThis.joorneyCheck = {
    findOverflows,
    findNarrowSettings,
    findMissingTargets: (tourID) =>
        Object.values(tours[tourID].steps)
            .filter(({ trigger }) => !findTarget(trigger))
            .map(({ id }) => `${id} has no target`),
    runAction: (name) => ACTIONS.find((action) => action.name === name).run(actionTools),
};
