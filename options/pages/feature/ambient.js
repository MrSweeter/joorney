import { getAmbientDates, getAmbientStamps } from '../../../src/api/local.js';
import { ambientMode, ambients, availableModes, isFestive, savedMode } from '../../../src/features/ambient/ambient.js';
import AmbientLoader from '../../../src/features/ambient/ambient_loader.js';
import AmbientManager from '../../../src/features/ambient/ambient_manager.js';
import configuration from '../../../src/features/ambient/configuration.js';
import { previewData } from '../../../src/features/ambient/festive/data.js';
import { FESTIVE_SCENES } from '../../../src/features/ambient/festive/index.js';
import FestiveStage from '../../../src/features/ambient/festive/stage.js';
import { seasonDuration } from '../../../src/features/ambient/seasons.js';
import { tileSnowCSS } from '../../../src/features/ambient/tile_snow.js';
import { escapeHTML, stringToHTML } from '../../../src/html_generator.js';
import { createTitleFromJSON, isDevMode, StorageSync } from '../../../src/utils/browser.js';
import Confetti from '../../../src/utils/confetti.js';
import { getLocaleTag, t } from '../../../src/utils/i18n.js';
import { iconHTML } from '../../../src/utils/icons.js';
import { setCancellableTimeout } from '../../../src/utils/timeout.js';
import { toLocaleDateStringFormatted, toLocaleDateTimeStringFormatted } from '../../../src/utils/util.js';
import { bindChoices, setChoice } from '../../src/ui/choices.js';
import { switchHTML } from '../../src/ui/feature_card.js';
import { enqueue } from '../../src/ui/state.js';

let ambientManager;
let ambientLoader;
let festiveStage;
let playTimeout;
const ambientsData = {};

export function ambientSettingsHTML() {
    return `
        ${tileSnowHTML()}
        <div id="joorney-ambient-list"></div>
        <!-- Ambients play full page on Odoo: the preview covers the viewport while one plays -->
        <div class="joorney-amb-stage" id="joorney-ambient-stage" role="dialog" aria-modal="true" aria-labelledby="joorney-playing-ambient-info" hidden>
            <div class="images-comparison">
                <!-- https://github.com/livebloggerofficial/Image-Comparison/tree/main -->
                <div class="themes-container">
                    <img class="left-image" src="../../../images/odoo_homepage_light.webp" alt="">
                    <img class="right-image" src="../../../images/odoo_homepage_dark.webp" alt="">
                    <div class="slider-line"></div>
                    <div class="slider-icon">
                        ${iconHTML('chevron_left', { filled: true, classes: 'joorney-icon-2x' })}
                        ${iconHTML('chevron_right', { filled: true, classes: 'joorney-icon-2x' })}
                    </div>
                    <input type="range" class="slider" min="0" max="100" aria-label="${escapeHTML(t('optionsFeature_ambientSlider'))}">
                </div>
                <canvas id="previewAmbient"></canvas>
            </div>
            <div class="joorney-amb-stagebar">
                <span id="joorney-playing-ambient-info" role="status"></span>
                <button type="button" class="joorney-btn is-secondary is-small" id="joorney-ambient-stop">${escapeHTML(t('optionsAmbient_stop'))}</button>
            </div>
        </div>
    `;
}

export async function loadAmbientSettings() {
    setupSlider();

    const canva = document.getElementById('previewAmbient');
    ambientManager = new AmbientManager();
    festiveStage = new FestiveStage(canva, previewApps);

    document.getElementById('joorney-ambient-stop').onclick = () => playTimeout?.trigger();

    await loadAmbientList();
    await loadTileSnow();
}

export function unloadAmbientSettings() {
    playTimeout?.clear();
    playTimeout = undefined;
    closeStage(false, true);
    ambientLoader?.stop();
    festiveStage?.stop();
    reducedMotion.onchange = null;
}

