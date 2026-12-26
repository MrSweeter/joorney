import ContentFeature from '../../generic/content.js';
import Confetti from '../../utils/confetti.js';
import configuration from './configuration.js';

let starsConfetti;
const hoveredPriorities = new WeakMap();

export default class StarringPriorityEffectContentFeature extends ContentFeature {
    constructor() {
        super(configuration);
        starsConfetti = new Confetti();
        this.defaultsStar = {
            spread: 360,
            ticks: 50,
            gravity: 0,
            decay: 0.94,
            startVelocity: 5,
            shapes: ['star'],
            colors: ['FFE400', 'FFBD00', 'E89400', 'FFCA6C', 'FDFFB8'],
        };
        this.onMouseOver = this.onMouseOver.bind(this);
        this.onClick = this.onClick.bind(this);

        document.addEventListener('mouseover', this.onMouseOver, true);
    }

    async loadFeature(_url) {
        document.addEventListener('click', this.onClick, true);
    }

    unload() {
        super.unload();
        document.removeEventListener('mouseover', this.onMouseOver, true);
        document.removeEventListener('click', this.onClick, true);
    }

    // Odoo fills the stars up to the hovered one: the priority of the record is only readable before that
    onMouseOver(event) {
        if (this.unloadIfOrphaned()) return;
        const widget = event.target.closest?.('.o_priority');
        if (!widget || widget.contains(event.relatedTarget)) return;
        hoveredPriorities.set(widget, this.readPriority(widget));
    }

    readPriority(widget) {
        // [ODOO] 20.0+ oi-filled instead of fa-star
        return widget.querySelectorAll('.o_priority_star:is(.fa-star, .oi-filled)').length;
    }

    onClick(event) {
        if (this.unloadIfOrphaned()) return;
        // Read-only stars are <span>
        const star = event.target.closest?.('.o_priority_star:not(span)');
        const widget = star?.closest('.o_priority');
        if (!widget) return;

        const clicked = Array.from(widget.querySelectorAll('.o_priority_star')).indexOf(star) + 1;
        // Not hovered with a keyboard click
        const isHovered = widget.matches(':hover');
        const current = isHovered ? hoveredPriorities.get(widget) : this.readPriority(widget);
        // As Odoo does: a click on the current priority removes it
        hoveredPriorities.set(widget, clicked === current ? 0 : clicked);

        if (clicked > current) this.generateStars(star);
    }

    generateStars(element) {
        const rect = element.getBoundingClientRect();
        const sizeX = rect.right - rect.left;
        const sizeY = rect.bottom - rect.top;

        const x = (rect.left + sizeX / 2) / window.innerWidth;
        const y = (rect.top + sizeY / 2) / window.innerHeight;
        starsConfetti.reset();
        setTimeout(() => this.shoot(x, y), 0);
        setTimeout(() => this.shoot(x, y), 100);
        setTimeout(() => this.shoot(x, y), 200);
    }

    async shoot(x, y) {
        starsConfetti.fire({
            ...this.defaultsStar,
            particleCount: 1,
            scalar: 0.8,
            shapes: ['star'],
            origin: { x: x, y: y },
        });

        starsConfetti.fire({
            ...this.defaultsStar,
            particleCount: 2,
            scalar: 0.75,
            shapes: ['circle'],
            origin: { x: x, y: y },
        });
    }
}
