import { addStamp } from './stamps.js';

// The whole countdown, as on a home menu already open (date_from of the ambient)
const PREVIEW_LEFT = 10;

/**
 * What the scene of an ambient needs to know (FESTIVE_SCENES create)
 * @param {object} ambient - with the dates and the title of its event, when it has one
 * @param {Date} now
 * @param {object[]} stamps - already on the passport
 */
export function festiveData(ambient, now, stamps = []) {
    switch (ambient.id) {
        case 'new-year-evt': {
            const midnight = new Date(ambient.date_from).setHours(24, 0, 0, 0);
            return { left: (midnight - now) / 1000, year: new Date(midnight).getFullYear() };
        }
        case 'new-year-yly':
            return { year: now.getFullYear() };
        case 'future-odoo-experience-cpt': {
            const event = {
                id: ambient.event_id ?? ambient.name,
                name: ambient.name,
                year: new Date(ambient.date_from ?? now).getFullYear(),
            };
            return { stamps: addStamp(stamps, event).map((stamp) => ({ ...stamp, isFresh: stamp.id === event.id })) };
        }
    }
    return {};
}

/** The same, for a preview on any day: the next New Year, a short countdown */
export function previewData(ambient, now, stamps) {
    const isFirstOfJanuary = now.getMonth() === 0 && now.getDate() === 1;
    const nextYear = now.getFullYear() + (isFirstOfJanuary ? 0 : 1);
    switch (ambient.id) {
        case 'new-year-evt':
            return { left: PREVIEW_LEFT, year: nextYear };
        case 'new-year-yly':
            return { year: nextYear };
    }
    return festiveData(ambient, now, stamps);
}
