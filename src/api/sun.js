import { Console } from '../utils/browser.js';
import { getSunSchedule, setSunSchedule } from './local.js';

// "7:12:34 AM" -> minutes since midnight
function parseTime12h(timeStr) {
    const match = /^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)$/i.exec(`${timeStr ?? ''}`.trim());
    if (!match) return undefined;
    const hours = Number.parseInt(match[1], 10) % 12;
    const minutes = Number.parseInt(match[2], 10);
    const isPM = match[3].toUpperCase() === 'PM';
    return (hours + (isPM ? 12 : 0)) * 60 + minutes;
}

// The browser's clock is what the times are compared with (themeSwitch background)
function getBrowserTimezone() {
    try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
    } catch {
        return '';
    }
}

export async function getSunRiseSunSet(latitude, longitude) {
    let today = new Date();
    today = `${today.getMonth() + 1}-${today.getDate()}-${today.getFullYear()}`;
    const timezone = getBrowserTimezone();
    const cached = await getSunSchedule();

    // 0 is a valid time (midnight, polar days), so test for presence rather than truthiness
    if (
        cached.joorney_sunrise !== undefined &&
        cached.joorney_sunset !== undefined &&
        cached.joorney_date === today &&
        cached.joorney_latitude === latitude &&
        cached.joorney_longitude === longitude &&
        cached.joorney_timezone === timezone
    ) {
        return cached;
    }

    try {
        // Without timezone, the times are local to the coordinates. "auto" is refused (INVALID_TZID): leave it out
        const params = new URLSearchParams({ lat: latitude, lng: longitude });
        if (timezone) params.set('timezone', timezone);
        const response = await fetch(`https://api.sunrisesunset.io/json?${params}`);
        if (!response.ok) throw new Error(`HTTP ${response.status} while fetching sunrise/sunset`);

        const json = await response.json();

        // null during polar day/night
        const sunrise = parseTime12h(json.results?.sunrise);
        const sunset = parseTime12h(json.results?.sunset);
        if (sunrise === undefined || sunset === undefined) return undefined;

        const data = {
            joorney_sunrise: sunrise,
            joorney_sunset: sunset,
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
