import {
    at,
    back,
    bothSides,
    burst,
    C,
    calm,
    circle,
    dot,
    easeIn,
    easeInOut,
    easeOut,
    fill,
    flow,
    glow,
    lerp,
    many,
    oval,
    poly,
    seg,
    settle,
    stroke,
} from './draw.js';

const TAU = Math.PI * 2;

//#region April Fool's
const FISH = [
    [C.orange, C.red, '#e0560f'],
    [C.yellow, C.orange, C.orange],
    [C.pink, C.rose, C.rose],
    [C.blue, C.navy, '#1b8fcd'],
    [C.plum, C.plumD, C.plumD],
];

// Swims to the right
function fish(c, t, [body, fins, belly], ph) {
    const beat = Math.sin(t * 9 + ph) * 0.35;
    at(c, { x: -46, sx: Math.cos(beat * 2), sy: 1, r: beat * 0.3 }, () =>
        fill(c, 'M8 0L-44-34C-34-10-34 10-44 34Z', fins)
    );
    fill(c, 'M-12-28C0-54 24-52 32-26Z', fins);
    fill(c, 'M-4 26C2 46 20 44 24 26Z', fins);
    fill(c, 'M-54 0C-34-38 34-44 62 0C34 44-34 38-54 0Z', body);
    fill(c, 'M-54 0C-34 38 34 44 62 0C30 14-20 14-54 0Z', belly, 0.75);
    fill(c, 'M4-32C-8-10-8 12 4 32L18 31C6 12 6-12 18-32Z', C.white, 0.65);
    dot(c, 38, -7, 7.5, C.white);
    dot(c, 40, -7, 4, '#2b1b3f');
}

// The pond of the still design: the water runs out before the apps, as on a beach
const shore = (x, W) => 1 - easeInOut(seg(Math.min(x, W - x), 290, 515));

/**
 * @param {number} v - from the full screen (0) to the ponds (1)
 * @param {number} depth - its colour, back once the water has left the apps
 */
function water(c, t, { W, H }, level, v, depth) {
    const surface = (offset, speed) => {
        const points = [[-10, H + 10]];
        for (let x = -10; x <= W + 30; x += 24) {
            const wave = Math.sin(x / 90 + t * speed) * 6 + Math.sin(x / 41 - t * speed * 1.4) * 2.5;
            const pond = H + 12 + (offset + wave - 104) * shore(x, W);
            points.push([x, lerp(level + offset + wave * 1.8, pond, v)]);
        }
        points.push([W + 10, H + 10]);
        return poly(points, true);
    };
    fill(c, surface(-9, 1.9), '#8fdcfb', lerp(0.1, 0.4, depth));
    const gradient = c.createLinearGradient(0, lerp(level, H - 92, v), 0, H);
    gradient.addColorStop(0, '#4cc9f5');
    gradient.addColorStop(1, '#1577c4');
    fill(c, surface(4, 2.6), gradient, lerp(0.14, 0.38, depth));
}

function seaweed(c, t, { W, H }, height) {
    bothSides(c, W, () => {
        for (const [i, x] of [30, 66, 104, 262, 298].entries()) {
            const h = height * (0.6 + ((i * 67) % 40) / 100);
            const edge = (k, side) => [
                x + side * (11 - k) + Math.sin(t * 1.6 + k * 0.6 + i) * k * 1.8,
                H + 5 - (h * k) / 10,
            ];
            const up = Array.from({ length: 11 }, (_, k) => edge(k, -1));
            const down = Array.from({ length: 11 }, (_, k) => edge(10 - k, 1));
            fill(c, poly([...up, ...down], true), i % 2 ? '#1d9e6f' : '#14806c', 0.85);
        }
    });
}

export const aquarium = () => ({
    duration: 9.7,
    draw(c, t, size) {
        const { W, H } = size;
        const filled = easeInOut(seg(t, 0.1, 2.3));
        const level = lerp(H + 60, 70, filled);
        const v = settle(t, 7, 8.9);
        const time = calm(t, 7.6, 9.6);
        water(c, time, size, level, v, settle(t, 8.3, 9.7));
        at(c, { y: 260 * (1 - filled), a: lerp(0.35, 1, v) }, () => seaweed(c, time, size, lerp(270, 105, v)));

        at(c, { y: 0.92 * H * v, a: 0.36 * (1 - seg(t, 7.2, 8.5)) }, () => {
            c.beginPath();
            c.rect(0, level + 20, W, H);
            c.clip();
            for (const [i, f] of many('fish', 9, (r) => ({
                v: r(210, 410),
                late: r(0, 700),
                s: r(0.7, 1.45),
                ph: r(0, TAU),
            })).entries()) {
                const side = i % 2 ? 1 : -1;
                const swum = f.v * (t - 1) - 150 - f.late;
                const x = side > 0 ? swum : W - swum;
                at(
                    c,
                    {
                        x,
                        y: H * (0.22 + ((i * 4) % 9) * 0.081) + Math.sin(t * 1.7 + f.ph) * 24,
                        r: Math.cos(t * 1.7 + f.ph) * 0.07 * side,
                        sx: f.s * side,
                        sy: f.s,
                        // Paler between the icons: the names of the apps stay readable
                        a: lerp(0.6, 1, seg(Math.abs(x - W / 2), 330, 560)),
                    },
                    () => fish(c, t, FISH[i % FISH.length], f.ph)
                );
            }
            flow(c, t, {
                key: 'air',
                n: 40,
                from: 0.8,
                to: 7,
                speed: [110, 210],
                x: [0, W],
                size: [10, 30],
                sway: 18,
                kind: (cc, s) => stroke(cc, circle(s / 2), C.white, 2.2, 0.9),
                H,
            });
        });

        // One fish swims into each pond, and stays
        const home = easeOut(seg(t, 7.8, 9.6));
        bothSides(c, W, (side) =>
            at(c, { x: 185 - 330 * (1 - home), y: H - 42, s: 0.5 }, () => fish(c, time, FISH[side > 0 ? 0 : 3], 0))
        );
    },
});
//#endregion

