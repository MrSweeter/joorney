import ContentFeature from '../../generic/content.js';
import { ensureJoorneyStyle } from '../../html_generator.js';
import { isStillSameWebsite } from '../../utils/authorize.js';
import { StorageSync } from '../../utils/browser.js';
import Confetti from '../../utils/confetti.js';
import AmbientLoader from './ambient_loader.js';
import AmbientManager from './ambient_manager.js';
import configuration from './configuration.js';
import { tileSnowCSS } from './tile_snow.js';

export default class AmbientContentFeature extends ContentFeature {
    constructor() {
        super(configuration);
        this.manager = new AmbientManager();
        this.layer = undefined;
        this.snowStyle = undefined;
    }

    async loadFeature(url) {
        await this.addTileSnow();

        if (!(await isStillSameWebsite(2000, url))) return;
        if (!this.isOdooHome()) return;

        const ambientData = await this.manager.getAmbientForDate(new Date());
        if (!ambientData) return;

        if (ambientData.behindIcons) this.createLayer();
        const loader = new AmbientLoader(new Confetti(this.layer));
        loader.load(ambientData);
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
     * Canvas painted above the background and the app names, below the app icons (style in html_generator.css).
     * Beside .o_apps and not in .o_home_menu: [ODOO] 20.0+ the container of the apps is a stacking context, icons can't
     * rise above a canvas outside of it. Not in .o_apps either, whose children Owl manages as a list.
     * Odoo removes the canvas with the home menu.
     */
    createLayer() {
        const homeMenu = document.querySelector('.o_home_menu');
        const container = homeMenu?.querySelector('.o_apps')?.parentElement;
        // Without it, the ambient plays in front of the page as the others do
        if (!container) return;

        ensureJoorneyStyle();
        const top = Math.max(0, homeMenu.getBoundingClientRect().top);
        this.layer = document.createElement('canvas');
        this.layer.id = 'joorney_ambient_layer';
        this.layer.style.top = `${top}px`;
        this.layer.style.height = `calc(100% - ${top}px)`;
        container.appendChild(this.layer);
    }

    unload() {
        super.unload();
        this.layer?.remove();
        this.layer = undefined;
        this.snowStyle?.remove();
        this.snowStyle = undefined;
    }
}
