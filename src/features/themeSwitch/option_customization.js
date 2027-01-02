import { bindChoices, setChoice } from '../../../options/src/ui/choices.js';
import { getKnownSunRiseSunSet } from '../../api/sun.js';
import OptionCustomizationFeature from '../../generic/option_customization.js';
import { escapeHTML } from '../../html_generator.js';
import { getUserLocation, StorageLocal, StorageSync } from '../../utils/browser.js';
import { t } from '../../utils/i18n.js';
import configuration from './configuration.js';
import { findPlace, getPlace, placeOptionsHTML } from './places.js';
import { settingsBlockHTML } from './settings_block.js';

const COORDINATE_FIELDS = [
    { id: 'joorney_theme_switch_latitude', key: 'themeSwitchLocationLatitude', coord: 'latitude', limit: 90 },
    { id: 'joorney_theme_switch_longitude', key: 'themeSwitchLocationLongitude', coord: 'longitude', limit: 180 },
];
const TIME_FIELDS = [
    { id: 'joorney_theme_switch_dark_start', key: 'themeSwitchDarkStartTime' },
    { id: 'joorney_theme_switch_dark_stop', key: 'themeSwitchDarkStopTime' },
];
const DAY = 24 * 60;
const HOURS_SHOWN = [0, 6, 12, 18, 24];

function parseCoordinate(text, limit) {
    const normalized = String(text ?? '')
        .trim()
        .replace(',', '.');
    if (!normalized) return undefined;
    const value = Number(normalized);
    return Number.isFinite(value) && Math.abs(value) <= limit ? value : undefined;
}

function parseTime(time) {
    const [hours, minutes] = String(time).split(':').map(Number);
    return hours * 60 + minutes;
}

function formatTime(minutes) {
    return [Math.floor(minutes / 60), minutes % 60].map((part) => String(part).padStart(2, '0')).join(':');
}

const percentOfDay = (minutes) => `${((minutes / DAY) * 100).toFixed(2)}%`;

// The dark parts of the day, in minutes. Same rules as background.js: a range can go over midnight, and the sun of a
// polar day sets when the day ends
function getDarkParts(from, to) {
    if (from === to) return [[0, DAY]];
    const parts =
        from < to
            ? [[from, to]]
            : [
                  [0, to],
                  [from, DAY],
              ];
    return parts.filter(([start, stop]) => start < stop);
}

export default class ThemeSwitchOptionCustomizationFeature extends OptionCustomizationFeature {
    constructor() {
        super(configuration);
        this.settings = { ...this.defaultSettings };
        this.updateLocation = this.updateLocation.bind(this);
        this.selectPlace = this.selectPlace.bind(this);
    }

    blockHTML() {
        return settingsBlockHTML();
    }

    async load(container) {
        await super.load(container);
        this.settings = await StorageSync.get(this.defaultSettings);
        this.modes = document.getElementById('joorney_theme_switch_mode');
        // The page was left meanwhile
        if (!this.modes) return;

        bindChoices(this.modes, (themeSwitchMode) => this.save({ themeSwitchMode }));

        for (const { id, key, limit } of COORDINATE_FIELDS) {
            const input = document.getElementById(id);
            input.onchange = async () => {
                const value = parseCoordinate(input.value, limit);
                input.setAttribute('aria-invalid', String(value === undefined));
                if (value !== undefined) await this.save({ [key]: value });
            };
        }

        const placeSelect = document.getElementById('joorney_theme_switch_place');
        placeSelect.innerHTML = placeOptionsHTML(t('optionsThemeSwitch_placeCustom'));
        placeSelect.onchange = this.selectPlace;
        document.getElementById('joorney_theme_switch_get_location_button').onclick = this.updateLocation;

        for (const { id, key } of TIME_FIELDS) {
            document.getElementById(id).onchange = (event) => this.save({ [key]: event.target.value });
        }

        this.renderAll();
        this.follow();
    }

    // Also called by super.load(), before anything is set up
    unload() {
        super.unload();
        clearInterval(this.clock);
        if (this.followStorage) StorageSync.onChanged?.removeListener(this.followStorage);
        if (this.followSun) StorageLocal.onChanged?.removeListener(this.followSun);
        this.followStorage = null;
        this.followSun = null;
    }

    follow() {
        // The popup, or another options tab. What is saved here is already in this.settings
        this.followStorage = (changes) => {
            if (!this.isOnPage()) return;
            const changed = Object.keys(changes).filter(
                (key) =>
                    key in this.defaultSettings &&
                    (changes[key].newValue ?? this.defaultSettings[key]) !== this.settings[key]
            );
            if (!changed.length) return;
            for (const key of changed) this.settings[key] = changes[key].newValue ?? this.defaultSettings[key];
            this.renderAll();
        };
        StorageSync.onChanged?.addListener(this.followStorage);
        // An Odoo page asked the times
        this.followSun = (changes) => {
            const isSun = Object.keys(changes).some((key) => key.startsWith('joorney_'));
            if (isSun && this.isOnPage()) this.renderDay();
        };
        StorageLocal.onChanged?.addListener(this.followSun);
        this.clock = setInterval(() => this.isOnPage() && this.placeNow(), 60_000);
    }

    // The page can be left while load() waits for the storage: unload() then ran before follow()
    isOnPage() {
        if (this.modes.isConnected) return true;
        this.unload();
        return false;
    }

