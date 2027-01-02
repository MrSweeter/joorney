import { getAmbientDates, setAmbientDates } from '../../api/local.js';
import { StorageSync } from '../../utils/browser.js';
import { ambientMode, ambients, isFestive } from './ambient.js';
import configuration from './configuration.js';

const COUNTDOWN_ID = 'new-year-evt';

export default class AmbientManager {
    static async computeEvents() {
        const ambient_dates = {};

        for (const c of ambients.compute.ambients) {
            const dates = await c.computeDates();
            if (!dates) continue;
            ambient_dates[c.id] = {
                date_from: dates.event_date_from,
                date_to: dates.event_date_to,
                name: dates.event_name,
                event_id: dates.event_id,
            };
        }

        await setAmbientDates(ambient_dates);
    }

    async getAmbientForDate(date) {
        const { ambientStatus, ambientHemisphere } = await StorageSync.get({
            ambientStatus: {},
            ambientHemisphere: configuration.defaultSettings.ambientHemisphere,
        });

        // By priority. Seasons last: there is always one, it would hide the others
        const candidates = [
            await this.getComputedEventForDate(date),
            this.getEventAmbientForDate(date),
            this.getYearlyAmbientForDate(date),
            await this.getWeatherAmbientForDate(date),
            this.getSeasonAmbientForDate(date, ambientHemisphere),
        ];
        return candidates.find((ambient) => ambient && this.isEnable(ambientStatus, ambient)) ?? false;
    }

    getEventForDate(date, events) {
        let from;
        let to;

        for (const event of events) {
            if (event.date_from && event.date_to) {
                from = new Date(event.date_from);
                to = new Date(event.date_to);
                if (this.isDateBetween(date, from, to)) return event;
                continue;
            }
            if (event.date) {
                from = new Date(event.date);
                if (this.isSameDay(date, from)) return event;
            }
        }

        return undefined;
    }

    getEventAmbientForDate(date) {
        const activeAmbients = ambients.event.ambients;
        return this.getEventForDate(date, activeAmbients);
    }

    async getComputedEventForDate(date) {
        const computes = ambients.compute.ambients;
        const ambient_dates = await getAmbientDates();
        for (const c of computes) {
            const dates = ambient_dates[c.id];
            if (dates) Object.assign(c, dates);
        }
        return this.getEventForDate(date, computes);
    }

    getYearlyAmbientForDate(date) {
        const mm = date.getMonth() + 1; // Months start at 0!
        const dd = date.getDate();

        return ambients.yearly.ambients.find((a) => a.day === dd && a.month === mm);
    }

    getSeasonAmbientForDate(date, hemisphere) {
        const month = date.getMonth() + 1; // Months start at 0!
        return ambients.season.ambients.find((a) => a.months[hemisphere]?.includes(month));
    }

    async isWinter(date) {
        const { ambientHemisphere } = await StorageSync.get({
            ambientHemisphere: configuration.defaultSettings.ambientHemisphere,
        });
        return this.getSeasonAmbientForDate(date, ambientHemisphere)?.id === 'winter-ssn';
    }

    async getWeatherAmbientForDate(_date) {
        return undefined;
    }

    isDateBetween(targetDate, startDate, endDate) {
        return targetDate >= startDate && targetDate <= endDate;
    }

    isSameDay(date1, date2) {
        // return date1.toDateString() === date2.toDateString();
        return (
            date1.getFullYear() === date2.getFullYear() &&
            date1.getMonth() === date2.getMonth() &&
            date1.getDate() === date2.getDate()
        );
    }

    /** When another ambient can play on a home menu left open: the next day, or at the start of the countdown */
    async getNextChange(date, ambient) {
        // The countdown ends on the next day, with the new year: nothing to change before the day after
        const nextDay = new Date(ambient?.id === COUNTDOWN_ID ? ambient.date_to : date);
        nextDay.setHours(24, 0, 0, 0);
        const { ambientStatus } = await StorageSync.get({ ambientStatus: {} });
        const countdown = ambients.event.ambients.find(({ id }) => id === COUNTDOWN_ID);
        const start = new Date(countdown.date_from);
        const isNext = start > date && start < nextDay && this.isEnable(ambientStatus, countdown);
        return isNext ? start : nextDay;
    }

    isEnable(ambientStatus, ambient) {
        if (isFestive(ambient)) return ambientMode(ambientStatus, ambient) !== 'off';
        return ambientStatus[ambient.id] ?? ambient.defaultEnabled ?? true;
    }
}
