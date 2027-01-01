import { ambients, isFestive } from '../../../src/features/ambient/ambient.js';
import { previewData } from '../../../src/features/ambient/festive/data.js';
import { FESTIVE_SCENES } from '../../../src/features/ambient/festive/index.js';
import { paintScene, stageSize } from '../../../src/features/ambient/festive/stage.js';
import { addStamp } from '../../../src/features/ambient/festive/stamps.js';

const APPS_WIDTH = 850;
const WINDOWS = [
    { width: 1280, height: 620 },
    { width: 1280, height: 1500 },
    { width: 1440, height: 780 },
    { width: 1920, height: 950 },
    { width: 2560, height: 1310 },
    // No space beside the apps
    { width: 1024, height: 768 },
];
// Seconds between two images looked at, and pixels of their canvas for one of the window
const STEP = 0.4;
const DENSITY = 0.25;

const festiveAmbients = () =>
    Object.values(ambients)
        .flatMap((category) => category.ambients)
        .filter(isFestive);

const getApps = (width) => ({ left: (width - APPS_WIDTH) / 2, right: (width + APPS_WIDTH) / 2 });

function createCanvas({ width, height }, density, options) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    return canvas.getContext('2d', options);
}

// The passport with all its places taken
const fullPassport = () =>
    [1, 2, 3, 4, 5, 6].reduce((stamps, id) => addStamp(stamps, { id, name: `City ${id}`, year: 2027 }), []);

// Number of pixels drawn between two positions of the window
function countInk(c, from, to) {
    const left = Math.ceil(from * DENSITY) + 1;
    const width = Math.floor(to * DENSITY) - left - 1;
    const { data } = c.getImageData(left, 0, width, c.canvas.height);
    let count = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 8) count++;
    return count;
}

/** Each festive scene, in windows of several sizes: drawn, and not over the apps */
export function findSceneProblems() {
    const problems = [];
    for (const ambient of festiveAmbients()) {
        const { create, place } = FESTIVE_SCENES[ambient.id];
        for (const screen of WINDOWS) {
            const scene = create(previewData(ambient, new Date(), fullPassport()));
            const apps = getApps(screen.width);
            const size = stageSize(screen.width, screen.height, apps);
            const c = createCanvas(screen, DENSITY, { willReadFrequently: true });
            const where = `${ambient.id} in ${screen.width}x${screen.height}`;
            const isHidden = place === 'beside' && !size.hasSides;
            let drawn = 0;
            let covered = 0;
            for (let seconds = 0; seconds < scene.duration; seconds += STEP) {
                paintScene(c, scene, place, seconds, size, DENSITY);
                drawn += countInk(c, 0, screen.width);
                if (place === 'beside') covered += countInk(c, apps.left, apps.right);
            }
            paintScene(c, scene, place, scene.duration, size, DENSITY);
            if (covered) problems.push(`${where}: over the apps`);
            if (isHidden) {
                if (drawn) problems.push(`${where}: drawn without the space for it`);
                continue;
            }
            if (!drawn) problems.push(`${where}: no show`);
            // Without the space: the pond stays behind the icons, and the year is not shown
            if (!size.hasSides) continue;
            if (!countInk(c, 0, screen.width)) problems.push(`${where}: no still design`);
            if (countInk(c, apps.left, apps.right)) problems.push(`${where}: still over the apps`);
        }
    }
    return problems;
}

/** The passport, event after event */
export function findStampProblems() {
    const problems = [];
    let stamps = [];
    for (let id = 1; id <= 8; id++) {
        stamps = addStamp(stamps, { id, name: `Odoo Experience on Tour - City ${id} 2027`, year: 2027 });
        // Seen again on another day
        stamps = addStamp(stamps, { id, name: 'Renamed', year: 2027 });
        const ids = stamps.map((stamp) => stamp.id).join();
        const expected = Array.from({ length: Math.min(id, 6) }, (_, i) => Math.max(1, id - 5) + i).join();
        if (ids !== expected) problems.push(`stamps of ${id} events: ${ids} instead of ${expected}`);
        if (new Set(stamps.map(({ slot }) => slot)).size !== stamps.length) problems.push(`${id} events: same slot`);
    }
    if (stamps.at(-1).slot !== 1) problems.push('the new stamp is not at the place of the oldest');
    if (stamps.at(-1).place !== 'CITY') problems.push(`place of the event: ${stamps.at(-1).place}`);
    return problems;
}

/** Every scene in the page, for the screenshots: two moments of its show, its still design */
export function showScenes(windows = [WINDOWS[3], WINDOWS[0]]) {
    const sheet = document.createElement('div');
    sheet.style.cssText = 'display:grid;grid-template-columns:repeat(3,1fr);gap:4px;background:#fff';
    for (const ambient of festiveAmbients()) {
        const { create, place } = FESTIVE_SCENES[ambient.id];
        for (const screen of windows) {
            const scene = create(previewData(ambient, new Date()));
            for (const part of [0.35, 0.7, 1]) {
                const c = createCanvas(screen, 0.5);
                const apps = getApps(screen.width);
                paintScene(c, scene, place, part * scene.duration, stageSize(screen.width, screen.height, apps), 0.5);
                c.canvas.style.cssText =
                    'display:block;width:100%;background:url(/images/odoo_homepage_light.webp) center top/cover';
                sheet.append(c.canvas);
            }
        }
    }
    document.body.replaceChildren(sheet);
}
