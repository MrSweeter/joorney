import { searchPlaces } from '../../api/geocoding.js';
import { LOCATION_DECIMALS } from '../../api/sun.js';
import OptionCustomizationFeature from '../../generic/option_customization.js';
import { Console, getUserLocation, StorageSync } from '../../utils/browser.js';
import { getLanguage, t } from '../../utils/i18n.js';
import { roundCoordinate } from '../../utils/util.js';
import configuration from './configuration.js';
import { findPlace, PLACES } from './places.js';

const SEARCH_DELAY_MS = 300;
const SEARCH_MIN_LENGTH = 2;

const PLACE_INPUT_ID = 'joorney_theme_switch_place';
const PLACE_LIST_ID = 'joorney_theme_switch_place_list';

const COORDINATE_FIELDS = [
    { id: 'joorney_theme_switch_latitude', key: 'themeSwitchLocationLatitude', coord: 'latitude', limit: 90 },
    { id: 'joorney_theme_switch_longitude', key: 'themeSwitchLocationLongitude', coord: 'longitude', limit: 180 },
];

function parseCoordinate(text, limit) {
    const normalized = String(text ?? '')
        .trim()
        .replace(',', '.');
    if (!normalized) return undefined;
    const value = Number(normalized);
    return Number.isFinite(value) && Math.abs(value) <= limit ? value : undefined;
}

// "liege" finds "Liège", "sao" finds "São Paulo"
function normalizeName(text) {
    return text
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .toLowerCase();
}

export default class ThemeSwitchOptionCustomizationFeature extends OptionCustomizationFeature {
    constructor() {
        super(configuration);
        this.updateLocation = this.updateLocation.bind(this);
        this.placeName = '';
        this.placeOptions = [];
        this.placeActiveIndex = -1;
        this.searchResults = [];
        this.searchTimer = undefined;
        this.closeTimer = undefined;
        this.searchController = undefined;
    }

    async load() {
        await super.load();
        const configuration = await StorageSync.get(this.configuration.defaultSettings);

        this.renderMode(configuration.themeSwitchMode);
        for (const tile of document.querySelectorAll('.joorney-ts-opts [data-mode]')) {
            tile.onclick = async () => {
                const themeSwitchMode = tile.dataset.mode;
                this.renderMode(themeSwitchMode);
                await StorageSync.set({ themeSwitchMode });
            };
        }

        for (const { id, key, limit } of COORDINATE_FIELDS) {
            const input = document.getElementById(id);
            input.value = configuration[key];
            input.setAttribute('aria-invalid', 'false');
            input.onchange = async () => {
                const value = parseCoordinate(input.value, limit);
                input.setAttribute('aria-invalid', String(value === undefined));
                if (value !== undefined) await StorageSync.set({ [key]: value, themeSwitchLocationName: '' });
            };
        }

        const officeName = findPlace(
            configuration.themeSwitchLocationLatitude,
            configuration.themeSwitchLocationLongitude
        )?.name;
        this.renderPlace(configuration.themeSwitchLocationName || officeName || '');
        this.setupPlaceField();

        const getLocationElement = document.getElementById('joorney_theme_switch_get_location_button');
        getLocationElement.onclick = this.updateLocation;

        const darkStartTime = document.getElementById('joorney_theme_switch_dark_start');
        darkStartTime.value = configuration.themeSwitchDarkStartTime;
        darkStartTime.onchange = async (e) => await StorageSync.set({ themeSwitchDarkStartTime: e.target.value });

        const darkStopTime = document.getElementById('joorney_theme_switch_dark_stop');
        darkStopTime.value = configuration.themeSwitchDarkStopTime;
        darkStopTime.onchange = async (e) => await StorageSync.set({ themeSwitchDarkStopTime: e.target.value });
    }

