import { type Page, type Locator } from '@playwright/test';

/**
 * The "Add Scaler Authorization" / "Add Scale Site Authorization" dialog the record tabs open from their
 * "Add Authorization" button (the create page's form, on the record). Every locator is scoped to the
 * dialog's data-testid; field ids are the create page's (#authorized-scaler-licence, #scale-site-number,
 * #effective-date, ...); the licence # and site # are type-ahead combo boxes whose input carries the id. Its own buttons are Cancel and "Add Conditions", then Cancel and "Add" once the
 * basics validate — scoped to the dialog's action row, since the Scale Sites and Conditions sections
 * carry "Add" buttons of their own.
 */
export class AddAuthorizationDialog {
  readonly root: Locator;
  readonly heading: Locator;
  readonly actions: Locator;
  readonly cancelButton: Locator;

  constructor(page: Page, kind: 'scaler' | 'scale-site') {
    this.root = page.getByTestId(`add-${kind}-authorization-dialog`);
    this.heading = this.root.getByRole('heading', {
      name: kind === 'scaler' ? 'Add Scaler Authorization' : 'Add Scale Site Authorization',
    });
    this.actions = this.root.locator('.scs-dialog__actions');
    this.cancelButton = this.actions.getByRole('button', { name: 'Cancel' });
  }

  /** A control in the dialog, by the create form's field id. */
  field(id: string): Locator {
    return this.root.locator(`#${id}`);
  }
}
