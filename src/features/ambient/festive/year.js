import {
    at,
    back,
    bothSides,
    box,
    burst,
    C,
    calm,
    circle,
    clamp,
    dot,
    easeIn,
    easeOut,
    fill,
    firework,
    flow,
    glow,
    lerp,
    many,
    memo,
    oval,
    poly,
    rise,
    rng,
    seg,
    settle,
    star,
    stroke,
    text,
    textDots,
} from './draw.js';

const TAU = Math.PI * 2;
const GOLD = [C.gold, C.goldD, '#ffcf4a', '#e09510'];

// A random direction and two random numbers for each point of a text
const scatter = (key, dots, seed) =>
    memo(`scatter-${key}`, () => {
        const random = rng(seed);
        return dots.map(() => [random() * TAU, random(), random()]);
    });

// Two digits on each side, the apps in the middle
const digitX = (i, near, gap, W) => (i < 2 ? near + i * gap : W - near - (3 - i) * gap);

// Glitter falls, and lands as a small year: the still design of the countdown and of New Year
function yearLands(c, t, year, { W, H }) {
    const fallTo = (i, y) => {
        const late = ((i * 0.618) % 1) * 1.1;
        const u = seg(t, late, late + 0.75);
        return u ? y - 520 * (1 - u * u) : undefined;
    };
    for (const [i, p] of many('glitter', 260, (r) => ({
        x: r(0, 1) * r(0.3, 1) * 430,
        y: r(0, 1),
        s: r(3, 6.5),
    })).entries()) {
        const y = fallTo(i, H + 2 - p.y * 26 * (1 - p.x / 430));
        if (y) dot(c, i % 2 ? p.x : W - p.x, y, p.s, GOLD[i % 4]);
    }
    for (const [i, digit] of [...`${year}`].entries()) {
        for (const [k, [dx, dy]] of textDots(digit, 190, 8).entries()) {
            const x = digitX(i, 75, 118, W) + dx;
            const y = fallTo(k + i, H - 92 + dy);
            if (!y) continue;
            dot(c, x, y, 3.9, GOLD[(k * 7) % 4]);
            if (k % 29 === 3) star(c, x, y, 14, '#ffdf7d');
        }
    }
}

//#region Countdown
const COLORS = [
    [C.rose, '#ffb26b'],
    [C.yellow, C.red],
    [C.blue, '#9a8fd6'],
    ['#21b799', C.yellow],
    ['#c05be0', C.pink],
    [C.orange, C.rose],
];

// One second: the sparks gather as a digit, then leave. Drawn around 0, 0
function digit(c, u, left) {
    const isLong = left > 9;
    const size = isLong ? 430 : 560;
    const dots = textDots(`${left}`, size, isLong ? 16 : 19);
    const [color, other] = COLORS[left % COLORS.length];
    const gather = back(seg(u, 0, 0.34), 1.1);
    const leave = easeIn(seg(u, 0.76, 1));
    glow(c, 0, 0, 430, color, 0.28 * gather * (1 - leave));
    // A light ground, or the app icons show between the sparks
    at(c, { a: 0.86 * seg(u, 0.22, 0.36) * (1 - seg(u, 0.74, 0.84)) }, () =>
        text(c, `${left}`, 0, 10, size, '#fff6ea', { outline: size * 0.05 })
    );
    for (const [i, [angle, distance, k]] of scatter(`digit-${left}`, dots, left + 3).entries()) {
        const [x, y] = dots[i];
        const far = (1 - gather) * (380 + distance * 320) + leave * (160 + distance * 420);
        const radius = (isLong ? 7.4 : 8.6) * (1 + Math.sin(u * 13 + angle * 5) * 0.2);
        dot(
            c,
            x + Math.cos(angle) * far,
            10 + y + Math.sin(angle) * far + leave * leave * 130,
            radius * (0.5 + 0.5 * clamp(gather)) * (1 - leave * 0.7),
            k > 0.45 ? color : other,
            clamp(u * 6) * (1 - leave)
        );
    }
}

/**
 * @param {{ left: number, year: number }} data - left: seconds before midnight, negative after it. year: the new one
 */