    //#region Place field
    setupPlaceField() {
        const input = document.getElementById(PLACE_INPUT_ID);
        const list = document.getElementById(PLACE_LIST_ID);
        input.placeholder = t('optionsThemeSwitch_placeCustom');

        input.onfocus = () => {
            clearTimeout(this.closeTimer);
            this.openPlaceList();
        };
        // After Escape or a pick the focus stays, so focus alone does not reopen the list
        input.onclick = () => {
            if (list.hidden) this.openPlaceList();
        };
        input.oninput = () => {
            // Results of the previous text: Enter would pick one of them
            this.stopSearch();
            this.renderPlaceList(input.value);
            this.searchTimer = setTimeout(() => this.search(input.value), SEARCH_DELAY_MS);
        };
        input.onkeydown = (event) => this.onPlaceKeydown(event);
        // Delayed so a click on an option lands before the list closes
        input.onblur = () => {
            this.closeTimer = setTimeout(() => this.closePlaceList(), 150);
        };
        // mousedown would blur the input first
        list.onmousedown = (event) => event.preventDefault();
        list.onclick = (event) => {
            const option = event.target.closest('[role="option"]');
            if (option) this.pickPlace(Number(option.dataset.index));
        };
    }

    openPlaceList() {
        const input = document.getElementById(PLACE_INPUT_ID);
        input.placeholder = t('optionsThemeSwitch_searchPlaceholder');
        // Selected so typing replaces the current place, while the list starts with every office
        input.select();
        this.searchResults = [];
        this.renderPlaceList('');
    }

    stopSearch() {
        clearTimeout(this.searchTimer);
        this.searchController?.abort();
        this.searchResults = [];
    }

    closePlaceList() {
        this.stopSearch();
        this.placeOptions = [];
        this.placeActiveIndex = -1;

        const input = document.getElementById(PLACE_INPUT_ID);
        // Another page was opened meanwhile
        if (!input) return;
        const list = document.getElementById(PLACE_LIST_ID);
        list.replaceChildren();
        list.hidden = true;
        input.setAttribute('aria-expanded', 'false');
        input.removeAttribute('aria-activedescendant');
        input.placeholder = t('optionsThemeSwitch_placeCustom');
        input.value = this.placeName;
        this.setSearchStatus('');
    }

    async search(text) {
        this.searchController?.abort();
        const query = text.trim();
        if (query.length < SEARCH_MIN_LENGTH) {
            this.searchResults = [];
            this.renderPlaceList(text);
            this.setSearchStatus('');
            return;
        }

        const controller = new AbortController();
        this.searchController = controller;
        this.setSearchStatus(t('optionsThemeSwitch_searchLoading'));
        try {
            const results = await searchPlaces(query, getLanguage().split('_')[0], controller.signal);
            if (controller.signal.aborted) return;
            this.searchResults = results;
            this.renderPlaceList(text);
            this.setSearchStatus(this.placeOptions.length ? '' : t('optionsThemeSwitch_searchNoResult'));
        } catch (err) {
            if (err.name === 'AbortError') return;
            Console.warn(err);
            this.searchResults = [];
            this.renderPlaceList(text);
            this.setSearchStatus(t('optionsThemeSwitch_searchError'));
        }
    }

    renderPlaceList(query) {
        const input = document.getElementById(PLACE_INPUT_ID);
        const list = document.getElementById(PLACE_LIST_ID);
        this.placeActiveIndex = -1;

        const needle = normalizeName(query.trim());
        const offices = PLACES.filter((place) => normalizeName(place.name).includes(needle)).map((place) => ({
            label: place.name,
            latitude: place.latitude,
            longitude: place.longitude,
        }));

        // Custom only on an empty query: Enter picks the first option, which must be a match once typing
        const groups = [];
        if (!needle) groups.push({ options: [{ custom: true, label: t('optionsThemeSwitch_placeCustom') }] });
        if (offices.length) groups.push({ label: t('optionsThemeSwitch_placesOdoo'), options: offices });
        if (this.searchResults.length) {
            groups.push({ label: t('optionsThemeSwitch_searchResults'), options: this.searchResults });
        }

        this.placeOptions = [];
        const children = [];
        for (const [groupIndex, group] of groups.entries()) {
            const optionElements = group.options.map((option) => this.placeOptionElement(option));
            if (!group.label) {
                children.push(...optionElements);
                continue;
            }
            const groupElement = document.createElement('li');
            const headerId = `joorney_theme_switch_place_group_${groupIndex}`;
            groupElement.setAttribute('role', 'group');
            groupElement.setAttribute('aria-labelledby', headerId);
            const header = document.createElement('div');
            header.id = headerId;
            header.className = 'joorney-ts-search-group';
            header.textContent = group.label;
            const options = document.createElement('ul');
            options.setAttribute('role', 'none');
            options.className = 'joorney-ts-search-options';
            options.replaceChildren(...optionElements);
            groupElement.replaceChildren(header, options);
            children.push(groupElement);
        }

        list.replaceChildren(...children);
        list.hidden = !this.placeOptions.length;
        input.setAttribute('aria-expanded', String(this.placeOptions.length > 0));
        input.removeAttribute('aria-activedescendant');
    }

