import { type Locator, type Page } from '@playwright/test';

/**
 * The breadcrumb crumb for the page the user came from: the last link in the title's breadcrumb (the
 * current page itself is plain text, not a link).
 *
 * Record pages follow nr-cbr and have no Back button: the breadcrumb is the way back. It follows the
 * trail the user came by (`context/breadcrumbTrail`), or the page's own default crumbs when it was
 * opened directly.
 */
export const previousCrumb = (page: Page): Locator => page.locator('.page-title-breadcrumb a').last();
