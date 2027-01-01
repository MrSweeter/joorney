export const store = {
    tour_features: false,
    tour_features_version: 2,
    step_features_find: false,
    step_features_default: false,
};

const TOOLS = '#joorney-features [data-role="tools"]';

export const steps = {
    step_features_find: {
        id: 'step_features_find',
        nameKey: 'checklist_features_find_name',
        descriptionKey: 'checklist_features_find_description',
        trigger: [
            { selector: TOOLS, run: 'input' },
            { selector: TOOLS, run: 'click', conditional: (e) => e.target.closest('[data-category]') },
        ],
        next: 'step_features_default',
    },
    step_features_default: {
        id: 'step_features_default',
        nameKey: 'checklist_features_default_name',
        descriptionKey: 'checklist_features_default_description',
        // The first selector is what the walk points at, the step completes on the choice made in its menu
        trigger: [
            { selector: '#joorney-features [data-action="mode"]' },
            { selector: '.joorney-mode-menu [role="menuitemradio"]', run: 'click' },
        ],
    },
};
