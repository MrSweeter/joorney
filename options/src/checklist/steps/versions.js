// Odoo versions come from the remote list: no hard-coded version, an LTS is a x.0 one, any other switch is a sub version
export const store = {
    tour_versions: false,
    tour_versions_version: 1,
    step_versions_addLTSVersion: false,
    step_versions_addSubVersion: false,
    step_versions_checkCompatibility: false,
    step_versions_removeSubVersion: false,
};

export const steps = {
    step_versions_addLTSVersion: {
        id: 'step_versions_addLTSVersion',
        nameKey: 'checklist_versions_addLTSVersion_name',
        descriptionKey: 'checklist_versions_addLTSVersion_description',
        trigger: [{ selector: '#joorney-odoo-versions [role="switch"][data-version$=".0"]', run: 'click' }],
        next: 'step_versions_addSubVersion',
    },
    step_versions_addSubVersion: {
        id: 'step_versions_addSubVersion',
        nameKey: 'checklist_versions_addSubVersion_name',
        descriptionKey: 'checklist_versions_addSubVersion_description',
        trigger: [
            { selector: '#joorney-odoo-versions [role="switch"]:not([data-version$=".0"])', run: 'click' },
            { selector: '#joorney-odoo-dev-versions [role="switch"]', run: 'click' },
            { selector: '#joorney-odoo-versions [role="switch"]', run: 'click' },
        ],
        next: 'step_versions_checkCompatibility',
    },
    step_versions_checkCompatibility: {
        id: 'step_versions_checkCompatibility',
        nameKey: 'checklist_versions_checkCompatibility_name',
        descriptionKey: 'checklist_versions_checkCompatibility_description',
        // Read-only: ticked by hand
        trigger: [{ selector: '.joorney-versions-matrix' }],
        next: 'step_versions_removeSubVersion',
    },
    step_versions_removeSubVersion: {
        id: 'step_versions_removeSubVersion',
        nameKey: 'checklist_versions_removeSubVersion_name',
        descriptionKey: 'checklist_versions_removeSubVersion_description',
        trigger: [
            { selector: '#joorney-odoo-versions [role="switch"]:not([data-version$=".0"])', run: 'click' },
            { selector: '#joorney-odoo-dev-versions [role="switch"]', run: 'click' },
            { selector: '#joorney-odoo-versions [role="switch"]', run: 'click' },
        ],
    },
};
