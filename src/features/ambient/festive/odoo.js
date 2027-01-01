import {
    at,
    back,
    bothSides,
    box,
    burst,
    C,
    circle,
    easeIn,
    fill,
    lerp,
    many,
    oval,
    poly,
    rise,
    seg,
    settle,
    star,
    stroke,
    text,
} from './draw.js';

const TAU = Math.PI * 2;
// x counted from the left edge for an even item, from the right edge for an odd one
const fromEdge = (i, x, W) => (i % 2 ? W - x : x);

//#region Odoo Experience
const LAMPS = [
    { x: 130, color: '#fbb130', ph: 0 },
    { x: 130, color: '#fbb130', ph: 3.1 },
    { x: 400, color: '#fc868b', ph: 2.1 },
    { x: 400, color: '#1ad3bb', ph: 1 },
];
const LAMP_ORDER = [0, 3, 1, 2];
const PAPER = ['#fbb130', '#714b67', '#2b3c9b', C.rose, C.teal];

function lampArt(c, lit) {
    box(c, -5, -14, 10, 20, 3, C.plumD);
    fill(c, 'M-17 0H17L25 30H-25Z', C.plum);
    oval(c, 0, 30, 25, 7, lit ? '#fff4cf' : C.plumD);
}

// The still design: the lamps on the floor, and the confetti that fell
function stageFloor(c, { W, H }) {
    for (const [i, [x, color, r]] of [
        [70, '#fbb130', 0.3],
        [70, '#fbb130', -0.3],
        [190, '#fc868b', -0.12],
        [190, '#1ad3bb', 0.12],
    ].entries()) {
        at(c, { x: fromEdge(i, x, W), y: H - 12, r: Math.PI + r }, () => {
            const beam = c.createLinearGradient(0, 30, 0, 260);
            beam.addColorStop(0, `${color}c0`);
            beam.addColorStop(1, `${color}00`);
            fill(c, 'M-22 30H22L90 260H-90Z', beam);
            lampArt(c, true);
        });
    }
    for (const [i, p] of many('floor', 46, (r, k) => ({
        x: r(0, 400),
        y: r(0, 9),
        s: r(10, 17),
        r: r(-0.5, 0.5),
        color: PAPER[k % 5],
    })).entries()) {
        at(c, { x: fromEdge(i, p.x, W), y: H - 5 - p.y, r: p.r }, () =>
            box(c, -p.s / 2, -p.s / 4, p.s, p.s / 2, 1.5, p.color)
        );
    }
}

export const stageLights = () => ({
    duration: 9.3,
    draw(c, t, size) {
        const { W, H } = size;
        const floor = H - 60;
        const lamps = LAMPS.map((lamp, i) => {
            const start = 0.15 + LAMP_ORDER[i] * 0.22;
            return {
                x: fromEdge(i, lamp.x, W),
                aim: fromEdge(i, 265, W) + Math.sin(t * 1.2 + lamp.ph) * 130,
                color: lamp.color,
                on: seg(t, start, start + 0.25) * (1 - seg(t, 7.6, 8.4)),
            };
        });

        for (const { x, aim, color, on } of lamps) {
            if (!on) continue;
            const beam = c.createLinearGradient(0, 0, 0, floor);
            beam.addColorStop(0, `${color}c8`);
            beam.addColorStop(1, `${color}40`);
            const corners = [
                [x - 9, 12],
                [x + 9, 12],
                [aim + 115, floor],
                [aim - 115, floor],
            ];
            fill(c, poly(corners, true), beam, on);
            oval(c, aim, floor, 115, 25, color, 0.5 * on);
            oval(c, aim, floor, 70, 14, C.white, 0.35 * on);
        }

        for (const [i, p] of many('stage', 150, (r, k) => ({
            x: r(0, 520),
            t: r(0, 1),
            v: r(90, 170),
            s: r(11, 19),
            f: r(0, TAU),
            w: r(3, 9),
            color: PAPER[k % 5],
        })).entries()) {
            const age = t - lerp(-1, 6.2, p.t);
            const y = -30 + p.v * age;
            if (age < 0 || y > floor + 10) continue;
            const x = fromEdge(i, p.x, W) + Math.sin(age * 1.7 + p.f) * 28;
            // Bright inside a beam only, as paper on a stage
            const isLit = lamps.some(
                (lamp) => lamp.on > 0.5 && Math.abs(x - lerp(lamp.x, lamp.aim, y / floor)) < 10 + 105 * (y / floor)
            );
            at(c, { x, y, r: p.f + age, a: (isLit ? 1 : 0.16) * (1 - seg(t, 7.6, 8.4)) }, () => {
                c.scale(1, Math.cos(p.f + age * p.w));
                box(c, -p.s / 2, -p.s / 3, p.s, p.s / 1.5, 1.5, p.color);
            });
        }

        const y = lerp(-60, 0, back(seg(t, 0, 0.5))) - 70 * easeIn(seg(t, 8.2, 8.8));
        for (const { x, aim, on } of lamps) {
            at(c, { x, y, r: Math.atan2(x - aim, floor) }, () => lampArt(c, on > 0.5));
        }
        rise(c, t, 7.7, 300, () => stageFloor(c, size));
    },
});
//#endregion