//#region Halloween
function pumpkin(c, lit) {
    stroke(c, 'M2-58C0-76 8-84 20-86', '#3d8f5c', 12);
    for (const [x, rx, color] of [
        [-42, 34, '#e8750c'],
        [42, 34, '#cf5d05'],
        [-22, 36, '#f78613'],
        [24, 36, '#ec760b'],
        [0, 32, '#fb962a'],
    ]) {
        oval(c, x, 0, rx, 56, color);
    }
    if (lit) glow(c, 0, 5, 95, '#ffc93d', 0.6 * lit);
    const face = lit ? '#ffe57a' : '#5a2a1c';
    fill(c, 'M-44-10L-28-34L-12-10ZM12-10L28-34L44-10ZM-6 6L0-6L6 6Z', face);
    fill(
        c,
        'M-50 14L-34 20L-26 12L-14 22L-4 14L6 22L16 13L26 21L36 13L50 14C44 42 20 48 0 48C-20 48-44 42-50 14Z',
        face
    );
}

// Left then right. On the ground: y from the bottom, and still, its place in the still design. Hung: y from the top
const LANTERNS = [
    { x: 140, y: 75, s: 1.35, still: { x: 72, s: 0.82 } },
    { x: 150, y: 80, s: 1.45, still: { x: 78, s: 0.88 } },
    { x: 330, y: 60, s: 1.02, still: { x: 186, s: 0.6 } },
    { x: 350, y: 62, s: 1.08, still: { x: 198, s: 0.56 } },
    { x: 455, y: 46, s: 0.72, still: { x: 272, s: 0.42 } },
    { x: 465, y: 47, s: 0.74, still: { x: 282, s: 0.44 } },
    { x: 130, y: 250, s: 0.72 },
    { x: 130, y: 280, s: 0.76 },
    { x: 370, y: 360, s: 0.6 },
    { x: 370, y: 380, s: 0.62 },
];

export const lanterns = () => ({
    duration: 9,
    draw(c, t, { W, H }) {
        for (const [i, { x, y, s, still }] of LANTERNS.entries()) {
            const fromEdge = (distance) => (i % 2 ? W - distance : distance);
            const swing = Math.sin(t * 1.6 + i) * 0.1;
            const v = still ? settle(t, 7 + i * 0.08, 8.5 + i * 0.08) : 0;
            const arrived = back(seg(t, 0.05 + i * 0.09, 0.6 + i * 0.09), 1.4);
            const litAt = 1.5 + i * 0.34;
            const flicker = 0.14 * (1 - v) * (1 - Math.sin(t * 19 + i * 3) * Math.sin(t * 7 + i));
            const lit = seg(t, litAt, litAt + 0.15) * (1 - flicker);
            // The ones on the ground stay, smaller, in the corners. The others go back up
            const leaves = 1.3 * easeIn(seg(t, 7 + i * 0.05, 8 + i * 0.05));
            const place = still
                ? {
                      x: lerp(fromEdge(x), fromEdge(still.x), v),
                      y: H - lerp(y - (1 - arrived) * 320, 54 * still.s, v),
                      s: lerp(s, still.s, v),
                      r: Math.sin(t * 3 + i) * 0.02 * (1 - v),
                  }
                : { x: fromEdge(x), y: y - (1 - arrived + leaves) * 520, s, r: swing };
            glow(c, place.x, place.y, lerp(210, 150, v) * place.s, '#ffa51f', lerp(0.85, 0.7, v) * lit);
            if (!still) at(c, { ...place, s: 1 }, () => stroke(c, 'M0-50V-620', '#8a7ba6', 3));
            at(c, place, () => pumpkin(c, lit));
            burst(c, t - litAt, {
                x: place.x,
                y: place.y - 20,
                n: 14,
                v: 520,
                minV: 0.5,
                g: 90,
                drag: 3,
                life: 0.9,
                size: [3, 5],
                colors: ['#ffb52e', '#ff8a1f'],
                kind: 'spark',
                seed: 900 + i,
            });
        }
        at(c, { a: 1 - seg(t, 6.8, 8.4) }, () =>
            bothSides(c, W, (side) =>
                flow(c, t, {
                    key: `embers${side}`,
                    n: 36,
                    x: [0, 520],
                    from: 2,
                    to: 7,
                    speed: [60, 130],
                    size: [5, 11],
                    colors: ['#ff9a1f', '#ffbf3d', '#f7651b'],
                    kind: 'dot',
                    sway: 34,
                    H,
                })
            )
        );
    },
});
//#endregion
