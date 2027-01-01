/** Plays a season (seasons.js): one particle at a time, at a regular pace */
export default class AmbientLoader {
    constructor(ambientConfetti) {
        this.ambientConfetti = ambientConfetti;
        this.request = undefined;
    }

    stop() {
        cancelAnimationFrame(this.request);
        this.ambientConfetti.reset();
    }

    load({ load, count, delay }) {
        this.stop();
        const start = performance.now();
        let left = count;
        let lastShot = start;
        const frame = () => {
            const now = performance.now();
            if (now - lastShot >= delay) {
                this.ambientConfetti.fire(load(now - start));
                lastShot = now;
                left--;
            }
            if (left > 0) this.request = requestAnimationFrame(frame);
        };
        this.request = requestAnimationFrame(frame);
    }
}
