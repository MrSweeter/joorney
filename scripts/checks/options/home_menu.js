import { getAmbientShowDay, getAmbientStamps } from '../../../src/api/local.js';
import AmbientContentFeature from '../../../src/features/ambient/content.js';
import { Runtime, StorageLocal, StorageSync } from '../../../src/utils/browser.js';

const RealDate = Date;
const realTimeout = globalThis.setTimeout;
const HALLOWEEN = 'halloween-yly';
const COUNTDOWN = 'new-year-evt';
// The dates of the ambients are those of this year
const YEAR = new RealDate().getFullYear();

const pause = (ms) => new Promise((resolve) => realTimeout(resolve, ms));

/** The home menu of Odoo, with a clock, a visibility and a width chosen by the test */
function simulateOdoo() {
    let offset = 0;
    let isHidden = false;
    let isReduced = false;
    globalThis.matchMedia = () => ({ matches: isReduced });
    globalThis.Date = class extends RealDate {
        constructor(...args) {
            if (args.length) super(...args);
            else super(RealDate.now() + offset);
        }
        static now() {
            return RealDate.now() + offset;
        }
    };
    // The features wait seconds, the countdown a minute at a time
    globalThis.setTimeout = (callback, delay, ...args) => realTimeout(callback, Math.min(delay ?? 0, 30), ...args);
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => isHidden });
    Runtime.id ??= 'check';
    document.body.replaceChildren();

    const closeMenu = () => {
        document.querySelector('.o_home_menu')?.remove();
        document.body.classList.remove('o_home_menu_background');
    };
    return {
        setTime: (time) => {
            offset = new RealDate(time) - RealDate.now();
        },
        setHidden: (value) => {
            isHidden = value;
            document.dispatchEvent(new Event('visibilitychange'));
        },
        setReducedMotion: (value) => {
            isReduced = value;
        },
        closeMenu,
        openMenu: (appsWidth = 850) => {
            closeMenu();
            document.body.insertAdjacentHTML(
                'beforeend',
                `<div class="o_home_menu" style="height:800px"><div><div class="o_apps" style="width:${appsWidth}px;height:400px;margin:auto"></div></div></div>`
            );
            document.body.classList.add('o_home_menu_background');
        },
    };
}

const findLayer = (selector = '') => document.querySelector(`.joorney-ambient-layer${selector}`);

async function startFeature() {
    const feature = new AmbientContentFeature();
    feature.versionInfo = { isOdoo: true, version: '20.0' };
    await feature.loadFeature(new URL(location.href));
    return feature;
}

