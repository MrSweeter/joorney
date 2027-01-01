import { randomInRange, shapeFromPaths } from '../../utils/confetti.js';
import { SHAPE_BOX, seasonPaths } from './custom_path.js';

// Discreet on purpose: they play for a whole season, behind the app icons (see AmbientContentFeature.createLayer)
const PARTICLE_TICKS = 420; // 7 seconds at 60 frames per second
const PARTICLE_LIFE = 7000;

// The last particles outlive the last shot
export const seasonDuration = ({ count, delay }) => count * delay + PARTICLE_LIFE;

const pick = (list) => list[Math.floor(Math.random() * list.length)];

// Two particles out of three start in the side margins, away from the app names
const marginX = () => {
    if (Math.random() < 0.33) return randomInRange(0.28, 0.72);
    return pick([randomInRange(0, 0.28), randomInRange(0.72, 1)]);
};

//#region Shapes
// Flat and translucent, in the colours of the Odoo app icons: they read on the light and on the dark home menu
const crystal = (colors) =>
    shapeFromPaths(
        colors.flatMap((fill, index) => [
            { path: seasonPaths.crystalArm, fill, alpha: 0.85, rotate: index * 60 },
            { path: seasonPaths.crystalTips, fill, alpha: 0.75, rotate: index * 60 },
        ]),
        SHAPE_BOX
    );
const dot = (fill) => shapeFromPaths([{ path: seasonPaths.dot, fill }], SHAPE_BOX);
const petal = (body, fold) =>
    shapeFromPaths(
        [
            { path: seasonPaths.petal, fill: body, alpha: 0.95 },
            { path: seasonPaths.petalFold, fill: fold, alpha: 0.75 },
        ],
        SHAPE_BOX
    );
const glow = (fill) =>
    shapeFromPaths(
        [
            { path: seasonPaths.glowHalo, fill, alpha: 0.16 },
            { path: seasonPaths.glowRing, fill, alpha: 0.32 },
            { path: seasonPaths.glowCore, fill },
        ],
        SHAPE_BOX
    );
const leaf = (left, right, stem) =>
    shapeFromPaths(
        [
            { path: seasonPaths.leafStem, fill: stem },
            { path: seasonPaths.leafLeft, fill: left, alpha: 0.95 },
            { path: seasonPaths.leafRight, fill: right, alpha: 0.8 },
        ],
        SHAPE_BOX
    );

// Drawn when a season plays, never at import: this file is part of the content script of every website
function lazy(draw) {
    let shapes;
    return () => {
        shapes ??= draw();
        return shapes;
    };
}

const crystals = lazy(() => [
    crystal(['#2ebcfa', '#7fa8f0', '#9a8fd6']),
    crystal(['#9a8fd6', '#2ebcfa', '#5bc8e8']),
    crystal(['#5b8def', '#8fd3f4', '#2ebcfa']),
]);
const dots = lazy(() => [dot('#8fb8f0'), dot('#a99fe0')]);
const petals = lazy(() => [petal('#fc868b', '#f5565f'), petal('#f9a3a6', '#fc868b'), petal('#f7b3c4', '#d982a8')]);
const glows = lazy(() => [glow('#fbb945'), glow('#fca311'), glow('#fc868b')]);
const leaves = lazy(() => [
    leaf('#fbb945', '#f78613', '#985184'),
    leaf('#fc868b', '#f86126', '#6b3a5e'),
    leaf('#985184', '#6b3a5e', '#6b3a5e'),
    leaf('#f78613', '#985184', '#6b3a5e'),
]);
//#endregion

const particle = (options) => ({
    particleCount: 1,
    startVelocity: 0,
    ticks: PARTICLE_TICKS,
    colors: ['#ffffff'],
    flat: true,
    ...options,
});

