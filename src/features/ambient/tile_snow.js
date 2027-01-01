// Pseudo-elements only: Owl manages the list of tiles, an element added to it could break its updates

const TILE = 70; // Side of .o_app_icon in every supported version ($o-home-menu-app-icon-max-width)
const WHITE = '#fff';
const SHADE = '#9db4d8';
const RIM = '#b9cbe6';
const FLAKE = '#a9bfe2'; // Not white, which vanishes on the light tiles

// The home menu has rows of 6 or 4 tiles: with 5 or 10 variants in turn, no column repeats the same drawing
const CAPS = [
    '-3,4 1,-4 12,-7 24,-6 36,-9 50,-8 62,-6 71,-3 73,4 69,7 63,6 58,7 55,11 50,10 48,7 40,5 32,7 26,6 22,8 20,13 15,13 13,8 7,6 1,8',
    '-3,3 2,-5 14,-8 28,-8 42,-6 56,-7 68,-4 73,3 70,8 64,7 58,5 48,6 43,8 41,13 36,13 34,8 27,6 16,6 11,9 6,10 3,7',
    '-3,4 3,-4 16,-6 30,-9 44,-9 58,-6 69,-4 73,4 71,10 66,11 63,7 54,5 46,6 41,8 36,8 31,5 22,6 18,10 13,10 10,6 3,7',
    '-3,3 1,-5 13,-7 27,-6 40,-8 54,-9 67,-5 73,3 69,7 62,6 56,8 54,14 49,14 47,8 40,5 30,6 24,8 19,7 11,5 7,8 4,11 -1,10',
    '-3,4 2,-4 15,-8 29,-7 43,-9 57,-7 69,-4 73,4 68,7 60,6 50,6 45,7 38,6 31,7 29,11 24,12 21,7 13,5 6,7 0,8',
];
const DRIFTS = [
    '-4,6 -3,-5 8,-13 20,-11 32,-6 46,-3 60,-2 64,1 52,3 38,4 28,7 20,12 12,14 6,20 0,20',
    '74,6 73,-5 62,-12 49,-10 37,-5 24,-3 11,-2 7,1 19,3 33,4 43,8 51,11 60,14 65,19 71,18',
    '-4,5 -2,-6 10,-11 24,-9 38,-5 54,-3 68,-2 70,1 56,3 42,5 33,9 23,9 14,12 8,16 1,15',
    '-4,8 -3,-4 6,-12 17,-12 28,-6 40,-3 50,-2 53,1 42,3 31,4 23,9 15,12 9,18 4,25 -1,23',
    '74,5 72,-6 60,-11 46,-8 31,-5 16,-3 2,-2 0,1 14,3 28,5 38,8 48,9 57,13 63,15 70,14',
];
// Not one out of two: in rows of an even length, a column would get only caps or only drifts
const CAPS_AND_DRIFTS = [
    CAPS[0],
    DRIFTS[0],
    CAPS[1],
    CAPS[2],
    DRIFTS[1],
    DRIFTS[2],
    CAPS[3],
    DRIFTS[3],
    CAPS[4],
    DRIFTS[4],
];
const HEAPS = [
    '-8,56 2,53 13,54 21,59 28,61 36,60 44,60 54,58 64,58 78,60',
    '-8,60 4,59 14,60 24,61 33,59 41,55 51,53 60,55 67,59 78,61',
    '-8,61 3,60 10,57 20,55 30,57 37,61 46,62 56,60 65,55 78,53',
    '-8,54 3,54 10,58 18,61 30,61 42,61 50,59 58,55 67,54 78,57',
    '-8,59 4,57 15,58 23,61 35,61 47,59 55,61 62,60 68,56 78,54',
];
// x,y,radius
const FLAKES = [
    '9,10,1.9 27,6,1.2 47,9,1.6 62,18,2 6,31,1.3 64,38,1.3 12,48,1.8 56,51,1.2',
    '6,17,1.6 19,7,2 40,5,1.2 60,9,1.8 65,27,1.2 7,40,1.9 61,46,1.8 26,52,1.1',
    '12,6,1.3 33,8,1.8 57,6,1.2 65,15,1.7 5,24,2 63,33,2 9,44,1.2 44,53,1.5',
    '7,8,2 24,11,1.2 51,6,1.9 64,22,1.3 8,29,1.3 65,42,1.8 14,52,1.6 36,4,1.2',
    '15,9,1.8 37,6,1.4 55,12,2 66,7,1.2 5,19,1.2 8,37,1.7 62,30,1.5 60,50,1.9',
];
// Ice feathers. x,y,angle,length
const FROSTS = [
    '0,0,45,27 0,0,14,24 0,0,76,22 70,70,225,17 70,70,195,14',
    '70,0,135,27 70,0,166,24 70,0,104,22 0,70,-45,17 0,70,-15,14',
    '0,0,45,22 0,0,12,26 70,0,135,19 70,0,168,20 70,0,102,15',
    '0,70,-45,25 0,70,-14,23 0,70,-76,21 70,0,135,18 70,0,106,15',
    '70,70,225,25 70,70,194,22 70,70,256,22 0,0,45,19 0,0,74,16',
];