// Material Symbol per ambient id, ambients without an entry (events fetched at runtime) use the category one
const AMBIENT_ICONS = {
    'odoo-experience-oxp-cpt': 'rocket_launch',
    'future-odoo-experience-cpt': 'confirmation_number',
    'odoo-birthday-evt': 'cake',
    'new-year-evt': 'timer',
    'new-year-yly': 'celebration',
    'aprilfool-yly': 'theater_comedy',
    'halloween-yly': 'skull',
    'new-year-eve-yly': 'auto_awesome',
    'winter-ssn': 'ac_unit',
    'spring-ssn': 'local_florist',
    'summer-ssn': 'light_mode',
    'fall-ssn': 'eco',
};
const CATEGORY_ICONS = { compute: 'event', event: 'event', yearly: 'celebration', season: 'eco' };

const MODES = [
    { id: 'once', labelKey: 'optionsAmbient_modeOnce' },
    { id: 'every', labelKey: 'optionsAmbient_modeEvery' },
    { id: 'still', labelKey: 'optionsAmbient_modeStill' },
    { id: 'off', labelKey: 'optionsAmbient_modeOff' },
];
// Modes with a show: not available when the system asks for reduced motion, only the still design plays then
const MOVING_MODES = ['once', 'every'];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
// The modes saved of the rows, which are not always those displayed
let savedModes = {};

// Ambients/categories of src/features/ambient/ambient.js: translated name, except event names (no nameKey)
function ambientName(ambient) {
    return ambient.nameKey ? t(ambient.nameKey) : ambient.name;
}

const HEMISPHERES = [
    { id: 'north', labelKey: 'optionsAmbient_hemisphereNorth' },
    { id: 'south', labelKey: 'optionsAmbient_hemisphereSouth' },
];

function modeSelectHTML({ id = '', label, modes = MODES, hasMixed = false, describedBy = '' }) {
    const options = modes.map(
        ({ id: mode, labelKey }) => `<option value="${mode}">${escapeHTML(t(labelKey))}</option>`
    );
    const mixed = `<option value="" disabled hidden>${escapeHTML(t('optionsAmbient_modeMixed'))}</option>`;
    return `<select class="joorney-input joorney-amb-mode"${id ? ` id="${id}"` : ` aria-label="${escapeHTML(label)}"`}${describedBy ? ` aria-describedby="${describedBy}"` : ''}>${hasMixed ? mixed : ''}${options.join('')}</select>`;
}

// The mode of every festive ambient at once
function allModesHTML() {
    return `
        <div class="joorney-opt" id="joorney-ambient-modes">
            ${iconHTML('celebration')}
            <div>
                <label class="joorney-opt-label" for="joorney-ambient-all">${escapeHTML(t('optionsAmbient_modeAll'))}</label>
                <p class="joorney-opt-help" id="joorney-ambient-all-help">${escapeHTML(t('optionsAmbient_modeHelp'))}</p>
                <p class="joorney-opt-help" id="joorney-ambient-reduced" hidden>${escapeHTML(t('optionsAmbient_modeReducedMotion'))}</p>
            </div>
            ${modeSelectHTML({ id: 'joorney-ambient-all', hasMixed: true, describedBy: 'joorney-ambient-all-help joorney-ambient-reduced' })}
        </div>
    `;
}

function seasonMonths(season, hemisphere) {
    const months = season.months[hemisphere] ?? season.months.north;
    const format = (month) => new Date(2000, month - 1, 1).toLocaleDateString(getLocaleTag(), { month: 'long' });
    return `${format(months.at(0))} - ${format(months.at(-1))}`;
}

function hemisphereHTML(current) {
    const options = HEMISPHERES.map(
        ({ id, labelKey }) =>
            `<option value="${id}" ${id === current ? 'selected' : ''}>${escapeHTML(t(labelKey))}</option>`
    );
    return `
        <div class="joorney-opt">
            ${iconHTML('public')}
            <div>
                <label class="joorney-opt-label" for="joorney-ambient-hemisphere">${escapeHTML(t('optionsAmbient_hemisphere'))}</label>
                <p class="joorney-opt-help" id="joorney-ambient-hemisphere-help">${escapeHTML(t('optionsAmbient_hemisphereHelp'))}</p>
            </div>
            <select class="joorney-input" id="joorney-ambient-hemisphere" aria-describedby="joorney-ambient-hemisphere-help">${options.join('')}</select>
        </div>
    `;
}

