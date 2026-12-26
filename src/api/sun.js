import { Console } from '../utils/browser.js';
import { roundCoordinate } from '../utils/util.js';
import { getSunSchedule, setSunSchedule } from './local.js';

// About 1 km: moves the sun times by a few seconds at most
export const LOCATION_DECIMALS = 2;

const FULL_DAY_SECONDS = 24 * 60 * 60;

// "2026-11-28T08:18" -> minutes since midnight
function parseIsoMinutes(isoStr) {
    const match = /T(\d{2}):(\d{2})/.exec(`${isoStr ?? ''}`);
    if (!match) return undefined;
    return Number.parseInt(match[1], 10) * 60 + Number.parseInt(match[2], 10);
}

// Open-Meteo returns sunrise = sunset = 00:00 on polar days: daylight_duration tells polar night from midnight sun
function parseSunTimes(daily) {
    const sunrise = parseIsoMinutes(daily?.sunrise?.[0]);
    const sunset = parseIsoMinutes(daily?.sunset?.[0]);
    const daylight = daily?.daylight_duration?.[0];
    if (daylight === 0) return { sunrise: 0, sunset: 0 };
    if (daylight >= FULL_DAY_SECONDS) return { sunrise: 0, sunset: 24 * 60 };
    if (sunrise === undefined || sunset === undefined || sunrise === sunset) return undefined;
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
        // "auto" gives times local to the coordinates: only a fallback when the browser timezone is unknown
        const params = new URLSearchParams({
            latitude: roundCoordinate(latitude, LOCATION_DECIMALS),
            longitude: roundCoordinate(longitude, LOCATION_DECIMALS),
            daily: 'sunrise,sunset,daylight_duration',
            timezone: timezone || 'auto',
            forecast_days: 1,
        });
        const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
        if (!response.ok) throw new Error(`HTTP ${response.status} while fetching sunrise/sunset`);

        const json = await response.json();
        const times = parseSunTimes(json.daily);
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