const parse = (text) => text.split(' ').map((item) => item.split(',').map(Number));
const round = (value) => +value.toFixed(1);

// Catmull-Rom spline
function blob(points) {
    const at = (index) => points[(index + points.length) % points.length];
    let path = `M${points[0]}`;
    for (const [index, b] of points.entries()) {
        const [a, c, d] = [at(index - 1), at(index + 1), at(index + 2)];
        path += `C${round(b[0] + (c[0] - a[0]) / 6)} ${round(b[1] + (c[1] - a[1]) / 6)} ${round(c[0] - (d[0] - b[0]) / 6)} ${round(c[1] - (d[1] - b[1]) / 6)} ${c}`;
    }
    return `${path}Z`;
}

function capSVG(points) {
    const path = blob(parse(points));
    return `<path d="${path}" transform="translate(0 1.8)" fill="${SHADE}"/><path d="${path}" fill="${WHITE}" stroke="${RIM}" stroke-width=".7"/>`;
}

function heapSVG(points) {
    const path = blob([...parse(points), [84, 92], [-14, 92]]);
    return `<linearGradient id="g" gradientUnits="userSpaceOnUse" x2="0" y1="56" y2="71"><stop offset=".15" stop-color="${WHITE}"/><stop offset="1" stop-color="#b4c7e6"/></linearGradient><path d="${path}" fill="url(#g)" stroke="${SHADE}" stroke-width="1.1"/>`;
}