    placeOptionElement(option) {
        const index = this.placeOptions.push(option) - 1;
        const element = document.createElement('li');
        element.id = `joorney_theme_switch_place_option_${index}`;
        element.className = 'joorney-ts-search-result';
        element.setAttribute('role', 'option');
        element.setAttribute('aria-selected', 'false');
        element.dataset.index = String(index);
        element.textContent = option.label;
        return element;
    }

    setPlaceActive(index) {
        const input = document.getElementById(PLACE_INPUT_ID);
        const options = document.querySelectorAll(`#${PLACE_LIST_ID} [role="option"]`);
        this.placeActiveIndex = index;
        for (const [i, option] of options.entries()) {
            const active = i === index;
            option.setAttribute('aria-selected', String(active));
            if (active) {
                option.scrollIntoView({ block: 'nearest' });
                input.setAttribute('aria-activedescendant', option.id);
            }
        }
    }

    onPlaceKeydown(event) {
        const count = this.placeOptions.length;
        switch (event.key) {
            case 'ArrowDown':
            case 'ArrowUp': {
                event.preventDefault();
                if (!count) {
                    this.openPlaceList();
                    return;
                }
                const step = event.key === 'ArrowDown' ? 1 : -1;
                this.setPlaceActive((this.placeActiveIndex + step + count) % count);
                break;
            }
            case 'Enter': {
                if (!count) return;
                event.preventDefault();
                this.pickPlace(Math.max(this.placeActiveIndex, 0));
                break;
            }
            case 'Escape': {
                if (!count) return;
                event.preventDefault();
                this.closePlaceList();
                break;
            }
        }
    }

    async pickPlace(index) {
        const option = this.placeOptions[index];
        if (!option) return;

        if (option.custom) {
            this.renderPlace('');
            this.closePlaceList();
            document.getElementById(COORDINATE_FIELDS[0].id).focus();
            await StorageSync.set({ themeSwitchLocationName: '' });
            return;
        }

        this.renderPlace(option.label);
        this.closePlaceList();
        this.fillCoordinates(option);
        await StorageSync.set({
            themeSwitchLocationLatitude: option.latitude,
            themeSwitchLocationLongitude: option.longitude,
            themeSwitchLocationName: option.label,
        });
    }

    setSearchStatus(message) {
        const status = document.getElementById('joorney_theme_switch_search_status');
        // Never hidden: a live region taken out of the layout is not announced when it comes back
        status.textContent = message;
    }
    //#endregion

    renderMode(mode) {
        for (const tile of document.querySelectorAll('.joorney-ts-opts [data-mode]')) {
            const selected = tile.dataset.mode === mode;
            tile.classList.toggle('is-selected', selected);
            tile.setAttribute('aria-pressed', String(selected));
        }
        const hasLocation = mode === 'dynamicLocation';
        const hasTime = mode === 'dynamicTime';
        document.getElementById('joorney-ts-location').hidden = !hasLocation;
        document.getElementById('joorney-ts-time').hidden = !hasTime;
        document.getElementById('joorney-ts-none').hidden = hasLocation || hasTime;
    }

    renderPlace(name) {
        this.placeName = name;
        document.getElementById(PLACE_INPUT_ID).value = name;
        for (const { id } of COORDINATE_FIELDS) {
            document.getElementById(id).readOnly = name !== '';
        }
    }

    fillCoordinates(coords) {
        for (const { id, coord } of COORDINATE_FIELDS) {
            const input = document.getElementById(id);
            input.value = coords[coord];
            input.setAttribute('aria-invalid', 'false');
        }
    }

    async updateLocation() {
        const { latitude, longitude } = await getUserLocation();
        const coords = {
            latitude: roundCoordinate(latitude, LOCATION_DECIMALS),
            longitude: roundCoordinate(longitude, LOCATION_DECIMALS),
        };
        this.renderPlace('');
        this.fillCoordinates(coords);

        await StorageSync.set({
            themeSwitchLocationLatitude: coords.latitude,
            themeSwitchLocationLongitude: coords.longitude,
            themeSwitchLocationName: '',
        });
    }
}