const TILE_SNOWS = [
    { id: 'globe', labelKey: 'optionsAmbient_snowGlobe' },
    { id: 'ball', labelKey: 'optionsAmbient_snowBall' },
    { id: 'cap', labelKey: 'optionsAmbient_snowCap' },
    { id: 'frost', labelKey: 'optionsAmbient_snowFrost' },
];

// The app icons have the structure of the Odoo home menu: the snow on them is the real one
function tileSnowHTML() {
    const app =
        '<span class="o_draggable"><span class="o_app"><img class="o_app_icon" src="/images/icon_128.png" alt=""></span></span>';
    const tiles = TILE_SNOWS.map(
        ({ id, labelKey }) => `
            <button type="button" role="radio" data-value="${id}" aria-checked="false" tabindex="-1">
                <span class="joorney-tiles-art" aria-hidden="true"><span class="joorney-amb-apps">${app.repeat(2)}</span></span>
                <b>${escapeHTML(t(labelKey))}</b>
            </button>`
    );
    const style = TILE_SNOWS.map(({ id }) =>
        tileSnowCSS(id, `#joorney-ambient-snow [data-value="${id}"]`, { radius: 8 })
    ).join('\n');
    return `
        <div class="joorney-opt">
            ${iconHTML('ac_unit')}
            <div>
                <label class="joorney-opt-label" id="joorney-ambient-snow-title" for="joorney-ambient-snow-switch">${escapeHTML(t('optionsAmbient_snow'))}</label>
                <p class="joorney-opt-help" id="joorney-ambient-snow-help">${escapeHTML(t('optionsAmbient_snowHelp'))}</p>
            </div>
            ${switchHTML({ on: false, label: t('optionsAmbient_snow'), attributes: 'id="joorney-ambient-snow-switch" aria-controls="joorney-ambient-snow" aria-describedby="joorney-ambient-snow-help"' })}
        </div>
        <div class="joorney-tiles" id="joorney-ambient-snow" role="radiogroup" aria-labelledby="joorney-ambient-snow-title">${tiles.join('')}</div>
        <style>${style}</style>
    `;
}

async function loadTileSnow() {
    const group = document.getElementById('joorney-ambient-snow');
    const toggle = document.getElementById('joorney-ambient-snow-switch');
    const { ambientSnowEnabled, ambientSnow } = await StorageSync.get({
        ambientSnowEnabled: configuration.defaultSettings.ambientSnowEnabled,
        ambientSnow: configuration.defaultSettings.ambientSnow,
    });
    const showEnabled = (enabled) => {
        toggle.setAttribute('aria-checked', String(enabled));
        for (const design of group.querySelectorAll('[role="radio"]')) design.disabled = !enabled;
    };
    showEnabled(ambientSnowEnabled);
    toggle.onclick = () => {
        const enabled = toggle.getAttribute('aria-checked') !== 'true';
        showEnabled(enabled);
        return enqueue(() => StorageSync.set({ ambientSnowEnabled: enabled }));
    };
    setChoice(group, ambientSnow);
    bindChoices(group, (value) => enqueue(() => StorageSync.set({ ambientSnow: value })));
}

let todayID;