function flakesSVG(flakes) {
    const circles = parse(flakes).map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`);
    return `<g fill="${FLAKE}">${circles.join('')}</g>`;
}

function frostSVG(feathers) {
    const paths = parse(feathers).map(([x, y, angle, length]) => {
        let path = `M0 0H${length}`;
        for (let at = 5; at < length - 1; at += 4.5) {
            const barb = round((length - at) * 0.42);
            const rise = round(barb * 0.9);
            path += `M${at} 0l${barb} ${-rise}M${at} 0l${barb} ${rise}`;
        }
        return `<path d="${path}" transform="translate(${x} ${y}) rotate(${angle})"/>`;
    });
    const lines = paths.join('');
    return `<g fill="none" stroke-linecap="round"><g stroke="#6fa6e3" stroke-width="2">${lines}</g><g stroke="#e4f2ff" stroke-width=".9">${lines}</g></g>`;
}

const CAP_BOX = { side: 6, top: 15, height: 42 };
const BALL = { radius: 34.5, height: 76 }; // Its stand goes 4px under the tile, above the name of the app

// From an angle to another, in degrees, clockwise from the right
function arc(radius, from, to) {
    const at = (angle) => {
        const radians = (angle * Math.PI) / 180;
        return `${round(TILE / 2 + radius * Math.cos(radians))} ${round(TILE / 2 + radius * Math.sin(radians))}`;
    };
    return `M${at(from)}A${radius} ${radius} 0 0 1 ${at(to)}`;
}

function ballSVG(points) {
    const { radius } = BALL;
    const circle = `<circle cx="35" cy="35" r="${radius}"`;
    const glass = `<radialGradient id="glass"><stop offset=".78" stop-color="#a9c4ea" stop-opacity="0"/><stop offset="1" stop-color="#8fb0de" stop-opacity=".5"/></radialGradient>${circle} fill="url(#glass)" stroke="${SHADE}" stroke-width="1.3"/>`;
    const light = arc(radius - 5, 192, 238);
    const shine = `<g fill="none" stroke-linecap="round"><path d="${light}" stroke="#8fb0de" stroke-width="4.4" opacity=".55"/><path d="${light}" stroke="${WHITE}" stroke-width="3"/><path d="${arc(radius - 4, 335, 12)}" stroke="#a9c4ea" stroke-width="1.8"/></g>`;
    // In the plum of Odoo's own icons
    const stand =
        '<path d="M14 63.5Q35 69.5 56 63.5L61 71.5Q61.5 74 59 74H11Q8.5 74 9 71.5Z" fill="#985184"/><path d="M12 68.5Q35 73.5 58 68.5L61 71.5Q61.5 74 59 74H11Q8.5 74 9 71.5Z" fill="#6b3a5e"/>';
    return `<clipPath id="ball">${circle}/></clipPath><g clip-path="url(#ball)">${heapSVG(points)}</g>${glass}${shine}${stand}`;
}

function image(content, [x, y, width, height] = [0, 0, TILE, TILE]) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${width} ${height}" width="${width}" height="${height}">${content}</svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

export function tileSnowCSS(design, scope, { radius = 6, liftOnHover = false } = {}) {
    const isCap = design === 'cap';
    const isFrost = design === 'frost';
    const isBall = design === 'ball';
    const drawings = isCap ? CAPS_AND_DRIFTS : isFrost ? FROSTS : HEAPS;
    const tile = '.o_app:not(.joorney-unfocused-app)';
    const app = `${scope} .o_draggable > ${tile}`;
    const variant = (index) => `${scope} .o_draggable:nth-child(${drawings.length}n + ${index + 1}) > ${tile}`;

    // No top nor left: in this centered flex column, they stay where the icon starts, whatever the padding.
    // z-index: the icons have 1 with the canvas of the ambients (html_generator.css)
    const rules = [
        `${app} { position: relative; }`,
        `${app}::before, ${app}::after {
            position: absolute;
            z-index: 2;
            width: ${TILE}px;
            height: ${TILE}px;
            pointer-events: none;
            border-radius: ${radius}px;
            transform: var(--AppSwitcherIcon-transform);
            transform-origin: center bottom;
            transition: var(--AppSwitcherIcon-transition, transform ease-in 0.1s);
        }`,
        `${app}::before { content: ""; }`,
    ];
    if (liftOnHover) {
        rules.push(`${app}:hover::before, ${app}:hover::after { transform: translateY(-2px); }`);
        rules.push(
            `${app}:active::before, ${app}:active::after { transform: translateY(-2px) scale(0.98); transition: none; }`
        );
    }

    if (isCap) {
        const { side, top, height } = CAP_BOX;
        const width = TILE + 2 * side;
        rules.push(
            `${app}::before { width: ${width}px; height: ${height}px; margin-top: ${-top}px; border-radius: 0; transform-origin: center ${top + TILE}px; }`
        );
        for (const [index, points] of drawings.entries()) {
            rules.push(
                `${variant(index)}::before { background-image: ${image(capSVG(points), [-side, -top, width, height])}; }`
            );
        }
        return rules.join('\n');
    }

    if (isFrost) {
        for (const [index, feathers] of drawings.entries()) {
            rules.push(`${variant(index)}::before { background-image: ${image(frostSVG(feathers))}; }`);
        }
        return rules.join('\n');
    }

    rules.push(`${app}::after { content: ""; }`);
    rules.push(`@keyframes joorney-tile-snow { to { background-position-y: ${TILE}px; } }`);
    rules.push(`${app}::before { animation: joorney-tile-snow 9s linear infinite; }`);
    if (isBall) {
        // Not a border-radius on the icon: with its padding, it would cut the drawing of the app to a smaller circle
        rules.push(`${app} .o_app_icon { clip-path: circle(${BALL.radius}px); }`);
        rules.push(`${app}::before { border-radius: 50%; }`);
        rules.push(`${app}::after { height: ${BALL.height}px; border-radius: 0; transform-origin: center ${TILE}px; }`);
    }
    for (const [index, points] of drawings.entries()) {
        rules.push(`${variant(index)}::before {
            background-image: ${image(flakesSVG(FLAKES[index]))};
            animation-duration: ${round(8 + index * 0.7)}s;
            animation-delay: ${round(-1.9 * index)}s;
        }`);
        const front = isBall ? image(ballSVG(points), [0, 0, TILE, BALL.height]) : image(heapSVG(points));
        rules.push(`${variant(index)}::after { background-image: ${front}; }`);
    }
    rules.push(`@media (prefers-reduced-motion: reduce) { ${app}::before { animation: none; } }`);
    return rules.join('\n');
}
