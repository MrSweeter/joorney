import { Console } from '../utils/browser.js';
import { getSunSchedule, setSunSchedule } from './local.js';

// "08:16:04" (time_format=24) -> minutes since midnight
function parseTime24h(timeStr) {
    const match = /^(\d{1,2}):(\d{2})/.exec(`${timeStr ?? ''}`.trim());
    if (!match) return undefined;
    return Number.parseInt(match[1], 10) * 60 + Number.parseInt(match[2], 10);
}

// sunrise and sunset are null on polar days: sun_status tells polar night from midnight sun
function parseSunTimes(results) {
    switch (results?.sun_status) {
        case 'polar_night':
            return { sunrise: 0, sunset: 0 };
        case 'midnight_sun':
            return { sunrise: 0, sunset: 24 * 60 };
    }
    const sunrise = parseTime24h(results?.sunrise);
    const sunset = parseTime24h(results?.sunset);
    if (sunrise === undefined || sunset === undefined) return undefined;
    return { sunrise, sunset };
}

// The browser's clock is what the times are compared with (themeSwitch background)
function getBrowserTimezone() {
    try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
    } catch {
        return '';
    }
}

function getToday() {
    const today = new Date();
    return `${today.getMonth() + 1}-${today.getDate()}-${today.getFullYear()}`;
}

/**
 * The times of today already asked for this place. Sends nothing: the coordinates leave the computer only for an Odoo
 * page, at most once a day (PRIVACY.md).
 */
export async function getKnownSunRiseSunSet(latitude, longitude) {
    const cached = await getSunSchedule();
    // 0 is a valid time (midnight, polar days), so test for presence rather than truthiness
    const isKnown =
        cached.joorney_sunrise !== undefined &&
        cached.joorney_sunset !== undefined &&
        cached.joorney_date === getToday() &&
        cached.joorney_latitude === latitude &&
        cached.joorney_longitude === longitude &&
        cached.joorney_timezone === getBrowserTimezone();
    return isKnown ? cached : undefined;
}

export async function getSunRiseSunSet(latitude, longitude) {
    const known = await getKnownSunRiseSunSet(latitude, longitude);
    if (known) return known;

    const today = getToday();
    const timezone = getBrowserTimezone();
    try {
        // Without timezone, the times are local to the coordinates. "auto" is refused (INVALID_TZID): leave it out
        const params = new URLSearchParams({ lat: latitude, lng: longitude, time_format: 24 });
        if (timezone) params.set('timezone', timezone);
        const response = await fetch(`https://api.sunrisesunset.io/json?${params}`);
        if (!response.ok) throw new Error(`HTTP ${response.status} while fetching sunrise/sunset`);

        const json = await response.json();
        if (json.status !== 'OK') throw new Error(`${json.status} while fetching sunrise/sunset`);

        const times = parseSunTimes(json.results);
        if (!times) return undefined;

        const data = {
            joorney_sunrise: times.sunrise,
            joorney_sunset: times.sunset,
            joorney_date: today,
            joorney_latitude: latitude,
            joorney_longitude: longitude,
            joorney_timezone: timezone,
        };

        await setSunSchedule(data);
        return data;
    } catch (err) {
        Console.warn(err);
        return undefined;
    }
}
