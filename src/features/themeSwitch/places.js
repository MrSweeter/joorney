import { escapeHTML } from '../../html_generator.js';
import { t } from '../../utils/i18n.js';

// City-level coordinates: enough for sunrise and sunset. Picking one only fills themeSwitchLocationLatitude/Longitude
export const PLACES = [
    { name: 'Grand-Rosière (HQ)', latitude: 50.6383, longitude: 4.8669 },
    { name: 'Louvain-la-Neuve', latitude: 50.6681, longitude: 4.6118 },
    { name: 'Brussels', latitude: 50.8503, longitude: 4.3517 },
    { name: 'Antwerp', latitude: 51.2194, longitude: 4.4025 },
    { name: 'Luxembourg', latitude: 49.6116, longitude: 6.1319 },
    { name: 'Paris', latitude: 48.8566, longitude: 2.3522 },
    { name: 'London', latitude: 51.5074, longitude: -0.1278 },
    { name: 'Düsseldorf', latitude: 51.2277, longitude: 6.7735 },
    { name: 'San Francisco', latitude: 37.7749, longitude: -122.4194 },
    { name: 'New York', latitude: 40.7128, longitude: -74.006 },
    { name: 'Buffalo', latitude: 42.8864, longitude: -78.8784 },
    { name: 'Mexico City', latitude: 19.4326, longitude: -99.1332 },
    { name: 'São Paulo', latitude: -23.5505, longitude: -46.6333 },
    { name: 'Dubai', latitude: 25.2048, longitude: 55.2708 },
    { name: 'Gandhinagar', latitude: 23.2156, longitude: 72.6369 },
    { name: 'Hong Kong', latitude: 22.3193, longitude: 114.1694 },
    { name: 'Jakarta', latitude: -6.2088, longitude: 106.8456 },
    { name: 'Sydney', latitude: -33.8688, longitude: 151.2093 },
];

export function getPlace(name) {
    return PLACES.find((place) => place.name === name);
}

export function findPlace(latitude, longitude) {
    return PLACES.find((place) => place.latitude === latitude && place.longitude === longitude);
}

export function placeOptionsHTML(customLabel) {
    const places = PLACES.map(
        (place) => `<option value="${escapeHTML(place.name)}">${escapeHTML(place.name)}</option>`
    ).join('');
    return `
        <option value="">${escapeHTML(customLabel)}</option>
        <optgroup label="${escapeHTML(t('optionsThemeSwitch_placesOdoo'))}">${places}</optgroup>
    `;
}