//#region Seasons
const WINTER_DEPTHS = [
    { shapes: dots, size: [0.16, 0.26], gravity: [0.16, 0.24], alpha: 0.45 },
    { shapes: crystals, size: [0.26, 0.4], gravity: [0.24, 0.36], alpha: 0.55 },
    { shapes: crystals, size: [0.45, 0.62], gravity: [0.38, 0.5], alpha: 0.5 },
];

function winterLoader() {
    const depth = pick(WINTER_DEPTHS);
    return particle({
        shapes: depth.shapes(),
        scalar: randomInRange(...depth.size),
        gravity: randomInRange(...depth.gravity),
        alpha: { max: depth.alpha, fade: 0.2 },
        origin: { x: marginX(), y: randomInRange(-0.02, 0.6) },
        sway: { amplitude: randomInRange(12, 32), period: randomInRange(200, 320) },
        spin: randomInRange(-0.008, 0.008),
    });
}

// Pixels per frame. From the clock, so that every petal feels the same gust
function breeze() {
    const gust = Math.max(0, Math.sin(performance.now() / 1200)) ** 2;
    return 1.2 + 1.5 * gust;
}

function springLoader() {
    return particle({
        shapes: petals(),
        scalar: randomInRange(0.26, 0.52),
        gravity: randomInRange(0.08, 0.24),
        alpha: { max: 0.6, fade: 0.2 },
        origin: { x: randomInRange(-0.05, 0.8), y: randomInRange(-0.02, 0.8) },
        sway: { amplitude: randomInRange(8, 20), period: randomInRange(110, 180), tilt: 0.8 },
        spin: randomInRange(-0.006, 0.006),
        wind: breeze,
    });
}

function summerLoader() {
    return particle({
        shapes: glows(),
        scalar: randomInRange(0.2, 0.5),
        gravity: randomInRange(-0.24, -0.08),
        alpha: { max: 0.7, fade: 0.2, pulse: randomInRange(90, 160) },
        origin: { x: marginX(), y: randomInRange(0.3, 1.02) },
        sway: { amplitude: randomInRange(20, 45), period: randomInRange(220, 360) },
    });
}

const FALL_GUST_AT = 8500;

function fallLoader(elapsed) {
    const gustAt = performance.now() + FALL_GUST_AT - elapsed;
    return particle({
        shapes: leaves(),
        scalar: randomInRange(0.3, 0.55),
        gravity: randomInRange(0.24, 0.42),
        alpha: { max: 0.6, fade: 0.2 },
        origin: { x: marginX(), y: randomInRange(-0.02, 0.55) },
        sway: { amplitude: randomInRange(30, 60), period: randomInRange(150, 220), tilt: 0.8 },
        spin: randomInRange(-0.003, 0.003),
        wind: () => Math.min(5, Math.max(0, (performance.now() - gustAt) / 400)),
    });
}
//#endregion

const season = (options) => ({
    count: 32,
    delay: 250,
    defaultEnabled: false,
    ...options,
});

// Whole months, 1 to 12, in the order they follow each other
export const seasons = [
    season({
        name: 'Winter',
        nameKey: 'ambient_winter',
        id: 'winter-ssn',
        months: { north: [12, 1, 2], south: [6, 7, 8] },
        load: winterLoader,
        // Denser than the others, for as long: a snowfall
        count: 80,
        delay: 100,
    }),
    season({
        name: 'Spring',
        nameKey: 'ambient_spring',
        id: 'spring-ssn',
        months: { north: [3, 4, 5], south: [9, 10, 11] },
        load: springLoader,
    }),
    season({
        name: 'Summer',
        nameKey: 'ambient_summer',
        id: 'summer-ssn',
        months: { north: [6, 7, 8], south: [12, 1, 2] },
        load: summerLoader,
    }),
    season({
        name: 'Autumn',
        nameKey: 'ambient_fall',
        id: 'fall-ssn',
        months: { north: [9, 10, 11], south: [3, 4, 5] },
        load: fallLoader,
    }),
];
