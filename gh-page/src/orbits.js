import { escapeHTML } from '../../src/html_generator.js';
import { categoryName, featureName } from '../../src/utils/i18n.js';
import { iconHTML } from '../../src/utils/icons.js';
import { featureURL, RUNBOT_CATEGORY } from './features.js';

/**
 * The planet of the home page and its orbits, one per category. The drawing is in index.html and index.css, in units
 * of a 1440x560 drawing. Here: a feature per place on its orbit, and '--rise', how far the scroll has brought them.
 */

// Radii as in the SVG of index.html, angles in degrees from the right end of the horizon. Chosen by eye so that the
// icons of two orbits never line up: a category that gets another number of features falls back to an even spread
const ORBITS = [
    { category: 'technical', rx: 290, ry: 212, angles: [142, 38] },
    { category: RUNBOT_CATEGORY, rx: 410, ry: 298, angles: [153, 120, 36] },
    { category: 'productivity', rx: 530, ry: 384, angles: [163, 141, 117, 57, 28] },
    { category: 'ui', rx: 650, ry: 470, angles: [164, 145, 121, 59, 36, 17] },
];
const LAST_ANGLE = 163;
// Room for the name of the category, at the top of the orbit
const LABEL_ANGLE = 114;

function spread(count) {
    const left = Math.ceil(count / 2);
    const side = (size) =>
        Array.from({ length: size }, (_, k) =>
            size === 1 ? 140 : LAST_ANGLE - ((LAST_ANGLE - LABEL_ANGLE) * k) / (size - 1)
        );
    return [
        ...side(left),
        ...side(count - left)
            .map((angle) => 180 - angle)
            .reverse(),
    ];
}

export function renderOrbits(features) {
    const root = document.getElementById('site-orbit-features');
    root.innerHTML = ORBITS.map(({ category, rx, ry, angles }, index) => {
        const list = features.filter((feature) => feature.category === category);
        const places = angles.length === list.length ? angles : spread(list.length);
        const label = category === RUNBOT_CATEGORY ? 'Runbot' : categoryName(category);
        const items = list.map((feature, k) => {
            const isLeft = places[k] > 90;
            const rank = isLeft ? k : list.length - 1 - k;
            const delay = 0.08 + 0.08 * index + 0.035 * rank;
            const style = `--rx: ${rx}; --ry: ${ry}; --angle: ${places[k]}deg; --from: ${isLeft ? 205 : -25}deg; --delay: ${delay.toFixed(3)}`;
            return `<a class="site-moon" href="${escapeHTML(featureURL(feature.id))}" style="${style}">${iconHTML(feature.icon, { filled: true })}<span>${escapeHTML(featureName(feature))}</span></a>`;
        });
        return `<span class="site-orbit-label" style="--ry: ${ry}; --delay: ${(0.12 + 0.09 * index).toFixed(2)}">${escapeHTML(label)}</span>${items.join('')}`;
    }).join('');
}

const GLIDE_MS = 110;

// The wheel moves in steps: the planet and the icons glide to their place instead of jumping with it
export function followScroll() {
    const section = document.getElementById('orbits');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    let rise = 0;
    let frame = 0;

    function goal() {
        if (still.matches) return 1;
        const { top, bottom, height } = section.getBoundingClientRect();
        if (!height) return 1;
        const view = window.innerHeight;
        const done = view * 0.92 - top;
        return Math.min(1, Math.max(0, done / Math.max(1, bottom + 24 - view + done)));
    }

    function draw(value) {
        rise = value;
        section.style.setProperty('--rise', rise.toFixed(4));
    }

    function glide() {
        if (frame) return;
        if (still.matches) {
            draw(1);
            return;
        }
        let last = performance.now();
        const step = (time) => {
            const pace = 1 - Math.exp(-Math.min(64, Math.max(0, time - last)) / GLIDE_MS);
            last = time;
            const target = goal();
            const next = rise + (target - rise) * pace;
            const arrived = Math.abs(target - next) < 0.001;
            draw(arrived ? target : next);
            frame = arrived ? 0 : requestAnimationFrame(step);
        };
        frame = requestAnimationFrame(step);
    }

    draw(goal());
    window.addEventListener('scroll', glide, { passive: true });
    window.addEventListener('resize', glide);
    still.addEventListener('change', glide);
}