export const countdown = ({ left, year }) => ({
    duration: Math.max(0, left + 5.6),
    // Before, there is no year to show
    stillFrom: left,
    draw(c, t, size) {
        const { W, H, hasSides } = size;
        // Sized on the whole window, not on the space beside the apps
        const s = Math.min(W, H) / 860;
        const seconds = t - left;
        at(c, { x: W / 2, y: H / 2, s }, () => {
            if (seconds < 0) {
                const current = Math.ceil(-seconds);
                digit(c, 1 - (-seconds - (current - 1)), current);
                const ring = new Path2D();
                ring.arc(0, 0, 372, -TAU / 4, -TAU / 4 + TAU * Math.min(1, -seconds / 10));
                stroke(c, ring, C.plum, 9, 0.85 * seg(t, 0, 0.4));
            }
            burst(c, seconds, {
                x: 0,
                y: 0,
                n: 180,
                v: 2300,
                minV: 0.3,
                g: 260,
                drag: 2.4,
                life: 2,
                size: [4, 8],
                colors: [C.gold, C.rose, C.blue, C.plum],
                kind: 'spark',
                seed: 201,
            });
        });
        for (const [i, f] of many('finale', 11, (r, k) => ({
            x: k % 3 === 2 ? r(0.34, 0.66) : r(0.06, 0.29),
            y: r(0.14, 0.5),
            start: k * 0.27 + r(0.1, 0.22),
            s: r(0.95, 1.45),
        })).entries()) {
            firework(c, seconds - f.start, {
                x: W * (i % 2 ? f.x : 1 - f.x),
                y: H * f.y,
                colors: COLORS[i % COLORS.length],
                size: f.s * s,
                seed: 400 + i,
                rising: 0.55,
                n: 80,
                H,
            });
        }
        if (hasSides) yearLands(c, seconds - 3.4, year, size);
    },
});
//#endregion

//#region New Year
/** @param {{ year: number }} data */
export const yearInGold = ({ year }) => ({
    duration: 9.5,
    draw(c, t, size) {
        const { W, H } = size;
        const middle = 0.465 * H;
        for (const [i, char] of [...`${year}`].entries()) {
            const x = digitX(i, 145, 245, W);
            const born = 1 + i * 0.5;
            if (t < born) {
                firework(c, t - born, { x, y: middle, colors: GOLD, seed: 420 + i, rising: 0.9, H });
                continue;
            }
            const halo = 0.8 * (1 - seg(t, born, born + 0.9)) + 0.14 * (1 - seg(t, 6, 7));
            // Smaller beside the apps
            glow(c, x, middle, (i === 1 || i === 2 ? 190 : 260) * easeOut(seg(t, born, born + 0.3)), '#ffc53d', halo);

            const dots = textDots(char, 400, 14);
            const open = back(seg(t, born, born + 0.55), 0.9);
            for (const [k, [ph, late, speed]] of scatter(`year-${i}-${char}`, dots, i + 31).entries()) {
                const [dx, dy] = dots[k];
                const fall = Math.max(0, t - 6 - late * 1.7);
                // In shares of the height: all of it has left the screen at the end, in a high window too
                const drop = (fall * (0.07 + speed * 0.14) + 0.175 * fall * fall) * H;
                const px = x + dx * open + Math.sin(fall * 2.4 + ph) * 24 * Math.min(1, fall);
                const py = middle + dy * open + drop;
                if (py > H + 20) continue;
                const twinkle = 0.62 + 0.38 * Math.sin(t * (5 + speed * 6) + ph);
                dot(c, px, py, 4.9 + 2.5 * twinkle, GOLD[(k * 7) % 4], 0.7 + 0.3 * twinkle);
                if (k % 13 === 0) star(c, px, py, 20 * Math.max(0, Math.sin(t * 4 + ph * 3)), '#ffd75e');
            }
            burst(c, t - born, {
                x,
                y: middle,
                n: 60,
                v: 700,
                minV: 0.6,
                g: 260,
                drag: 2.2,
                life: 1.4,
                size: [3, 6],
                colors: GOLD,
                kind: 'spark',
                seed: 420 + i,
            });
        }
        yearLands(c, t - 7.1, year, size);
    },
});
//#endregion

