import { getAmbientStamps, setAmbientStamps } from '../../api/local.js';
import ContentFeature from '../../generic/content.js';
import { ensureJoorneyStyle } from '../../html_generator.js';
import { isStillSameWebsite } from '../../utils/authorize.js';
import { StorageSync } from '../../utils/browser.js';
import Confetti from '../../utils/confetti.js';
import { isFestive } from './ambient.js';
import AmbientLoader from './ambient_loader.js';
import AmbientManager from './ambient_manager.js';
import configuration from './configuration.js';
import { festiveData } from './festive/data.js';
import { FESTIVE_SCENES } from './festive/index.js';
import FestiveStage from './festive/stage.js';
import { tileSnowCSS } from './tile_snow.js';

export default class AmbientContentFeature extends ContentFeature {
    constructor() {
        super(configuration);
        this.manager = new AmbientManager();
        this.layer = undefined;
        this.snowStyle = undefined;
        this.stage = undefined;
    }

    async loadFeature(url) {
        await this.addTileSnow();

        if (!(await isStillSameWebsite(2000, url))) return;
        if (!this.isOdooHome()) return;

        const now = new Date();
        const ambient = await this.manager.getAmbientForDate(now);
        if (!ambient || this._unloaded) return;
        if (isFestive(ambient)) await this.playFestive(ambient, now);
        else this.playSeason(ambient);
    }

    playSeason(season) {
        this.createLayer();
        // Without a layer, it plays in front of the page
        new AmbientLoader(new Confetti(this.layer)).load(season);
    }

    async playFestive(ambient, now) {
        const { create, place } = FESTIVE_SCENES[ambient.id];
        const data = festiveData(ambient, now, await getAmbientStamps());
        if (this._unloaded) return;

        this.createLayer(place === 'over');
        if (!this.layer) return;
        const grid = document.querySelector('.o_apps');
        this.stage = new FestiveStage(this.layer, (box) => {
            const { left, right } = grid.getBoundingClientRect();
            return { left: left - box.left, right: right - box.left };
        });
        // Nothing was seen: the stamp doesn't count
        if (!this.stage.play(create(data), place)) return;

        if (data.stamps) await setAmbientStamps(data.stamps.map(({ isFresh: _isFresh, ...stamp }) => stamp));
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
        this.stage?.stop();
        this.stage = undefined;
        this.layer?.remove();
        this.layer = undefined;
        this.snowStyle?.remove();
        this.snowStyle = undefined;
    }
}