//#region Odoo Experience on Tour
// One place on the page for each stamp kept (stamps.js). y: share of the height
const STAMPS = [
    { x: 165, y: 0.21, r: -0.2, color: C.plum, art: roundStamp },
    { x: 165, y: 0.22, r: 0.18, color: '#1d9e8d', art: hexagonStamp },
    { x: 342, y: 0.495, r: 0.14, color: '#e2603a', art: squareStamp },
    { x: 342, y: 0.5, r: -0.15, color: '#3a8ed6', art: roundStamp },
    { x: 165, y: 0.775, r: 0.1, color: '#d6527a', art: hexagonStamp },
    { x: 170, y: 0.78, r: -0.09, color: '#c97a08', art: squareStamp },
];

// Text along the circle of the stamp. side: -1 at the top, 1 at the bottom
function roundText(c, string, side, color) {
    const step = Math.min(0.205, 2.8 / string.length);
    for (const [i, char] of [...string].entries()) {
        const a = (i - (string.length - 1) / 2) * step * -side + (side * Math.PI) / 2;
        at(c, { x: Math.cos(a) * 80, y: Math.sin(a) * 80, r: a - (side * Math.PI) / 2 }, () =>
            text(c, char, 0, 0, 22, color, { weight: 800 })
        );
    }
}

function roundStamp(c, color, { place }) {
    for (const [r, width] of [
        [112, 7],
        [98, 2.5],
        [62, 2.5],
    ]) {
        stroke(c, circle(r), color, width);
    }
    roundText(c, 'ODOO EXPERIENCE', -1, color);
    roundText(c, place, 1, color);
    // The plane of Email Marketing
    at(c, { r: -0.5, s: 1.35 }, () => {
        fill(c, 'M36 0L-32-28L-16 0Z', color, 0.95);
        fill(c, 'M36 0L-32 28L-16 0Z', color, 0.95);
        fill(c, 'M36 0L-16 0L-20 17Z', color);
    });
}

function placeAndYear(c, color, { place, year }) {
    text(c, place, 0, -16, Math.min(42, (160 / place.length) * 1.5), color, { spacing: 1 });
    text(c, `${year}`, 0, 28, 36, color, { weight: 800, spacing: 4 });
}

function hexagonStamp(c, color, stamp) {
    for (const [inset, width] of [
        [0, 7.5],
        [14, 2.5],
    ]) {
        const corners = Array.from({ length: 6 }, (_, i) => [
            Math.cos((i / 6) * TAU) * (106 - inset) * 1.15,
            Math.sin((i / 6) * TAU) * (106 - inset),
        ]);
        stroke(c, poly(corners, true), color, width);
    }
    placeAndYear(c, color, stamp);
    star(c, 0, -62, 14, color);
}

function squareStamp(c, color, stamp) {
    for (const [inset, width] of [
        [0, 7.5],
        [14, 2.5],
    ]) {
        const frame = new Path2D();
        frame.roundRect(-125 + inset, -70 + inset, 250 - 2 * inset, 140 - 2 * inset, 12);
        stroke(c, frame, color, width);
    }
    placeAndYear(c, color, stamp);
}

/**
 * @param {{ stamps: {slot: number, place: string, year: number, isFresh: boolean}[] }} data - isFresh: the event of today
 */
