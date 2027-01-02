const LINE_CLASSES = ['is-line-before', 'is-line-after', 'is-over'];

// Ids with one of them moved right before or after another
export function placeBeside(ids, id, targetId, after) {
    const others = ids.filter((other) => other !== id);
    return others.toSpliced(others.indexOf(targetId) + (after ? 1 : 0), 0, id);
}

/**
 * Native drag and drop of the items of a list ([draggable="true"][data-id]). The half of the item under the pointer
 * says before or after it, a line shows that place, and the drop uses the place shown.
 * A [data-drop] element is dropped onto as a whole ("is-over").
 * The listeners are on the list, so its items can be drawn again at any time.
 *
 * @param {HTMLElement} list
 * @param {object} options
 * @param {(id: string, target: HTMLElement) => boolean} [options.canDrop]
 * @param {(id: string, target: HTMLElement, after: boolean) => void} options.onDrop
 * @param {(id: string) => void} [options.onStart]
 */
export function setupReorder(list, { canDrop = () => true, onDrop, onStart }) {
    let dragged = null;
    let place = null;

    const itemOf = (element) => element.closest('[draggable="true"][data-id]');

    const findPlace = (event) => {
        if (!dragged) return null;
        const target = event.target.closest('[data-drop]') ?? itemOf(event.target);
        if (!target || target.dataset.id === dragged || !canDrop(dragged, target)) return null;
        if ('drop' in target.dataset) return { target, after: false };

        const { top, height } = target.getBoundingClientRect();
        const after = event.clientY >= top + height / 2;
        // Right beside the dragged item: it would not move
        const neighbour = after ? target.nextElementSibling : target.previousElementSibling;
        if (neighbour?.dataset.id === dragged) return null;
        return { target, after };
    };

    const show = (next) => {
        for (const element of list.querySelectorAll(LINE_CLASSES.map((name) => `.${name}`).join()))
            element.classList.remove(...LINE_CLASSES);
        place = next;
        if (!place) return;
        const { target, after } = place;
        if ('drop' in target.dataset) {
            target.classList.add('is-over');
            return;
        }
        // Between two items, the same line whichever one is under the pointer
        const following = after && target.nextElementSibling;
        if (following && itemOf(following) === following) following.classList.add('is-line-before');
        else target.classList.add(after ? 'is-line-after' : 'is-line-before');
    };

    const end = () => {
        show(null);
        list.querySelector('.is-dragging')?.classList.remove('is-dragging');
        dragged = null;
    };

    list.addEventListener('dragstart', (event) => {
        const item = itemOf(event.target);
        if (!item) return;
        onStart?.(item.dataset.id);
        dragged = item.dataset.id;
        event.dataTransfer.effectAllowed = 'move';
        // A type of its own: a text field must not take the id
        event.dataTransfer.setData('application/x-joorney-row', dragged);
        item.classList.add('is-dragging');
    });
    list.addEventListener('dragover', (event) => {
        show(findPlace(event));
        if (!place) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
    });
    list.addEventListener('dragleave', (event) => {
        if (!list.contains(event.relatedTarget)) show(null);
    });
    list.addEventListener('drop', (event) => {
        if (!place) return;
        event.preventDefault();
        const [id, { target, after }] = [dragged, place];
        // Now: the items drawn after the drop can take the dragged one away before its "dragend"
        end();
        onDrop(id, target, after);
    });
    list.addEventListener('dragend', end);
}
