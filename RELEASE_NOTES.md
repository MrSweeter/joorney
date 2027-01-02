# Joorney Release Notes

## [2.7.0.17] Odoo 20 and stability

-   Odoo 20.0 support (saas-20.x available in developer mode)
-   Odoo 16 is no longer supported: Joorney now requires Odoo 17.0 or later
    -   "Awesome Loading Large" and "Save Knowledge" (Odoo 16 only) are disabled
-   Updated feature: "Assign Me" also works on Helpdesk tickets and on Maintenance equipment (sets you as technician) [:link:](https://mrsweeter.github.io/joorney/feature.html#assignMeTask)
-   New Credits page, opened from the footer of the options: the people, code and services behind Joorney, with their licenses
-   Security: Odoo data displayed by Joorney is now escaped
-   More reliable background worker, context menu and notifications
-   Bug fixes (Ambient, Theme Switch, Checklist, Pin Message, runbot features, ...)

## [2.6.0.16] New feature: Follow/Unfollow

-  Follow or unfollow a record in Odoo [:link:](https://mrsweeter.github.io/joorney/feature.html#followUnfollow)
    - brings back the "Follow" button in the chatter header
- Memory optimization
- Bug fixes

## [2.5.0.16] Odoo 19+

- Never published

## [2.4.1.16] Bug fixes and Odoo 18.4

-   Odoo 18.4
-   Bug fixes

## [2.4.0.16] Stars Effect and Odoo 18.2, 18.3

-   Odoo 18.2, 18.3
-   Updated feature: "Stars Task Effect" into "Stars Effect" [:link:](https://mrsweeter.github.io/joorney/feature.html#starringPriorityEffect)
    -   available for all fields using the "priority" widget
    -   available in all views (form, kanban, list, calendar, ...)
    -   more stable and based on first page load
-   Bug fixes

## [2.3.4.16] Support Odoo Development Version

-   Bug fixes

## [2.3.3.16] Support Odoo Development Version

-   Use Joorney in Odoo master branch
-   Bug fixes

## [2.3.2.16] Odoo saas-18.1

-   Odoo 18.1 support
-   Bug fixes

## [2.3.1.16] Improve UX/UI

-   Design fixes
-   Bug fixes

## [2.3.0.16] Odoo 18

-   Odoo 18 support
-   Bug fixes

## [2.3.0.15] New feature: Ambient and more

-   Ambient Effects brings a touch of magic to your Odoo main menu by adding particle effects for special events and days. [:link:](https://mrsweeter.github.io/joorney/feature.html#ambient)
    -   Computed Event (Odoo Experience, Community Days)
    -   Recurrent Event (New year, ...)
    -   Recurrent special day (New year, April Fool's, Halloween, ...)
-   Announcement banner
    -   Stay updated with the latest news and updates in the extension through our new announcement banner!
-   Updating of icons (showMyBadge, themeSwitch, saveKnowledge)
-   Bug fixes

## [2.2.0] New feature: Pin Message

-   Pin a message in Odoo chatter [:link:](https://mrsweeter.github.io/joorney/feature.html#pinMessage)
    -   Usage of the "Starred" Odoo feature
    -   Privacy toggle: see only your pinned message or all
    -   Limit of 5 pinned messages
    -   Easily jump to pinned messages if loaded in the chatter

## [2.1.3] Improve feature: Switch Odoo Theme

-   Add 'system' option
    -   Based on system settings
-   Support 17.4+ cookie (configured_color_scheme has been removed)

## [2.1.2] Window Actions Endpoint

-   Change the endpoint to get windows actions to an open one
    -   Need to handle action type (eg: "crm")
    -   Ensure data format for some fields (eg: "context")

## [2.1.1] Improve feature: Tooltip Metadata

-   Add the technical model name of the current view next to the breadcrumb
    -   Only in developer mode
    -   Copy to clipboard on click

## [2.1.0] Public release [:link:](https://mrsweeter.github.io/joorney?style=odoo)

Features

-   [Assign Me a task](https://mrsweeter.github.io/joorney/feature.html#assignMeTask)
-   [Save Knowledge Article](https://mrsweeter.github.io/joorney/feature.html#saveKnowledge)
-   [Unfocus Apps](https://mrsweeter.github.io/joorney/feature.html#unfocusApp)
-   [Server Action Code](https://mrsweeter.github.io/joorney/feature.html#newServerActionCode)
-   [Tooltip Metadata](https://mrsweeter.github.io/joorney/feature.html#tooltipMetadata)
-   [Context Odoo Menus](https://mrsweeter.github.io/joorney/feature.html#contextOdooMenus)

Runbot

-   [Runbot Automatic opening](https://mrsweeter.github.io/joorney/feature.html#autoOpenRunbot)
    -   With Omnibox: `joorney` -> `rb-X`
-   [Runbot Impersonation](https://mrsweeter.github.io/joorney/feature.html#impersonateLoginRunbot)
-   [Runbot Admin-Debug](https://mrsweeter.github.io/joorney/feature.html#adminDebugLoginRunbot)

Design

-   [Odoo Theme Auto-Switch](https://mrsweeter.github.io/joorney/feature.html#themeSwitch)
-   [Awesome Style](https://mrsweeter.github.io/joorney/feature.html#awesomeStyle)
-   [Awesome Loading](https://mrsweeter.github.io/joorney/feature.html#awesomeLoading)
-   [Prioritize your records](https://mrsweeter.github.io/joorney/feature.html#starringPriorityEffect)
-   [Show user Badges](https://mrsweeter.github.io/joorney/feature.html#showMyBadge)
