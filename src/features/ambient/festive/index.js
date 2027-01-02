import { aquarium, lanterns } from './days.js';
import { balloons, passport, stageLights } from './odoo.js';
import { champagne, countdown, yearInGold } from './year.js';

/**
 * Scene of each festive ambient, by id (ambient.js). Not in ambient.js: the background reads it too, and never draws.
 * - create(data): { duration, draw(context, seconds, size), stillFrom }. The still design is the last frame, so that the
 *   show can't jump to it. stillFrom: seconds before there is one.
 * - place: 'beside' the apps, 'behind' their icons, or 'over' them.
 */
export const FESTIVE_SCENES = {
    'odoo-experience-oxp-cpt': { create: stageLights, place: 'beside' },
    'future-odoo-experience-cpt': { create: passport, place: 'beside' },
    'odoo-birthday-evt': { create: balloons, place: 'beside' },
    'new-year-evt': { create: countdown, place: 'over' },
    'new-year-yly': { create: yearInGold, place: 'beside' },
    'aprilfool-yly': { create: aquarium, place: 'behind' },
    'halloween-yly': { create: lanterns, place: 'beside' },
    'new-year-eve-yly': { create: champagne, place: 'beside' },
};