//#region New Year's Eve
const PLANET =
    'M256 128C256 198.692 198.692 256 128 256C97.2015 256 68.9436 245.123 46.8584 227H136C139.314 227 142 224.314 142 221C142 217.686 139.314 215 136 215H34.111C29.4928 210.019 25.2663 204.669 21.4802 199H109C112.314 199 115 196.314 115 193C115 189.686 112.314 187 109 187H14.3789C11.7049 181.861 9.36937 176.518 7.40178 171H109C112.314 171 115 168.314 115 165C115 161.686 112.314 159 109 159H3.7795C2.48247 153.786 1.50516 148.445 0.86959 143H45C48.3137 143 51 140.314 51 137C51 133.686 48.3137 131 45 131H0.0344653C0.0115302 130.003 0 129.003 0 128C0 57.3076 57.3076 0 128 0C198.692 0 256 57.3076 256 128ZM183.111 40.8889C183.111 52.671 173.56 62.2222 161.778 62.2222C149.996 62.2222 140.444 52.671 140.444 40.8889C140.444 29.1068 149.996 19.5556 161.778 19.5556C173.56 19.5556 183.111 29.1068 183.111 40.8889ZM229.333 115.556C233.261 115.556 236.444 112.372 236.444 108.444C236.444 104.517 233.261 101.333 229.333 101.333C225.406 101.333 222.222 104.517 222.222 108.444C222.222 112.372 225.406 115.556 229.333 115.556Z';
const TILT = 0.24;
// Top of the bottle, from the corner of the screen
const NECK = { x: 120 + Math.sin(TILT) * 470, y: 20 - Math.cos(TILT) * 470 };

function bubble(c, size, i) {
    dot(c, 0, 0, size / 2, i % 3 ? '#f6c64c' : '#e8a51f', 0.34);
    stroke(c, circle(size / 2), '#d9920f', 2, 0.85);
    dot(c, -size * 0.16, -size * 0.16, size * 0.1, C.white, 0.95);
}

function cork(c) {
    box(c, -21, -10, 42, 40, 6, '#d9a066');
    box(c, -27, -30, 54, 28, 12, '#c98745');
}

// side: the right one is mirrored, but not the logo on its label
function bottle(c, side, isClosed) {
    fill(c, 'M-78 40V-190C-78-262-31-270-29-345V-452H29V-345C31-270 78-262 78-190V40Z', '#1f7a55');
    fill(c, 'M22 40V-190C22-262 8-270 8-345V-452H29V-345C31-270 78-262 78-190V40Z', '#12543a', 0.7);
    fill(c, 'M-58 30V-186C-58-222-40-240-32-262V-232C-42-214-44-200-44-180V30Z', C.white, 0.3);
    fill(c, 'M-34-468H34V-352C12-334-12-334-34-352Z', C.gold);
    fill(c, 'M10-468H34V-352C26-344 18-341 10-339Z', C.goldD, 0.7);
    box(c, -78, -168, 156, 112, 0, '#fff6dd');
    box(c, -78, -168, 156, 9, 0, C.gold);
    box(c, -78, -65, 156, 9, 0, C.gold);
    at(c, { y: -112, sx: (side * 31) / 128, sy: 31 / 128 }, () => {
        c.translate(-128, -128);
        const sunset = c.createLinearGradient(0, 0, 0, 256);
        sunset.addColorStop(0, '#E8C446');
        sunset.addColorStop(1, '#FF6B00');
        fill(c, PLANET, sunset, 1, 'evenodd');
    });
    if (isClosed) at(c, { y: -490 }, () => cork(c));
}

function flute(c, t) {
    stroke(c, 'M0 118V250', '#a9b7d6', 9);
    oval(c, 0, 254, 66, 11, '#a9b7d6');
    oval(c, 0, 251, 52, 6, '#e4ebfa');
    fill(c, 'M-52-140C-60 20-40 104 0 124C40 104 60 20 52-140Z', '#dfe9fb', 0.6);
    c.save();
    c.clip(new Path2D('M-50-140C-56 18-38 98 0 117C38 98 56 18 50-140Z'));
    fill(c, 'M-80-78H80V160H-80Z', '#f7c544');
    fill(c, 'M12-78H80V160H12Z', '#e59d17', 0.5);
    stroke(c, 'M-80-78H80', '#fff3c9', 10);
    for (let i = 0; i < 16; i++) {
        dot(c, Math.sin(i * 37) * 32, 110 - ((t * 75 + i * 47) % 185), 3 + (i % 3), '#fffbe8', 0.9);
    }
    c.restore();
    stroke(c, 'M-52-140C-60 20-40 104 0 124C40 104 60 20 52-140', '#93a5cb', 4);
    fill(c, 'M-38-120C-43 0-34 60-20 84C-27 40-30-40-27-120Z', C.white, 0.55);
}