async function loadAmbientList() {
    const container = document.getElementById('joorney-ambient-list');
    const ambient_dates = await getAmbientDates();
    // Also sets the dates of the computed events on them
    todayID = await getTodayID();
    const { ambientHemisphere, ambientStatus } = await StorageSync.get({
        ambientHemisphere: configuration.defaultSettings.ambientHemisphere,
        ambientStatus: {},
    });
    const devMode = await isDevMode();
    const locale = getLocaleTag();
    const formatDate = (date) => toLocaleDateStringFormatted(date, locale);
    const formatDateTime = (date) => toLocaleDateTimeStringFormatted(date, locale);

    container.innerHTML = allModesHTML();

    for (const [id, category] of Object.entries(ambients)) {
        const rows = [];
        for (const v of category.ambients) {
            if (v.isDevSetting && !devMode) continue;
            ambientsData[v.id] = v;

            const name = ambientName(v);
            let description = '';
            if (v.date) {
                description = formatDate(new Date(v.date));
            } else if (v.date_from && v.date_to) {
                const from = new Date(v.date_from);
                const to = new Date(v.date_to);
                description = `${formatDateTime(from)} - ${formatDateTime(to)}`;
                const title = ambient_dates[v.id]?.name;
                if (title && title !== name) description = `${title}, ${description}`;
            } else if (v.month && v.day) {
                const d = new Date();
                d.setMonth(v.month - 1);
                d.setDate(v.day);
                description = formatDate(d);
            } else if (v.months) {
                description = seasonMonths(v, ambientHemisphere);
            }
            description ||= t('optionsAmbient_noDate');
            const rawData = devMode ? ` title='${createTitleFromJSON(v)}'` : '';

            rows.push(`
                <div class="joorney-opt" data-ambient-id="${escapeHTML(v.id)}" data-ambient-name="${escapeHTML(name)}" data-ambient-date="${escapeHTML(description)}"${rawData}>
                    ${iconHTML(AMBIENT_ICONS[v.id] ?? CATEGORY_ICONS[id] ?? 'celebration')}
                    <div>
                        <span class="joorney-opt-label">${escapeHTML(name)}</span>
                        <p class="joorney-opt-help"></p>
                    </div>
                    <div class="joorney-amb-side">
                        <button type="button" class="joorney-link-btn joorney-play-ambient" aria-label="${escapeHTML(t('optionsAmbient_play', name))}">${escapeHTML(t('optionsAmbient_preview'))}</button>
                        ${isFestive(v) ? modeSelectHTML({ label: name, modes: MODES.filter(({ id: mode }) => availableModes(v).includes(mode)) }) : `<button type="button" role="switch" class="joorney-switch" aria-checked="true" aria-label="${escapeHTML(name)}"></button>`}
                    </div>
                </div>
            `);
        }

        let top = '';
        if (id === 'compute') top = `<p class="joorney-help">${escapeHTML(t('optionsAmbient_computedHelp'))}</p>`;
        if (id === 'season') top = hemisphereHTML(ambientHemisphere);
        // One by one for the seasons only: the festive ambients have #joorney-ambient-all
        const links = `
            <span class="joorney-amb-sublinks">
                <button type="button" class="joorney-link-btn ambient-category-all-toggle">${escapeHTML(t('optionsAmbient_all'))}</button>
                <button type="button" class="joorney-link-btn ambient-category-none-toggle">${escapeHTML(t('optionsAmbient_none'))}</button>
            </span>`;
        container.appendChild(
            stringToHTML(`
            <section class="joorney-amb-fold" data-ambient-category-id="${id}" aria-labelledby="joorney-amb-title-${id}">
                <div class="joorney-amb-foldhead">
                    <button type="button" class="joorney-disclosure" aria-expanded="false" aria-controls="joorney-amb-body-${id}">
                        ${iconHTML('chevron_right')}
                        <b id="joorney-amb-title-${id}">${escapeHTML(ambientName(category))}</b>
                        <small></small>
                    </button>
                    ${id === 'season' ? links : ''}
                </div>
                <div class="joorney-amb-body" id="joorney-amb-body-${id}" hidden>${top}${rows.join('')}</div>
            </section>
            `)
        );
    }

    for (const el of container.getElementsByClassName('joorney-disclosure')) {
        el.onclick = toggleFold;
    }
    for (const el of container.getElementsByClassName('joorney-play-ambient')) {
        el.onclick = playAmbient;
    }
    for (const el of container.getElementsByClassName('ambient-category-all-toggle')) {
        el.onclick = (e) => onSwitchCategory(e, true);
    }
    for (const el of container.getElementsByClassName('ambient-category-none-toggle')) {
        el.onclick = (e) => onSwitchCategory(e, false);
    }
    document.getElementById('joorney-ambient-hemisphere').onchange = onSwitchHemisphere;
    for (const select of container.querySelectorAll('[data-ambient-id] .joorney-amb-mode')) {
        select.onchange = () => saveModes([select.closest('[data-ambient-id]').dataset.ambientId], select.value);
    }
    document.getElementById('joorney-ambient-all').onchange = (event) =>
        saveModes(festiveIds(), event.currentTarget.value);
    reducedMotion.onchange = showModes;

    updateAmbientState(ambientStatus);
    showToday();
}

