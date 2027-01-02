// Paths of the season shapes (seasons.js), in a square of this side
export const SHAPE_BOX = 40;
export const seasonPaths = {
    // One of the 3 arms of a crystal, the others are the same path rotated
    crystalArm: 'M18.5 5H21.5V35H18.5Z',
    crystalTips: 'M20 0L24.5 6L20 12L15.5 6ZM20 40L24.5 34L20 28L15.5 34Z',
    dot: 'M11 20a9 9 0 1 0 18 0a9 9 0 1 0 -18 0Z',
    // Lopsided and without a notch at the tip: with one, it looks like a heart
    petal: 'M9 37C2 24 6 8 20 4C32 1 38 10 34 20C30 30 20 36 9 37Z',
    petalFold: 'M9 37C20 36 30 30 34 20C36 14 35 9 32 6C31 18 22 29 9 37Z',
    glowHalo: 'M1 20a19 19 0 1 0 38 0a19 19 0 1 0 -38 0Z',
    glowRing: 'M8 20a12 12 0 1 0 24 0a12 12 0 1 0 -24 0Z',
    glowCore: 'M14 20a6 6 0 1 0 12 0a6 6 0 1 0 -12 0Z',
    leafStem: 'M19 36L21 36L21 40L19 40Z',
    leafLeft: 'M20 2C4 10 3 27 20 37C27 27 27 12 20 2Z',
    leafRight: 'M20 2C36 10 37 27 20 37C13 27 13 12 20 2Z',
};