export const passport = ({ stamps }) => ({
    duration: 7.4,
    draw(c, t, { W, H }) {
        for (const stamp of stamps) {
            const { slot, isFresh } = stamp;
            const { x, y, r, color, art } = STAMPS[slot];
            const row = Math.floor(slot / 2);
            const lands = isFresh ? seg(t, 1.5, 1.7) : 1;
            if (!lands) continue;
            const shake = isFresh ? Math.sin((t - 1.5) * 60) * 5 * (1 - seg(t, 1.68, 2)) : 0;
            // Then each stamp slides to its place at the bottom, the lowest first: they don't cross
            const wait = (2 - row) * 0.35;
            const v = settle(t, 5.1 + wait, 6.6 + wait);
            // The ink of the older ones is dry: paler
            const ink = isFresh ? 0.95 * lands : 0.5 * seg(t, 0.2 + slot * 0.1, 0.8 + slot * 0.1);
            at(
                c,
                {
                    x: lerp(fromEdge(slot, x, W) + shake, fromEdge(slot, 78 + row * 142, W), v),
                    y: lerp(y * H, H - 74 - (slot % 4 > 1 ? 10 : 0), v),
                    r,
                    s: lerp(isFresh ? lerp(2.1, 1.12, easeIn(lands)) : 1.12, 0.56, v),
                    a: lerp(ink, 0.75, v),
                },
                () => art(c, color, stamp)
            );
            if (!isFresh) continue;
            burst(c, t - 1.68, {
                x: fromEdge(slot, x, W),
                y: y * H,
                n: 34,
                v: 1000,
                minV: 0.6,
                g: 100,
                drag: 4,
                life: 0.9,
                size: [5, 12],
                colors: [color],
                kind: 'dot',
                seed: 40 + slot,
            });
        }
    },
});
//#endregion

//#region Birthday
const BIRTHDAY = ['#E46E78', '#21B799', '#5B899E', '#E4A900', C.plum];

function balloon(c, color, swing, length = 165) {
    // Not a string: those are kept, and this one is different on each frame
    stroke(c, new Path2D(`M0 62C${swing} 90 ${-swing} ${length - 45} ${swing} ${length}`), '#8d84a8');
    fill(c, 'M-7 66L0 56L7 66Z', color);
    fill(c, 'M0 58C-26 46-44 16-44-10A44 46 0 0 1 44-10C44 16 26 46 0 58Z', color, 0.93);
    fill(c, 'M0 58C26 46 44 16 44-10A44 46 0 0 0 14-54C34-10 26 26 0 58Z', '#2a1038', 0.16);
    oval(c, -19, -25, 8, 14, C.white, 0.6, 0.5);
}

function presents(c, { W, H }) {
    bothSides(c, W, (side) => {
        const isLeft = side > 0;
        for (const [i, [x, y, r, s]] of [
            [62, 268, -0.1, 0.82],
            [205, 250, 0.15, 0.78],
            [132, 330, 0.015, 0.95],
        ].entries()) {
            at(c, { x, y: H - y, r, s }, () =>
                balloon(c, BIRTHDAY[(i + (isLeft ? 0 : 2)) % 5], i * 3 - 3, (y - 40) / s)
            );
        }
        box(c, 84, H - 58, 96, 62, 7, isLeft ? C.plum : C.teal);
        box(c, 76, H - 70, 112, 20, 5, isLeft ? '#b06f9d' : '#62e6d5');
        box(c, 122, H - 70, 20, 74, 0, C.yellow);
    });
}

export const balloons = () => ({
    duration: 8.9,
    draw(c, t, size) {
        const { W, H } = size;
        for (const [i, b] of many('balloons', 20, (r, k) => ({
            x: r(75, 445),
            late: r(0, 3.4),
            // Shares of the height: they leave the screen before the presents, in a high window too
            v: r(0.21, 0.29),
            popAt: k % 3 === 0 ? r(0.15, 0.5) : undefined,
            s: r(0.85, 1.45),
            color: BIRTHDAY[k % 5],
            ph: r(0, TAU),
        })).entries()) {
            const age = t - b.late;
            if (age < 0) continue;
            const x = (time) => fromEdge(i, b.x, W) + Math.sin(time * 1.3 + b.ph) * 20;
            const y = (time) => H + 90 - b.v * H * time;
            const popAge = b.popAt && (H + 90 - b.popAt * H) / (b.v * H);
            if (popAge && age > popAge) {
                burst(c, age - popAge, {
                    x: x(popAge),
                    y: y(popAge),
                    n: 34,
                    v: 720,
                    minV: 0.5,
                    g: 560,
                    drag: 3,
                    life: 1.6,
                    size: [9, 17],
                    colors: [b.color, C.white, C.yellow],
                    seed: 80 + i,
                });
                continue;
            }
            if (y(age) < -320) continue;
            at(c, { x: x(age), y: y(age), s: b.s, r: Math.sin(age * 1.3 + b.ph + 1) * 0.1 }, () =>
                balloon(c, b.color, Math.sin(age * 3 + b.ph) * 9)
            );
        }
        rise(c, t, 7.2, 430, () => presents(c, size));
    },
});
//#endregion