async function getTodayID() {
    return (await ambientManager.getAmbientForDate(new Date())).id;
}

// The effect of today changes with the switches: the first enabled one plays
async function refreshToday() {
    todayID = await getTodayID();
    showToday();
}

function showToday() {
    for (const item of document.querySelectorAll('#joorney-ambient-list [data-ambient-id]')) {
        const { ambientId, ambientDate } = item.dataset;
        item.querySelector('.joorney-opt-help').textContent =
            ambientId === todayID ? `${ambientDate}. ${t('optionsAmbient_activeToday')}` : ambientDate;
    }
    updateCounts();
}

async function onSwitchHemisphere(event) {
    const ambientHemisphere = event.currentTarget.value;
    await enqueue(async () => {
        await StorageSync.set({ ambientHemisphere });
        for (const season of ambients.season.ambients) {
            const item = document.querySelector(`#joorney-ambient-list [data-ambient-id="${season.id}"]`);
            if (item) item.dataset.ambientDate = seasonMonths(season, ambientHemisphere);
        }
        await refreshToday();
    });
}

function toggleFold(event) {
    const button = event.currentTarget;
    const open = button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', `${open}`);
    document.getElementById(button.getAttribute('aria-controls')).hidden = !open;
    updateCounts();
}

function updateAmbientState(ambientStatus) {
    const container = document.getElementById('joorney-ambient-list');
    if (!container) return;
    savedModes = {};
    for (const item of container.querySelectorAll('[data-ambient-id]')) {
        const ambient = ambientsData[item.dataset.ambientId];
        if (isFestive(ambient)) {
            savedModes[ambient.id] = ambientMode(ambientStatus, ambient);
            continue;
        }
        const toggle = item.querySelector('[role="switch"]');
        toggle.setAttribute('aria-checked', ambientManager.isEnable(ambientStatus, ambient) ? 'true' : 'false');
        toggle.onclick = onSwitch;
    }
    showModes();
    updateCounts();
}

// The mode saved is kept with reduced motion: it is synced, and the other computers of the user may allow motion
function showModes() {
    const isReduced = reducedMotion.matches;
    const shown = (mode) => (isReduced && MOVING_MODES.includes(mode) ? 'still' : mode);
    for (const [id, mode] of Object.entries(savedModes)) {
        document.querySelector(`[data-ambient-id="${id}"] .joorney-amb-mode`).value = shown(mode);
    }
    // The mode that would change nothing if it was chosen for all
    const common = MODES.find(({ id: mode }) =>
        Object.entries(savedModes).every(([id, saved]) => shown(modeOf(id, mode)) === shown(saved))
    );
    document.getElementById('joorney-ambient-all').value = common ? shown(common.id) : '';
    document.getElementById('joorney-ambient-reduced').hidden = !isReduced;
    for (const option of document.querySelectorAll('#joorney-ambient-list .joorney-amb-mode option')) {
        if (MOVING_MODES.includes(option.value)) option.disabled = isReduced;
    }
}

// Also those without a row (isDevSetting): all disabled means no effect at all
function festiveIds() {
    const all = Object.values(ambients).flatMap((category) => category.ambients);
    return all.filter(isFestive).map(({ id }) => id);
}

// The one an ambient gets when this mode is chosen for it: it may not have it
function modeOf(id, mode) {
    return ambientMode({ [id]: savedMode(mode) }, ambientsData[id]);
}

