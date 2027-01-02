/**
 * Drawing helpers of the festive scenes. A scene only depends on the time: the same second always gives the same drawing,
 * so its last frame can be painted alone, as a still design.
 */

// Before the fonts of the system: Odoo pages may have it
const FONT = 'Roboto, system-ui, sans-serif';
const TAU = Math.PI * 2;

// The colours of the Odoo app icons
export const C = {
    plum: '#985184',
    plumD: '#6b3a5e',
    yellow: '#fbb945',
    orange: '#f78613',
    red: '#f86126',
    pink: '#fc868b',
    rose: '#f5565f',
    teal: '#1ad3bb',
    blue: '#2ebcfa',
    navy: '#144496',
    gold: '#f2ae1c',
    goldD: '#c67c05',
    white: '#ffffff',
};

//#region Time
export const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
export const lerp = (from, to, u) => from + (to - from) * u;
// 0 before a, 1 after b
export const seg = (t, a, b) => clamp((t - a) / (b - a));
export const easeOut = (u) => 1 - (1 - u) ** 3;
export const easeIn = (u) => u ** 3;
export const easeInOut = (u) => (u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2);
// Goes a little too far, then comes back
export const back = (u, s = 1.7) => 1 + (s + 1) * (u - 1) ** 3 + s * (u - 1) ** 2;
// From the show (0) to its still design (1)
export const settle = (t, a, b) => easeInOut(seg(t, a, b));
// The time slows down between a and b, then stops: what sways comes to rest
export const calm = (t, a, b) => {
    if (t < a) return t;
    const u = seg(t, a, b);
    return a + (b - a) * (u - (u * u) / 2);
};
//#endregion

