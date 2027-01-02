import { getAmbientShowDay, getAmbientStamps, setAmbientShowDay, setAmbientStamps } from '../../api/local.js';
import ContentFeature from '../../generic/content.js';
import { ensureJoorneyStyle } from '../../html_generator.js';
import { isStillSameWebsite } from '../../utils/authorize.js';
import { Console, StorageSync } from '../../utils/browser.js';
import Confetti from '../../utils/confetti.js';
import { ambientMode, isFestive } from './ambient.js';
import AmbientLoader from './ambient_loader.js';
import AmbientManager from './ambient_manager.js';
import configuration from './configuration.js';
import { festiveData } from './festive/data.js';
import { FESTIVE_SCENES } from './festive/index.js';
import FestiveStage, { isMotionReduced } from './festive/stage.js';
import { tileSnowCSS } from './tile_snow.js';

const FADE = 600;
// The timers stop while the computer sleeps: the time left is read again at this pace
const TIME_CHECK = 60_000;

// The day of the user, not the UTC one
const dayKey = (date) => `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;

export default class AmbientContentFeature extends ContentFeature {
    constructor() {
        super(configuration);
        this.manager = new AmbientManager();
        this.layer = undefined;
        this.snowStyle = undefined;
        this.stage = undefined;
        this.homeObserver = undefined;
        this.nextTimer = undefined;
        this.onVisible = undefined;
    }

    async loadFeature(url) {
        await this.addTileSnow();

        if (!(await isStillSameWebsite(2000, url))) return;
        if (this._unloaded) return;
        this.observeHomeMenu();
        await this.playAmbient({ isPageLoad: true });
    }

    // [ODOO] 17.0+ sets this class when the home menu opens, and removes it when it closes: no page load then
    observeHomeMenu() {
        const isOpen = () => document.body.classList.contains('o_home_menu_background');
        let wasOpen = isOpen();
        this.homeObserver = new MutationObserver(() => {
            if (this.unloadIfOrphaned()) return;
            if (isOpen() === wasOpen) return;
            wasOpen = !wasOpen;
            if (wasOpen) this.playAmbient().catch((ex) => Console.warn(ex));
            else this.stopFestive();
        });
        this.homeObserver.observe(document.body, { attributeFilter: ['class'] });
    }

    async playAmbient({ isPageLoad = false } = {}) {
        if (!this.isOdooHome()) return;
        // Nobody sees a tab in the background: its show would be over, and counted, before the first look
        if (document.hidden) {
            this.playWhenVisible({ isPageLoad });
            return;
        }
        const now = new Date();
        const ambient = await this.manager.getAmbientForDate(now);
        await this.waitForNextChange(now, ambient);
        // Closed or unloaded meanwhile
        if (this._unloaded || !this.isOdooHome()) return;
        if (ambient && isFestive(ambient)) {
            await this.playFestive(ambient, now);
            return;
        }
        // The still design of the day before
        if (this.stage) this.fadeLayer();
        // Discreet and long: not again each time the home menu opens
        if (ambient && isPageLoad) this.playSeason(ambient);
    }

    playWhenVisible(options) {
        this.forgetVisible();
        this.onVisible = () => {
            if (document.hidden) return;
            this.forgetVisible();
            if (!this.unloadIfOrphaned()) this.playAmbient(options).catch((ex) => Console.warn(ex));
        };
        document.addEventListener('visibilitychange', this.onVisible);
    }

    forgetVisible() {
        document.removeEventListener('visibilitychange', this.onVisible);
        this.onVisible = undefined;
    }

    playSeason(season) {
        this.createLayer();
        // Without a layer, it plays in front of the page
        new AmbientLoader(new Confetti(this.layer)).load(season);
    }

    async playFestive(ambient, now) {
        const { create, place } = FESTIVE_SCENES[ambient.id];
        const { ambientStatus } = await StorageSync.get({ ambientStatus: {} });
        const mode = ambientMode(ambientStatus, ambient);
        const isShownToday = (await getAmbientShowDay(ambient.id)) === dayKey(now);
        const isStill = mode === 'still' || (mode === 'once' && isShownToday) || isMotionReduced();
        const data = festiveData(ambient, now, await getAmbientStamps());
        if (this._unloaded) return;

        this.fadeLayer();
        this.createLayer(place === 'over');
        if (!this.layer) return;
        const grid = document.querySelector('.o_apps');
        this.stage = new FestiveStage(this.layer, (box) => {
            const { left, right } = grid.getBoundingClientRect();
            return { left: left - box.left, right: right - box.left };
        });
        // Nothing was seen: neither the show nor the stamp counts
        if (!this.stage.play(create(data), place, isStill)) return;

        // When it starts, not at its end: an app opened in the middle of a show doesn't play it again
        if (!isStill) await setAmbientShowDay(ambient.id, dayKey(now));
        if (data.stamps) await setAmbientStamps(data.stamps.map(({ isFresh: _isFresh, ...stamp }) => stamp));
    }

    // A home menu can be left open until another ambient
    async waitForNextChange(now, ambient) {
        const next = await this.manager.getNextChange(now, ambient);
        clearTimeout(this.nextTimer);
        if (this._unloaded) return;
        const wait = () => {
            this.nextTimer = setTimeout(
                () => {
                    if (this.unloadIfOrphaned()) return;
                    if (Date.now() < next) wait();
                    else this.playAmbient().catch((ex) => Console.warn(ex));
                },
                Math.min(next - Date.now(), TIME_CHECK)
            );
        };
        wait();
    }

    stopFestive() {
        clearTimeout(this.nextTimer);
        this.forgetVisible();
        this.stage?.stop();
        this.stage = undefined;
        this.layer?.remove();
        this.layer = undefined;
    }

    // A still design makes way for the next ambient
    fadeLayer() {
        const { stage, layer } = this;
        this.stage = undefined;
        this.layer = undefined;
        if (!layer) return;
        layer.animate({ opacity: [1, 0] }, { duration: FADE, fill: 'forwards' }).finished.finally(() => {
            stage?.stop();
            layer.remove();
        });
    }

    // On any page: the home menu may be opened later, without a page load
    async addTileSnow() {
        if (!(await this.manager.isWinter(new Date()))) return;
        const { ambientSnowEnabled, ambientSnow } = await StorageSync.get({
            ambientSnowEnabled: this.defaultSettings.ambientSnowEnabled,
            ambientSnow: this.defaultSettings.ambientSnow,
        });
        if (!ambientSnowEnabled || this._unloaded) return;

        const version = Number.parseFloat(this.versionInfo.version);
        this.snowStyle = document.createElement('style');
        this.snowStyle.textContent = tileSnowCSS(ambientSnow, '.o_home_menu:not(.o_ios_app)', {
            // [ODOO] 20.0+
            radius: version >= 20 ? 8 : 6,
            // [ODOO] < 19.0 no CSS variable for it
            liftOnHover: version < 19,
        });
        document.head.appendChild(this.snowStyle);
    }

    isOdooHome() {
        const container = document.getElementsByClassName('o_apps');
        return container.length > 0;
    }

    /**
     * Canvas painted above the background and the app names, below the app icons, or above them with isOver (style in
     * html_generator.css).
     * Beside .o_apps and not in .o_home_menu: [ODOO] 20.0+ the container of the apps is a stacking context, icons can't
     * rise above a canvas outside of it. Not in .o_apps either, whose children Owl manages as a list.
     * Odoo removes the canvas with the home menu.
     */
    createLayer(isOver = false) {
        const homeMenu = document.querySelector('.o_home_menu');
        const container = homeMenu?.querySelector('.o_apps')?.parentElement;
        if (!container) return;

        ensureJoorneyStyle();
        const top = Math.max(0, homeMenu.getBoundingClientRect().top);
        this.layer = document.createElement('canvas');
        this.layer.className = 'joorney-ambient-layer';
        this.layer.classList.toggle('is-over', isOver);
        this.layer.style.top = `${top}px`;
        this.layer.style.height = `calc(100% - ${top}px)`;
        container.appendChild(this.layer);
    }

    unload() {
        super.unload();
        this.homeObserver?.disconnect();
        this.homeObserver = undefined;
        this.stopFestive();
        this.snowStyle?.remove();
        this.snowStyle = undefined;
    }
}