async function saveModes(ids, mode) {
    for (const id of ids) if (id in savedModes) savedModes[id] = modeOf(id, mode);
    showModes();
    updateCounts();
    await enqueue(async () => {
        const { ambientStatus } = await StorageSync.get({ ambientStatus: {} });
        for (const id of ids) ambientStatus[id] = savedMode(mode);
        await StorageSync.set({ ambientStatus });
        await refreshToday();
    });
}

function isOn(item) {
    const mode = savedModes[item.dataset.ambientId];
    return mode ? mode !== 'off' : item.querySelector('[role="switch"]').getAttribute('aria-checked') === 'true';
}

// '5 of 6 on', and on a folded line the effect that plays today
function updateCounts() {
    for (const group of document.getElementsByClassName('joorney-amb-fold')) {
        const items = [...group.querySelectorAll('[data-ambient-id]')];
        const on = items.filter(isOn);
        const counts = [`${on.length}`, `${items.length}`];
        let text = on.length > 1 ? t('optionsAmbient_count', ...counts) : t('optionsAmbient_countOne', ...counts);
        const folded = group.querySelector('.joorney-disclosure').getAttribute('aria-expanded') !== 'true';
        const today = folded && on.find((item) => item.dataset.ambientId === todayID);
        if (today) text = `${text}. ${t('optionsAmbient_playsToday', today.dataset.ambientName)}`;
        group.querySelector('.joorney-disclosure small').textContent = text;
    }
}

async function onSwitchCategory(event, enable) {
    const dataElement = event.currentTarget.closest('[data-ambient-category-id]');
    const ambientsList = ambients[dataElement.dataset.ambientCategoryId].ambients ?? [];
    if (ambientsList.length === 0) return;

    await enqueue(async () => {
        const { ambientStatus } = await StorageSync.get({ ambientStatus: {} });
        for (const a of ambientsList) {
            ambientStatus[a.id] = enable;
        }
        await StorageSync.set({ ambientStatus });
        updateAmbientState(ambientStatus);
        await refreshToday();
    });
}

async function onSwitch(event) {
    const toggle = event.currentTarget;
    const next = toggle.getAttribute('aria-checked') !== 'true';
    toggle.setAttribute('aria-checked', next ? 'true' : 'false');
    updateCounts();
    const ambientID = toggle.closest('[data-ambient-id]').dataset.ambientId;
    // Two quick clicks would both read the same ambientStatus: the second write would drop the first
    await enqueue(async () => {
        const { ambientStatus } = await StorageSync.get({ ambientStatus: {} });
        ambientStatus[ambientID] = next;
        await StorageSync.set({ ambientStatus });
        await refreshToday();
    });
}

//#region Fullscreen stage
let stageOpener;

function onStageKeyDown(event) {
    if (event.key === 'Escape') {
        event.preventDefault();
        playTimeout?.trigger();
        return;
    }
    if (event.key !== 'Tab') return;
    // Light focus trap: the slider and Stop are the only focusables of the stage
    const stage = document.getElementById('joorney-ambient-stage');
    const focusables = Array.from(stage.querySelectorAll('input, button'));
    const index = focusables.indexOf(document.activeElement);
    const next = event.shiftKey ? index - 1 : index + 1;
    event.preventDefault();
    focusables.at(next % focusables.length).focus();
}

let stageHideTimer;
const STAGE_FADE_FALLBACK = 250;
// Time to look at the still design, at the end of the show
const STILL_PREVIEW = 3000;

// Before the ambient loads: the canvas is sized from its bounding rect, it must be visible by then
function openStage(opener) {
    const stage = document.getElementById('joorney-ambient-stage');
    stageOpener = opener;
    const slider = stage.querySelector('.slider');
    slider.value = 50;
    slider.dispatchEvent(new Event('input'));
    clearTimeout(stageHideTimer);
    stage.hidden = false;
    // Two frames so the browser paints the hidden state first, otherwise there is nothing to transition from
    requestAnimationFrame(() => requestAnimationFrame(() => stage.classList.add('is-open')));
    document.body.classList.add('joorney-modal-open');
    document.addEventListener('keydown', onStageKeyDown);
    document.getElementById('joorney-ambient-stop').focus();
}

