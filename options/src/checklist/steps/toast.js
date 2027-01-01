export const store = {
    tour_toasts: false,
    tour_toasts_version: 1,
    step_toast_showMe_1: false,
    step_toast_switchMode: false,
    step_toast_disableType: false,
    step_toast_showMe_2: false,
};

export const steps = {
    step_toast_showMe_1: {
        id: 'step_toast_showMe_1',
        nameKey: 'checklist_toast_showMe_name',
        descriptionKey: 'checklist_toast_showMe_description',
        trigger: [{ selector: '#joorney-toast-mode-showme', run: 'click' }],
        next: 'step_toast_switchMode',
    },
    step_toast_switchMode: {
        id: 'step_toast_switchMode',
        nameKey: 'checklist_toast_switchMode_name',
        descriptionKey: 'checklist_toast_switchMode_description',
        trigger: ['log', 'small', 'large'].flatMap((mode) => {
            const selector = `#joorney-toast-mode-${mode}`;
            // The arrow keys choose too, without a click
            return [
                { selector, run: 'click' },
                { selector, run: 'keydown', conditional: (e) => e.key.startsWith('Arrow') },
            ];
        }),
        next: 'step_toast_disableType',
    },
    step_toast_disableType: {
        id: 'step_toast_disableType',
        nameKey: 'checklist_toast_disableType_name',
        descriptionKey: 'checklist_toast_disableType_description',
        trigger: [
            { selector: '#joorney-toast-mode-info', run: 'click' },
            { selector: '#joorney-toast-mode-warn', run: 'click' },
            { selector: '#joorney-toast-mode-error', run: 'click' },
            { selector: '#joorney-toast-mode-success', run: 'click' },
        ],
        next: 'step_toast_showMe_2',
    },
    step_toast_showMe_2: {
        id: 'step_toast_showMe_2',
        nameKey: 'checklist_toast_showMe_name',
        descriptionKey: 'checklist_toast_showMe_description',
        trigger: [{ selector: '#joorney-toast-mode-showme', run: 'click' }],
    },
};
