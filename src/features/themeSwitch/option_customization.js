import { bindChoices, setChoice } from '../../../options/src/ui/choices.js';
import OptionCustomizationFeature from '../../generic/option_customization.js';
import { getUserLocation, StorageSync } from '../../utils/browser.js';
import { t } from '../../utils/i18n.js';
import configuration from './configuration.js';
import { findPlace, getPlace, placeOptionsHTML } from './places.js';

const COORDINATE_FIELDS = [
    { id: 'joorney_theme_switch_latitude', key: 'themeSwitchLocationLatitude', coord: 'latitude', limit: 90 },
    { id: 'joorney_theme_switch_longitude', key: 'themeSwitchLocationLongitude', coord: 'longitude', limit: 180 },
];
const TIME_FIELDS = [
    { id: 'joorney_theme_switch_dark_start', key: 'themeSwitchDarkStartTime' },
    { id: 'joorney_theme_switch_dark_stop', key: 'themeSwitchDarkStopTime' },
];

function parseCoordinate(text, limit) {
    const normalized = String(text ?? '')
        .trim()
        .replace(',', '.');
    if (!normalized) return undefined;
    const value = Number(normalized);
    return Number.isFinite(value) && Math.abs(value) <= limit ? value : undefined;
}

export default class ThemeSwitchOptionCustomizationFeature extends OptionCustomizationFeature {
    constructor() {
        super(configuration);
        this.settings = { ...this.defaultSettings };
        this.updateLocation = this.updateLocation.bind(this);
        this.selectPlace = this.selectPlace.bind(this);
    }

    async load() {
        await super.load();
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
        if (this.followStorage) StorageSync.onChanged?.removeListener(this.followStorage);
        this.followStorage = null;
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
