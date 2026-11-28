import { roundCoordinate } from '../utils/util.js';

// City-level precision, as for the predefined places (src/features/themeSwitch/places.js)
const PLACE_DECIMALS = 4;

/**
 * Search places by name with the Open-Meteo geocoding API (GeoNames data, CC BY 4.0).
 * @returns {Promise<{label: string, latitude: number, longitude: number}[]>}
 */
export async function searchPlaces(query, language, signal) {
    const params = new URLSearchParams({ name: query, count: 8, language: language ?? 'en', format: 'json' });
    const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${params}`, { signal });
    if (!response.ok) throw new Error(`HTTP ${response.status} while searching a place`);

    const json = await response.json();
    // "results" is left out of the response when nothing matches
    return (json.results ?? [])
        .filter((place) => Number.isFinite(place.latitude) && Number.isFinite(place.longitude))
        .map((place) => ({
            label: [place.name, place.admin1, place.country].filter(Boolean).join(', '),
            latitude: roundCoordinate(place.latitude, PLACE_DECIMALS),
            longitude: roundCoordinate(place.longitude, PLACE_DECIMALS),
        }));
}