/** When the festive ambients play in Odoo, and when a show counts as seen */
export async function findHomeMenuProblems() {
    const problems = [];
    const check = (test, message) => {
        if (!test) problems.push(message);
    };
    const odoo = simulateOdoo();
    const reset = async (status = {}) => {
        odoo.closeMenu();
        await StorageSync.set({ ambientStatus: status });
        await StorageLocal.set({ ambient_shows: {}, ambient_stamps: [], ambient_dates: {} });
    };
    const isStill = (feature) => feature.stage?.isStill;

    // Once a day, from an app and back
    await reset();
    odoo.setTime(`${YEAR}-10-31T10:00:00`);
    odoo.openMenu();
    let feature = await startFeature();
    check(findLayer() && isStill(feature) === false, 'first opening: no show');
    check((await getAmbientShowDay(HALLOWEEN)) === `${YEAR}-10-31`, 'first opening: the day is not saved');
    odoo.closeMenu();
    await pause(50);
    check(!feature.stage, 'menu closed: the scene still runs');
    odoo.openMenu();
    await pause(100);
    check(isStill(feature) === true, 'second opening: not the still design');
    feature.unload();
    check(!findLayer(), 'unloaded: the canvas stays');

    // In a tab nobody has looked at yet
    await reset();
    odoo.setHidden(true);
    odoo.openMenu();
    feature = await startFeature();
    check(!findLayer() && !(await getAmbientShowDay(HALLOWEEN)), 'hidden tab: the show is used up');
    odoo.setHidden(false);
    await pause(100);
    check(isStill(feature) === false && (await getAmbientShowDay(HALLOWEEN)), 'tab looked at: no show');
    const { stage } = feature;
    odoo.setHidden(true);
    odoo.setHidden(false);
    await pause(100);
    check(feature.stage === stage, 'tab looked at again: the show starts again');
    feature.unload();

    // Without the space for it: neither the show nor the stamp counts
    await reset();
    odoo.openMenu(1100);
    feature = await startFeature();
    check(!(await getAmbientShowDay(HALLOWEEN)), 'narrow window: the show is used up');
    feature.unload();
    const tour = {
        event_id: 7,
        name: 'Odoo Experience on Tour - Lisbon',
        date_from: `${YEAR}-03-10T08:00:00`,
        date_to: `${YEAR}-03-11T18:00:00`,
    };
    odoo.setTime(`${YEAR}-03-10T10:00:00`);
    for (const [appsWidth, count] of [
        [1100, 0],
        [850, 1],
    ]) {
        await reset();
        await StorageLocal.set({ ambient_dates: { 'future-odoo-experience-cpt': tour } });
        odoo.openMenu(appsWidth);
        feature = await startFeature();
        await pause(50);
        const stamps = await getAmbientStamps();
        check(stamps.length === count, `apps of ${appsWidth}px: ${stamps.length} stamp(s) instead of ${count}`);
        feature.unload();
    }

    // Disabled, as saved by the options
    await reset({ [HALLOWEEN]: false });
    odoo.setTime(`${YEAR}-10-31T10:00:00`);
    odoo.openMenu();
    feature = await startFeature();
    check(!findLayer(), 'disabled: something plays');
    feature.unload();

    // A home menu left open the day before, the clock then jumps as after a sleep of the computer
    // Once a day, as chosen for all the effects: the countdown doesn't have this mode
    await reset({ [COUNTDOWN]: 'once' });
    odoo.setTime(`${YEAR}-12-30T18:00:00`);
    odoo.openMenu();
    feature = await startFeature();
    await pause(100);
    check(!findLayer('.is-over'), 'the day before: the countdown plays');
    odoo.setTime(`${YEAR}-12-31T23:59:40`);
    await pause(150);
    check(findLayer() && !findLayer('.is-over'), '20 seconds before midnight: not the effect of the day');
    odoo.setTime(`${YEAR}-12-31T23:59:52`);
    await pause(150);
    check(findLayer('.is-over'), 'left open since the day before: no countdown');
    feature.unload();

    // A page loaded again during the countdown, the show of the day being already counted
    feature = await startFeature();
    check(findLayer('.is-over') && isStill(feature) === false, 'loaded again at the last minute: no countdown');
    odoo.setTime(`${YEAR}-12-31T23:59:59`);
    const { stage: countdown } = feature;
    await pause(1200);
    check(feature.stage === countdown, 'midnight: the countdown is interrupted');
    feature.unload();

    // Left open from one day to another
    await reset();
    odoo.setTime(`${YEAR}-10-30T23:00:00`);
    odoo.openMenu();
    feature = await startFeature();
    check(!findLayer(), 'the day before Halloween: something plays');
    odoo.setTime(`${YEAR}-10-31T00:00:10`);
    await pause(150);
    check(isStill(feature) === false, 'left open until Halloween: no show');
    odoo.setTime(`${YEAR}-11-01T00:00:10`);
    await pause(150);
    check(!feature.stage, 'the day after Halloween: the still design stays');
    feature.unload();

    // Reduced motion: the show is for later, if the system allows it again
    await reset();
    odoo.setReducedMotion(true);
    odoo.setTime(`${YEAR}-10-31T10:00:00`);
    odoo.openMenu();
    feature = await startFeature();
    check(isStill(feature) === true, 'reduced motion: not the still design');
    check(!(await getAmbientShowDay(HALLOWEEN)), 'reduced motion: the show is used up');
    feature.unload();
    odoo.setReducedMotion(false);
    feature = await startFeature();
    check(isStill(feature) === false, 'motion allowed again: no show');
    feature.unload();
    return problems;
}
