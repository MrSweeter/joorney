import ContentFeature from '../../generic/content.js';
import { escapeHTML, stringToHTML } from '../../html_generator.js';
import { t } from '../../utils/i18n.js';
import { clickInMenu } from '../../utils/util.js';
import configuration from './configuration.js';

const buttonClass = 'joorney_follow_unfollow_button';
const buttonLabelClass = 'joorney_follow_unfollow_btn_label';
const mailFollowersButtonClass = 'o-mail-Followers-button';

// Odoo < 20: <i class="fa fa-user|fa-user-o"/>, Odoo 20+: <i class="oi [oi-filled]" data-icon="person"/>
const followedIconClass = 'fa-user';
const unfollowedIconClass = 'fa-user-o';
const followedOdooIconClass = 'oi-filled';
const followersIconSelector = `i.${followedIconClass}, i.${unfollowedIconClass}, i.oi[data-icon="person"]`;

const isOdooIcon = (icon) => icon.classList.contains('oi');
const isFollowedIcon = (icon) => icon.classList.contains(isOdooIcon(icon) ? followedOdooIconClass : followedIconClass);
function setFollowedIcon(icon, followed) {
    if (isOdooIcon(icon)) {
        icon.classList.toggle(followedOdooIconClass, followed);
        return;
    }
    icon.classList.remove(followedIconClass, unfollowedIconClass);
    icon.classList.add(followed ? followedIconClass : unfollowedIconClass);
}

const followLabel = () => t('followUnfollow_follow');
const unfollowLabel = () => t('followUnfollow_unfollow');
const followingLabel = () => t('followUnfollow_following');
// Invisible width holder: the longest label, so the hover swap (Following <-> Unfollow) does not shift the layout
const longestLabel = () =>
    [followLabel(), unfollowLabel(), followingLabel()].reduce((longest, label) =>
        label.length > longest.length ? label : longest
    );

export default class FollowUnfollowContentFeature extends ContentFeature {
    constructor() {
        super(configuration);
        this.handleButtonMutation = this.handleButtonMutation.bind(this);
        this.followButtonObserver = new MutationObserver(this.handleButtonMutation);
    }

    async loadFeature(_url) {
        // The chatter may already be rendered when the feature loads
        this.appendFollowButton();
    }

    unload() {
        super.unload();
        this.followButtonObserver.disconnect();
    }

    async onDocumentDOMChange(mutations) {
        // The followers button can be added alone or inside a bigger subtree (Odoo 20 mounts the whole chatter at once)
        const selector = `button.${mailFollowersButtonClass}`;
        const hasFollowersButton = mutations.some((mutation) =>
            Array.from(mutation.addedNodes).some(
                (node) =>
                    node.nodeType === Node.ELEMENT_NODE && (node.matches(selector) || node.querySelector(selector))
            )
        );
        if (hasFollowersButton) this.appendFollowButton();
    }

    onMouseEnter(e) {
        const label = e.target.querySelector(`.${buttonLabelClass}`);
        label.classList.remove('text-warning');

        if (label.textContent.trim() === followingLabel()) {
            label.classList.add('text-warning');
            label.textContent = unfollowLabel();
        }
    }

    onMouseLeave(e) {
        const label = e.target.querySelector(`.${buttonLabelClass}`);
        label.classList.remove('text-warning');

        if (label.textContent.trim() === unfollowLabel()) label.textContent = followingLabel();
    }

    async onClick(followed, followersButton, icon) {
        const isDone = await clickInMenu({
            menu: '.o-mail-Followers-dropdown',
            getToggler: () => followersButton,
            findItem: (menu) => menu.querySelector(`.o-mail-FollowerList-${followed ? 'unfollowBtn' : 'followBtn'}`),
        });
        if (!isDone) return;
        // Odoo only changes it with the answer of its server
        setFollowedIcon(icon, !followed);
        this.appendFollowButton();
    }

    appendFollowButton() {
        for (const existing of document.querySelectorAll(`.${buttonClass}`)) existing.remove();

        if (document.querySelector('.o-mail-Chatter-follow')) return;

        const mailFollowersButton = document.querySelector(`button.${mailFollowersButtonClass}`);
        const mailFollowersIcon = mailFollowersButton?.querySelector(followersIconSelector);
        if (!mailFollowersIcon) return;

        const followed = isFollowedIcon(mailFollowersIcon);

        const followButton =
            stringToHTML(`<button class="${buttonClass} btn px-0 my-2 ${followed ? 'text-success' : ''}" title="${escapeHTML(followed ? unfollowLabel() : followLabel())}">
            <div class="position-relative">
                <span class="d-flex invisible text-nowrap" aria-hidden="true">${escapeHTML(longestLabel())}</span>
                <span class="${buttonLabelClass} position-absolute end-0 top-0 border-bottom border-warning border-1"> ${escapeHTML(followed ? followingLabel() : followLabel())} </span>
            </div>
        </button>`);

        followButton.addEventListener('mouseenter', this.onMouseEnter);
        followButton.addEventListener('mouseleave', this.onMouseLeave);
        followButton.onclick = () => this.onClick(followed, mailFollowersButton, mailFollowersIcon);

        mailFollowersButton.parentNode.parentNode.insertBefore(followButton, mailFollowersButton.nextSibling);

        this.followButtonObserver.disconnect();
        this.followButtonObserver.observe(mailFollowersIcon, { attributes: true, attributeFilter: ['class'] });
    }

    handleButtonMutation(mutations) {
        if (this.unloadIfOrphaned()) return;
        for (const mutation of mutations) {
            if (mutation.type === 'attributes' && mutation.attributeName === 'class') this.appendFollowButton();
        }
    }
}
