// https://github.com/callumlocke/json-formatter
// Copyright (c) 2023, Callum Locke, BSD 3-Clause License, see LICENSE

export function handleExpanderClick() {
    for (const element of document.getElementsByClassName('expander')) {
        element.onclick = onClickExpander;
    }
}

function onClickExpander(event) {
    event.preventDefault();
    const parent = event.currentTarget.parentNode;

    // Expand or collapse
    if (parent.classList.contains('json-collapsed')) {
        // EXPAND
        if (event.metaKey || event.ctrlKey) {
            const gp = parent.parentNode;
            expand(gp.children, event.shiftKey);
            return;
        }
        expand([parent], event.shiftKey);
        return;
    }

    // COLLAPSE
    if (event.metaKey || event.ctrlKey) {
        const gp = parent.parentNode;
        collapse(gp.children, event.shiftKey);
        return;
    }
    collapse([parent], event.shiftKey);
}

// (CSS shows/hides the contents and hides/shows an ellipsis.)
function collapse(elements, recursive = false) {
    for (const el of elements) {
        setCollapsed(el, true);
        if (recursive) {
            for (const sel of el.getElementsByClassName('jsonEntry')) {
                setCollapsed(sel, true);
            }
        }
    }
}

function expand(elements, recursive = false) {
    for (const el of elements) {
        setCollapsed(el, false);
        if (recursive) {
            for (const sel of el.getElementsByClassName('jsonEntry')) {
                setCollapsed(sel, false);
            }
        }
    }
}

function setCollapsed(entry, collapsed) {
    entry.classList.toggle('json-collapsed', collapsed);
    entry.querySelector(':scope > .expander')?.setAttribute('aria-expanded', String(!collapsed));
}