//#region Random: always the same numbers for the same key
export function rng(seed) {
    let a = Math.imul(seed, 2654435761) >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const cache = new Map();
export function memo(key, make) {
    if (!cache.has(key)) cache.set(key, make());
    return cache.get(key);
}

// A fixed list of n random items. Never a position from the right edge in it: the window can be resized
export const many = (key, n, make) =>
    memo(`many-${key}`, () => {
        const random = rng([...`${key}`].reduce((a, char) => (Math.imul(a, 31) + char.charCodeAt(0)) | 0, 7));
        const range = (min, max) => min + (max - min) * random();
        return Array.from({ length: n }, (_, i) => make(range, i));
    });
//#endregion

//#region Shapes
export function at(c, { x = 0, y = 0, r = 0, s = 1, sx = s, sy = s, a = 1 }, draw) {
    if (a <= 0 || !sx || !sy) return;
    c.save();
    c.translate(x, y);
    if (r) c.rotate(r);
    if (sx !== 1 || sy !== 1) c.scale(sx, sy);
    c.globalAlpha *= a;
    draw(c);
    c.restore();
}

// The same drawing on the left, then mirrored on the right
export function bothSides(c, W, draw) {
    for (const side of [1, -1]) at(c, { x: side > 0 ? 0 : W, sx: side, sy: 1 }, () => draw(side));
}

// Comes up from the bottom of the screen
export function rise(c, t, from, height, draw) {
    const u = easeOut(seg(t, from, from + 1.5));
    if (u) at(c, { y: height * (1 - u) }, draw);
}

function withAlpha(c, a, draw) {
    const before = c.globalAlpha;
    c.globalAlpha = before * a;
    draw();
    c.globalAlpha = before;
}

const toPath = (d) => (typeof d === 'string' ? memo(`path-${d}`, () => new Path2D(d)) : d);

export function fill(c, d, color, a = 1, rule = 'nonzero') {
    withAlpha(c, a, () => {
        c.fillStyle = color;
        c.fill(toPath(d), rule);
    });
}

export function stroke(c, d, color, width = 2, a = 1) {
    withAlpha(c, a, () => {
        c.strokeStyle = color;
        c.lineWidth = width;
        c.lineCap = c.lineJoin = 'round';
        c.stroke(toPath(d));
    });
}

export function oval(c, x, y, rx, ry, color, a = 1, r = 0) {
    if (rx <= 0 || ry <= 0 || a <= 0) return;
    withAlpha(c, a, () => {
        c.fillStyle = color;
        c.beginPath();
        c.ellipse(x, y, rx, ry, r, 0, TAU);
        c.fill();
    });
}

export const dot = (c, x, y, r, color, a = 1) => oval(c, x, y, r, r, color, a);

export function box(c, x, y, w, h, r, color) {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
}

export function poly(points, close = false) {
    const path = new Path2D();
    for (const [x, y] of points) path.lineTo(x, y);
    if (close) path.closePath();
    return path;
}

export function circle(r) {
    const path = new Path2D();
    path.arc(0, 0, r, 0, TAU);
    return path;
}

export function text(c, string, x, y, size, color, { weight = 900, spacing = 0, outline = 0 } = {}) {
    c.font = `${weight} ${size}px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.letterSpacing = `${spacing}px`;
    if (outline) {
        c.lineJoin = 'round';
        c.lineWidth = outline;
        c.strokeStyle = color;
        c.strokeText(string, x, y);
    }
    c.fillStyle = color;
    c.fillText(string, x, y);
    c.letterSpacing = '0px';
}

export function glow(c, x, y, r, color, a = 1) {
    if (a <= 0 || r <= 0) return;
    const gradient = c.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, color);
    gradient.addColorStop(0.35, `${color}88`);
    gradient.addColorStop(1, `${color}00`);
    dot(c, x, y, r, gradient, a);
}

export function star(c, x, y, s, color) {
    at(c, { x, y, s: s / 10 }, () => fill(c, 'M0-10L2.2-2.2L10 0L2.2 2.2L0 10L-2.2 2.2L-10 0L-2.2-2.2Z', color));
}

// Points of a text, to draw it with sparks
export function textDots(string, size, step) {
    return memo(`dots-${string}-${size}-${step}`, () => {
        const canvas = new OffscreenCanvas(size * string.length, size * 1.2);
        const c = canvas.getContext('2d', { willReadFrequently: true });
        text(c, string, canvas.width / 2, canvas.height / 2, size, '#000');
        const { data } = c.getImageData(0, 0, canvas.width, canvas.height);
        const dots = [];
        for (let y = 0; y < canvas.height; y += step) {
            for (let x = 0; x < canvas.width; x += step) {
                const isInk = data[(y * canvas.width + x) * 4 + 3] > 128;
                if (isInk) dots.push([x - canvas.width / 2, y - canvas.height / 2]);
            }
        }
        return dots;
    });
}
//#endregion

//#region Particles
function particle(c, kind, p, size, t) {
    if (typeof kind === 'function') return kind(c, size, p.i);
    if (kind === 'dot') return dot(c, 0, 0, size / 2, p.color);
    // Paper, turning over as it falls
    c.scale(1, Math.cos(p.flip + t * p.turn));
    box(c, -size / 2, -size / 3, size, size / 1.5, 1.5, p.color);
}

/**
 * @param {number} t - seconds since the burst
 * @param {object} options
 * @param {number} options.angle - degrees, 0 to the right, -90 up
 * @param {number} options.drag - how fast the air stops the pieces
 * @param {'paper'|'dot'|'spark'} options.kind
 */
export function burst(c, t, options) {
    const { x, y, n, v, angle = -90, spread = 360, g, drag = 2, life, size, colors, kind = 'paper', seed } = options;
    if (t < 0 || t > life * 1.25) return;
    const pieces = many(`burst-${seed}-${n}`, n, (r, i) => ({
        a: r(-0.5, 0.5),
        v: r(options.minV ?? 0.25, 1),
        s: r(0, 1),
        life: r(0.7, 1.25),
        flip: r(0, TAU),
        turn: r(4, 12),
        color: colors[Math.floor(r(0, 1000)) % colors.length],
        spin: r(-4, 4),
        i,
    }));
    const flown = (time) => 1 - Math.exp(-drag * time);
    for (const p of pieces) {
        const u = t / (life * p.life);
        if (u >= 1) continue;
        const angleOf = ((angle + p.a * spread) * Math.PI) / 180;
        const where = (time) => [
            x + (Math.cos(angleOf) * v * p.v * flown(time)) / drag,
            y + (Math.sin(angleOf) * v * p.v * flown(time)) / drag + (g / drag) * (time - flown(time) / drag),
        ];
        const [px, py] = where(t);
        const width = lerp(...size, p.s);
        const a = Math.min(1, (1 - u) * 2.5);
        if (kind === 'spark') stroke(c, poly([where(Math.max(0, t - 0.07)), [px, py]]), p.color, width, a);
        else at(c, { x: px, y: py, r: p.flip + p.spin * t, a }, () => particle(c, kind, p, width, t));
    }
}

// Particles that rise from the bottom, between two moments
export function flow(c, t, { key, n, from, to, speed, x, size, colors = [C.white], kind, sway, H }) {
    for (const p of many(`flow-${key}`, n, (r, i) => ({
        t: r(0, 1),
        x: r(0, 1),
        v: r(0, 1),
        s: r(0, 1),
        spin: r(-2, 2),
        color: colors[Math.floor(r(0, 1000)) % colors.length],
        ph: r(0, TAU),
        i,
    }))) {
        const age = t - lerp(from, to, p.t);
        const y = H + 40 - lerp(...speed, p.v) * age;
        if (age < 0 || y < -60) continue;
        at(
            c,
            {
                x: lerp(...x, p.x) + Math.sin(p.ph + age * 2) * sway,
                y,
                r: p.spin * age,
                a: Math.min(1, (y + 60) / 120),
            },
            () => particle(c, kind, p, lerp(...size, p.s), age)
        );
    }
}

// A rocket that leaves the bottom at t = -rising and bursts in x, y at t = 0
export function firework(c, t, { x, y, colors, size = 1, seed, rising, n = 70, H }) {
    if (t < -rising) return;
    if (t < 0) {
        const height = (time) => lerp(H + 20, y, easeOut(clamp(1 + time / rising)));
        stroke(
            c,
            poly([
                [x, height(t - 0.09)],
                [x, height(t)],
            ]),
            colors[0],
            5
        );
        return;
    }
    glow(c, x, y, 260 * size * easeOut(seg(t, 0, 0.25)), colors[0], 0.5 * (1 - seg(t, 0, 0.5)));
    const sparks = { x, y, g: 150, drag: 2.2, kind: 'spark' };
    burst(c, t, { ...sparks, n, v: 620 * size, minV: 0.75, life: 1.5, size: [3, 6], colors, seed });
    burst(c, t - 0.05, {
        ...sparks,
        n: Math.round(n / 2),
        v: 360 * size,
        minV: 0.5,
        life: 1.3,
        size: [3, 5],
        colors: colors.toReversed(),
        seed: seed + 500,
    });
}
//#endregion