// The body class is shared with the info modal: only undo what openStage did
function closeStage(restoreFocus = true, immediate = false) {
    if (!stageOpener) return;
    document.removeEventListener('keydown', onStageKeyDown);
    document.body.classList.remove('joorney-modal-open');
    const stage = document.getElementById('joorney-ambient-stage');
    clearTimeout(stageHideTimer);
    if (stage) {
        stage.classList.remove('is-open');
        const hide = () => {
            stage.removeEventListener('transitionend', onEnd);
            clearTimeout(stageHideTimer);
            stage.hidden = true;
        };
        const onEnd = (event) => {
            // A re-open during the fade leaves this listener behind: it must not hide the reopened stage
            if (event.target === stage && event.propertyName === 'opacity' && !stage.classList.contains('is-open'))
                hide();
        };
        if (immediate) {
            hide();
        } else {
            stage.addEventListener('transitionend', onEnd);
            // transitionend never fires with reduced motion or if the tab is in the background
            stageHideTimer = setTimeout(hide, STAGE_FADE_FALLBACK);
        }
    }
    if (restoreFocus && stageOpener.isConnected) stageOpener.focus();
    stageOpener = undefined;
}
//#endregion

// One preview at a time, in the fullscreen stage: it covers the rows until Stop, Escape or the end of the ambient
async function playAmbient(event) {
    const button = event.currentTarget;
    const dataElement = button.closest('[data-ambient-id]');
    const ambient = ambientsData[dataElement.dataset.ambientId];
    if (!ambient) return;

    playTimeout?.clear();
    const { create, place } = FESTIVE_SCENES[ambient.id] ?? {};
    const scene = create?.(previewData(ambient, new Date(), await getAmbientStamps()));

    document.getElementById('joorney-playing-ambient-info').textContent = dataElement.dataset.ambientName;
    document
        .getElementById('joorney-ambient-stage')
        .classList.toggle('is-behind', place === 'behind' || !isFestive(ambient));
    openStage(button);
    const isStill = savedModes[ambient.id] === 'still';
    if (scene) festiveStage.play({ ...scene, stillFrom: 0 }, place, isStill);
    else playSeason(ambient);

    let duration = scene ? scene.duration * 1000 : seasonDuration(ambient);
    if (scene && (isStill || reducedMotion.matches)) duration = 0;
    playTimeout = setCancellableTimeout(stopAmbient, duration + (scene ? STILL_PREVIEW : 1000));
}

function playSeason(season) {
    // A new one each time: it sizes the canvas once, and the festive ambients change that size
    ambientLoader = new AmbientLoader(new Confetti(document.getElementById('previewAmbient')));
    ambientLoader.load(season);
}

function stopAmbient() {
    playTimeout = undefined;
    ambientLoader?.stop();
    festiveStage.stop();
    closeStage();
}

// The screenshot behind the preview covers the stage from its top center: where its apps are
const SCREENSHOT = { width: 1903, height: 860, left: 526, right: 1377 };
function previewApps({ width, height }) {
    const scale = Math.max(width / SCREENSHOT.width, height / SCREENSHOT.height);
    const left = (width - SCREENSHOT.width * scale) / 2;
    return { left: left + SCREENSHOT.left * scale, right: left + SCREENSHOT.right * scale };
}

function setupSlider() {
    const slider = document.querySelector('.images-comparison .slider');
    const leftImageElement = document.querySelector('.images-comparison .left-image');
    const sliderLineElement = document.querySelector('.images-comparison .slider-line');
    const sliderIconElement = document.querySelector('.images-comparison .slider-icon');

    slider.addEventListener('input', (e) => {
        const sliderValue = `${e.target.value}%`;

        leftImageElement.style.clipPath = `inset(0 ${100 - e.target.value}% 0 0)`;
        sliderLineElement.style.left = sliderValue;
        sliderIconElement.style.left = sliderValue;
    });
}
