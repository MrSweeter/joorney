import { clamp } from './draw.js';

// What the scenes are drawn for: the space on each side of the apps, and the height, of a 1903 x 860 home menu
const SIDE = 526;
const HEIGHT = 860;
// Under it, a scene played beside the apps would be too small to read
const MIN_SIDE = 150;
const MAX_SCALE = 2;
// Of the edge of the erased zone, in the pixels of the scenes
const SOFT_EDGE = 32;

export const isMotionReduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Size of the scenes for a window: they get a width and a height in their own pixels, and count from the edges. So they
 * keep their shape in any window, and the space beside the apps always has the width they were drawn for.
 * @param {number} width
 * @param {number} height
 * @param {{ left: number, right: number }} apps - edges of the grid of apps
 */
export function stageSize(width, height, apps) {
    const side = Math.min(apps.left, width - apps.right);
    const hasSides = side >= MIN_SIDE;
    const scale = hasSides
        ? clamp(Math.min(side / SIDE, height / HEIGHT), MIN_SIDE / SIDE, MAX_SCALE)
        : clamp(Math.min(width, height) / HEIGHT, 0.3, 1);
    return {
        scale,
        W: width / scale,
        H: height / scale,
        hasSides,
        apps: { left: apps.left / scale, right: apps.right / scale },
    };
}

// Erased last, whatever was drawn: nothing can cover an app or its name
function eraseApps(c, { H, apps }) {
    const [left, right] = [apps.left - SOFT_EDGE, apps.right + SOFT_EDGE];
    const edge = SOFT_EDGE / (right - left);
    const mask = c.createLinearGradient(left, 0, right, 0);
    mask.addColorStop(0, '#0000');
    mask.addColorStop(edge, '#000');
    mask.addColorStop(1 - edge, '#000');
    mask.addColorStop(1, '#0000');
    c.save();
    c.globalCompositeOperation = 'destination-out';
    c.fillStyle = mask;
    // Past the edges: a last row of pixels half covered would stay
    c.fillRect(left, -9, right - left, H + 18);
    c.restore();
}

/**
 * @param {CanvasRenderingContext2D} c
 * @param {object} scene - see FESTIVE_SCENES (index.js)
 * @param {number} seconds
 * @param {number} density - pixels of the canvas for one of the page
 */
export function paintScene(c, scene, place, seconds, size, density = 1) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, c.canvas.width, c.canvas.height);
    if (place === 'beside' && !size.hasSides) return;
    c.setTransform(size.scale * density, 0, 0, size.scale * density, 0, 0);
    c.save();
    scene.draw(c, Math.min(seconds, scene.duration), size);
    c.restore();
    if (place === 'beside') eraseApps(c, size);
}

/** Plays a scene on a canvas, then keeps its last frame: its still design */
export default class FestiveStage {
    /**
     * @param {HTMLCanvasElement} canvas
     * @param {(box: DOMRect) => { left: number, right: number }} getApps - edges of the apps in the canvas
     */
    constructor(canvas, getApps) {
        this.canvas = canvas;
        this.getApps = getApps;
        this.frame = this.frame.bind(this);
        this.observer = new ResizeObserver(() => this.resize());
    }

    /**
     * @param {boolean} isStill - only the still design, as soon as it exists (scene.stillFrom)
     * @returns {boolean} false when the window has no space for it, until it gets larger
     */
    play(scene, place, isStill = false) {
        this.stop();
        this.scene = scene;
        this.place = place;
        this.isStill = isStill;
        this.start = performance.now();
        this.seconds = 0;
        this.observer.observe(this.canvas);
        this.request = requestAnimationFrame(this.frame);
        const box = this.canvas.getBoundingClientRect();
        return place !== 'beside' || stageSize(box.width, box.height, this.getApps(box)).hasSides;
    }

    stop() {
        cancelAnimationFrame(this.request);
        this.observer.disconnect();
        // The canvas of the preview is also used by the seasons, in another scale
        this.canvas.getContext('2d').reset();
        this.scene = undefined;
    }

    frame() {
        const { duration, stillFrom = 0 } = this.scene;
        this.seconds = (performance.now() - this.start) / 1000;
        // Read on each frame: the setting of the system can change during a show
        if (this.isStill || isMotionReduced()) this.seconds = this.seconds < stillFrom ? undefined : duration;
        this.paint();
        if (!(this.seconds >= duration)) this.request = requestAnimationFrame(this.frame);
    }

    // Also called once by the observer when it starts
    resize() {
        const { width, height } = this.canvas.getBoundingClientRect();
        if (!width || !height) return;
        this.density = Math.min(2, devicePixelRatio);
        this.canvas.width = Math.round(width * this.density);
        this.canvas.height = Math.round(height * this.density);
        this.size = undefined;
        this.paint();
    }

    paint() {
        const box = this.canvas.getBoundingClientRect();
        if (!box.width || !box.height) return;
        this.size ??= stageSize(box.width, box.height, this.getApps(box));
        const c = this.canvas.getContext('2d');
        if (this.seconds === undefined) c.clearRect(0, 0, this.canvas.width, this.canvas.height);
        else paintScene(c, this.scene, this.place, this.seconds, this.size, this.density);
    }
}
