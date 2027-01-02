/**
 * Planned activities of a chatter. Odoo only renders the unfolded ones, with their number in a badge otherwise.
 */
export function countActivities(chatter) {
    const list = chatter.querySelector('.o-mail-ActivityList');
    if (!list) return 0;
    const activities = list.querySelectorAll('.o-mail-Activity').length;
    return activities || Number.parseInt(list.querySelector('.badge')?.textContent, 10) || 0;
}

/**
 * Tells when a message arrives while the chatter is hidden. The newest message is the first one of the thread.
 * Odoo makes a new thread element for each record, so the messages of the next record are not news.
 */
export class MessageWatcher {
    constructor() {
        this.seen = new WeakMap();
    }

    update(chatter, isHidden) {
        const thread = chatter.querySelector('.o-mail-Thread');
        if (!thread) return false;

        const seen = this.seen.get(thread) ?? { newest: null, hasNews: false };
        const newest = thread.querySelector('.o-mail-Message');
        if (!isHidden) seen.hasNews = false;
        // The first messages are the history of the record: Odoo shows a thread as empty until it has read them
        else if (newest && newest !== seen.newest && seen.newest?.isConnected) seen.hasNews = true;

        seen.newest = newest;
        this.seen.set(thread, seen);
        return seen.hasNews;
    }
}