// since: seconds after the pop
function corkPops(c, since, neckY) {
    for (let i = 0; i < 30; i++) {
        burst(c, since - i * 0.06, {
            x: NECK.x,
            y: neckY,
            n: 8,
            v: 1750 * (1 - i * 0.018),
            minV: 0.5,
            angle: -90 + (TILT * 180) / Math.PI,
            spread: 20 + i * 0.5,
            g: 950,
            drag: 1.6,
            life: 1.5,
            size: [8, 19],
            colors: ['#fff6da', '#ffe394', '#f9cb52', '#efb127'],
            kind: 'dot',
            seed: 500 + i,
        });
    }
    if (since < 0 || since > 3) return;
    at(c, { x: NECK.x + 130 * since, y: neckY - 1050 * since + 620 * since ** 2, r: since * 9, s: 1.2 }, () => cork(c));
    const u = seg(since, 0, 0.35);
    for (let i = 0; i < 10; i++) {
        const angle = TILT - TAU / 4 + (i - 4.5) * 0.3;
        const point = (r) => [NECK.x + Math.cos(angle) * r, neckY + Math.sin(angle) * r];
        stroke(c, poly([point(50 + 130 * u), point(70 + 200 * u)]), C.gold, 8, 1 - u);
    }
}

export const champagne = () => ({
    duration: 9,
    draw(c, t, { W, H }) {
        const v = settle(t, 6.9, 8.4);
        at(c, { a: 1 - seg(t, 6.9, 8.2) }, () =>
            bothSides(c, W, (side) =>
                flow(c, t, {
                    key: `fizz${side}`,
                    n: 80,
                    x: [20, 490],
                    from: 2.1,
                    to: 7.2,
                    speed: [110, 240],
                    size: [8, 28],
                    sway: 18,
                    kind: bubble,
                    H,
                })
            )
        );
        bothSides(c, W, (side) => {
            const isLeft = side > 0;
            // The left one pops first
            const time = isLeft ? t : t - 0.9;
            const since = time - 1.5;
            // The left bottle stays, smaller. The right one leaves its place to the glasses
            const up = back(seg(time, 0.1, 0.8), 1.2) - (isLeft ? 0 : 1.1 * easeIn(seg(t, 6.7, 7.5)));
            const shake = since < 0 ? Math.sin(time * 48) * 0.05 * seg(time, 0.8, 1.5) : 0;
            at(
                c,
                {
                    x: lerp(120 - (1 - up) * 300, isLeft ? 80 : 120, v),
                    y: lerp(H + 20 + (1 - up) * 500, isLeft ? H + 8 : H + 900, v),
                    r: lerp(TILT + shake, 0.14, v),
                    s: lerp(1, 0.52, v),
                },
                () => bottle(c, side, since < 0)
            );
            corkPops(c, since, H + NECK.y);
        });
        rise(c, t, 7.3, 300, () => {
            for (const [x, tilt] of [
                [190, 1],
                [92, -1],
            ]) {
                at(c, { x: W - x, y: H - 142, r: tilt * 0.16, sx: 0.55 * tilt, sy: 0.55 }, () =>
                    flute(c, calm(t, 7.3, 8.9))
                );
            }
        });
        for (const [i, b] of many('fizzstill', 26, (r, k) => ({
            x: k % 2 ? r(150, 330) : r(20, 330),
            y: r(0, 1),
            s: r(7, 20),
        })).entries()) {
            const u = easeOut(seg(t, 7.4 + i * 0.02, 8.4 + i * 0.02));
            at(c, { x: i % 2 ? b.x : W - b.x, y: H - 12 - b.y * 200 + 60 * (1 - u), a: u }, () => bubble(c, b.s, i));
        }
    },
});
//#endregion