    async save(values) {
        Object.assign(this.settings, values);
        this.renderMode();
        await StorageSync.set(values);
    }

    renderAll() {
        this.fillCoordinates();
        const { themeSwitchLocationLatitude: latitude, themeSwitchLocationLongitude: longitude } = this.settings;
        this.renderPlace(findPlace(latitude, longitude)?.name ?? '');
        for (const { id, key } of TIME_FIELDS) document.getElementById(id).value = this.settings[key];
        this.renderMode();
    }

    renderMode() {
        const mode = this.settings.themeSwitchMode;
        setChoice(this.modes, mode);
        document.getElementById('joorney-ts-location').hidden = mode !== 'dynamicLocation';
        document.getElementById('joorney-ts-time').hidden = mode !== 'dynamicTime';
        this.renderDay();
    }

    renderPlace(name) {
        document.getElementById('joorney_theme_switch_place').value = name;
        for (const { id } of COORDINATE_FIELDS) {
            document.getElementById(id).readOnly = name !== '';
        }
    }

    fillCoordinates() {
        for (const { id, key } of COORDINATE_FIELDS) {
            const input = document.getElementById(id);
            input.value = this.settings[key];
            input.setAttribute('aria-invalid', 'false');
        }
    }

    //#region Day
    async renderDay() {
        const { themeSwitchMode, themeSwitchLocationLatitude, themeSwitchLocationLongitude } = this.settings;
        // The times of another mode or place must not stay while these ones are asked
        if (themeSwitchMode === 'dynamicLocation') document.getElementById('joorney_theme_switch_day').innerHTML = '';
        const day = await this.getDay();
        // Another mode or place was chosen, or the page was left meanwhile
        const isCurrent =
            themeSwitchMode === this.settings.themeSwitchMode &&
            themeSwitchLocationLatitude === this.settings.themeSwitchLocationLatitude &&
            themeSwitchLocationLongitude === this.settings.themeSwitchLocationLongitude;
        const element = document.getElementById('joorney_theme_switch_day');
        if (!element || !isCurrent) return;
        element.innerHTML = this.dayHTML(day);
        this.placeNow();
    }

    placeNow() {
        const today = new Date();
        const now = document.querySelector('#joorney_theme_switch_day i');
        if (now) now.style.left = percentOfDay(today.getHours() * 60 + today.getMinutes());
    }

    /**
     * @returns {Promise<{text: string, parts?: number[][]}>} parts: the dark ones, none when they are not known
     */
    async getDay() {
        const { themeSwitchMode, themeSwitchDarkStartTime, themeSwitchDarkStopTime } = this.settings;
        switch (themeSwitchMode) {
            case 'autoDark':
                return { parts: [[0, DAY]], text: t('optionsThemeSwitch_dayDark') };
            case 'autoLight':
                return { parts: [], text: t('optionsThemeSwitch_dayLight') };
            case 'dynamicTime': {
                const [from, to] = [parseTime(themeSwitchDarkStartTime), parseTime(themeSwitchDarkStopTime)];
                // An emptied field
                if (Number.isNaN(from) || Number.isNaN(to)) return { text: '' };
                return this.describeDay({ from, to, textKey: 'optionsThemeSwitch_dayHours' });
            }
            case 'dynamicLocation': {
                // Never asked from here: each place tried would send its coordinates
                const sun = await getKnownSunRiseSunSet(
                    this.settings.themeSwitchLocationLatitude,
                    this.settings.themeSwitchLocationLongitude
                );
                if (!sun) return { text: t('optionsThemeSwitch_dayLater') };
                return this.describeDay({
                    from: sun.joorney_sunset,
                    to: sun.joorney_sunrise,
                    textKey: 'optionsThemeSwitch_daySun',
                });
            }
            default:
                return { text: t('optionsThemeSwitch_daySystem') };
        }
    }

    describeDay({ from, to, textKey }) {
        const parts = getDarkParts(from, to);
        if (!parts.length) return { parts, text: t('optionsThemeSwitch_dayLight') };
        if (from === to) return { parts, text: t('optionsThemeSwitch_dayDark') };
        return { parts, text: t(textKey, formatTime(from), formatTime(to)) };
    }

    dayHTML({ parts, text }) {
        if (!parts) return text ? `<p class="joorney-help joorney-set-note">${escapeHTML(text)}</p>` : '';
        const partHTML = ([from, to]) =>
            `<span style="left: ${percentOfDay(from)}; width: ${percentOfDay(to - from)}"></span>`;
        return `
            <div class="joorney-ts-day" role="img" aria-label="${escapeHTML(text)}">
                <div>${parts.map(partHTML).join('')}<i></i></div>
                <p>${HOURS_SHOWN.map((hour) => `<small>${hour}:00</small>`).join('')}</p>
            </div>
            <p class="joorney-help">${escapeHTML(text)} ${escapeHTML(t('optionsThemeSwitch_dayNow'))}</p>
        `;
    }
    //#endregion

    async selectPlace(event) {
        const place = getPlace(event.target.value);
        this.renderPlace(place?.name ?? '');
        if (place) await this.saveCoordinates(place);
    }

    async updateLocation() {
        const coords = await getUserLocation();
        this.renderPlace('');
        await this.saveCoordinates(coords);
    }

    async saveCoordinates(coords) {
        const saved = this.save(Object.fromEntries(COORDINATE_FIELDS.map(({ key, coord }) => [key, coords[coord]])));
        this.fillCoordinates();
        await saved;
    }
}
