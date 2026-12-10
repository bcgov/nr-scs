import { type Page, type Locator, expect } from '@playwright/test';

import { loginAsMockScsUser, clientSideNavigate } from '../common/authNav';
import { previousCrumb } from '../common/breadcrumb';

/**
 * Per-subject routing + header config injected into {@link BaseRiskAssessmentFormPage}. The scaler and
 * scale-site risk assessments are driven by the SAME shared React component
 * (`components/Form/RiskAssessment` fed by `scalerConfig.ts` / `scaleSiteConfig.ts`): identical field ids
 * (`#question-<id>`, `#comments`, `#risk-rating`, `#max-risk-rating`, `#risk-questionnaire-id`), identical
 * buttons, and the create/edit/view surfaces differing ONLY by route and by the header field that names
 * the subject. This config carries exactly those differences so the base holds all the shared logic.
 */
export interface RiskFormRoutes {
  /** Create surface for a subject (scaler licence no / scale site id). */
  createPath(subjectId: string): string;
  /** Edit surface for an existing assessment id. */
  editPath(assessmentId: string): string;
  /** Read-only view surface for an existing assessment id. */
  viewPath(assessmentId: string): string;
  /** The header field id that shows the subject on every surface (`scaler-licence-no` / `scale-site-id-nmbr`). */
  headerFieldId: string;
  /** URL predicate proving a rejected edit-save did NOT navigate back to the list. */
  editUrlPattern(assessmentId: string): RegExp;
  /** URL predicate for the read-only view an edit in place returns to (Cancel / Save changes). */
  viewUrlPattern(assessmentId: string): RegExp;
}

/**
 * Shared page object for the Risk Assessment FORM (create / edit / view), which the scaler and scale-site
 * subjects both render from `components/Form/RiskAssessment`. All selectors, the login+client-side-nav
 * dance, questionnaire actions, and assertions live here ONCE; the two subjects supply only their routes
 * + header field via {@link RiskFormRoutes}. While editing or creating, the questionnaire renders each
 * answer as a Carbon `Select id="question-<questionId>"` (a native <select>, blank option = "no answer")
 * and Comments as `#comments` (TextArea, maxLength 4000). The read-only VIEW shows the same ids as text:
 * each answer a `<span>`, Comments a ReadOnlyField ("—" when empty). The header fields, the Risk
 * Assessment ID and the totals `#risk-rating` (product-rule grand total) / `#max-risk-rating` are
 * ReadOnlyField text in every mode, so they are read with `toHaveText`, never `toHaveValue`.
 *
 * View and edit are one page, edited in place (nr-cbr's pattern): "Edit Risk Assessment" in the page's
 * title bar opens the whole-page editor (`data-testid="risk-assessment-edit-form"`), and while it is open
 * the title bar (`.page-title-actions`) shows only Cancel / Save changes; the `/edit/:id` route opens the
 * view with that editor already open, and both buttons return to the view. The view has no Back button (nr-cbr): the breadcrumb is the way back.
 * Create has two page actions:
 * Cancel (leaves for the record's Risk Rating tab, nothing saved) and Save.
 */
export abstract class BaseRiskAssessmentFormPage {
  constructor(
    protected readonly page: Page,
    private readonly routes: RiskFormRoutes,
  ) {}

  // ---- locators ----
  protected field(id: string): Locator {
    return this.page.locator(`#${id}`);
  }
  private answerSelect(questionId: number): Locator {
    return this.page.locator(`#question-${questionId}`);
  }
  /** Every rendered answer <Select>, in section/question order (edit / create). */
  private get answerSelects(): Locator {
    return this.page.locator('select[id^="question-"]');
  }
  /** Every answer in the read-only view: the chosen answer as text, under the select's id. */
  private get viewAnswers(): Locator {
    return this.page.locator('span[id^="question-"]');
  }
  private get commentsInput(): Locator {
    return this.page.locator('#comments');
  }
  /** The in-place editor of an existing assessment (view → Edit Risk Assessment, or the /edit/ route). */
  private get editForm(): Locator {
    return this.page.getByTestId('risk-assessment-edit-form');
  }
  /** Create's page actions: Save, and Cancel (which leaves the page). */
  private get createSaveButton(): Locator {
    return this.page.getByRole('button', { name: 'Save', exact: true });
  }
  private get createCancelButton(): Locator {
    return this.page.getByRole('button', { name: 'Cancel', exact: true });
  }
  /** The page's title-bar actions: Edit in view mode; Cancel / Save changes while editing. */
  private get titleActions(): Locator {
    return this.page.locator('.page-title-actions');
  }
  /** The edit in place's save, in the title bar. */
  private get editSaveButton(): Locator {
    return this.titleActions.getByRole('button', { name: 'Save changes', exact: true });
  }
  private get editCancelButton(): Locator {
    return this.titleActions.getByRole('button', { name: 'Cancel', exact: true });
  }
  /** Whichever save the open surface offers: Save (create) or Save changes (edit in place). */
  private get saveButton(): Locator {
    return this.page.getByRole('button', { name: /^(Save|Save changes)$/ });
  }
  /** A Back button, if one were rendered — the view / edit page has none (asserted absent). */
  private get backButton(): Locator {
    return this.page.getByRole('button', { name: 'Back', exact: true });
  }
  private get editButton(): Locator {
    return this.titleActions.getByRole('button', { name: 'Edit Risk Assessment', exact: true });
  }
  private get errorBanner(): Locator {
    return this.page.locator('.cds--inline-notification--error');
  }

  // ---- open a surface (login once, then client-side nav so the mock session survives) ----

  /** Create surface for a subject; ready when the header (populated from create-init) shows the id. */
  async openCreate(subjectId: string): Promise<void> {
    await loginAsMockScsUser(this.page);
    await clientSideNavigate(this.page, this.routes.createPath(subjectId));
    await expect(this.field(this.routes.headerFieldId)).toHaveText(subjectId);
  }

  /**
   * Edit surface for an existing assessment — the view with its editor open; ready when the Risk
   * Assessment ID field shows the id.
   */
  async openEdit(assessmentId: string): Promise<void> {
    await loginAsMockScsUser(this.page);
    await clientSideNavigate(this.page, this.routes.editPath(assessmentId));
    await expect(this.field('risk-questionnaire-id')).toHaveText(assessmentId);
  }

  /** Read-only view surface for an existing assessment; ready when the Risk Assessment ID shows. */
  async openView(assessmentId: string): Promise<void> {
    await loginAsMockScsUser(this.page);
    await clientSideNavigate(this.page, this.routes.viewPath(assessmentId));
    await expect(this.field('risk-questionnaire-id')).toHaveText(assessmentId);
  }

  // ---- questionnaire actions ----

  /**
   * Wait for the questionnaire body to render. The `open*` helpers only await the HEADER field, which is
   * populated by a different query than the template's question list — so a bare, non-retrying
   * `answerSelects.count()` can read 0 purely because the questions have not painted yet. Auto-retrying
   * so the wait is a real wait, not a race whose outcome depends on machine speed.
   */
  private async expectQuestionnaireRendered(): Promise<void> {
    await expect(
      this.answerSelects.first(),
      'expected the questionnaire to render answer selects',
    ).toBeVisible();
  }

  /** Answer one question by selecting a specific answer id (Carbon Select renders a native <select>). */
  async answer(questionId: number, answerId: number): Promise<void> {
    await this.answerSelect(questionId).selectOption(String(answerId));
  }

  /** Answer a fixed set of question -> answer pairs (the in-range set). */
  async answerAll(pairs: readonly { questionId: number; answerId: number }[]): Promise<void> {
    for (const { questionId, answerId } of pairs) {
      await this.answer(questionId, answerId);
    }
  }

  /**
   * Answer every rendered question EXCEPT the given one (left on its blank option) — drives the create
   * "all questions must be answered" gate. Uses the in-range pairs so the answered rows are valid.
   */
  async answerAllExcept(
    pairs: readonly { questionId: number; answerId: number }[],
    skipQuestionId: number,
  ): Promise<void> {
    for (const { questionId, answerId } of pairs) {
      if (questionId === skipQuestionId) continue;
      await this.answer(questionId, answerId);
    }
  }

  /** Clear every answer back to its blank option (drives the edit zero-answers divergence). */
  async clearAllAnswers(): Promise<void> {
    await this.expectQuestionnaireRendered();
    const count = await this.answerSelects.count();
    for (let i = 0; i < count; i += 1) {
      await this.answerSelects.nth(i).selectOption('');
    }
  }

  /**
   * Set the Comments field. `fill()` routes through the browser's text-insert path, so it honours the
   * TextArea's `maxLength` — over-typing past the cap keeps only the allowed length.
   */
  async setComments(value: string): Promise<void> {
    await this.commentsInput.fill(value);
  }

  async commentsValue(): Promise<string> {
    return this.commentsInput.inputValue();
  }

  async commentsMaxLength(): Promise<number> {
    return Number(await this.commentsInput.getAttribute('maxlength'));
  }

  // ---- buttons ----
  async clickSave(): Promise<void> {
    await this.saveButton.click();
  }
  /** Leave the view / edit page by the breadcrumb crumb for the page the user came from. */
  async clickBreadcrumbBack(): Promise<void> {
    await previousCrumb(this.page).click();
  }
  /** Leave the create surface without saving (create's Cancel; there is no Back or Reset there). */
  async clickCreateCancel(): Promise<void> {
    await this.createCancelButton.click();
  }
  async clickEdit(): Promise<void> {
    await this.editButton.click();
    await expect(this.editForm).toBeVisible();
  }
  /** Leave the edit in place without saving (replaces the old page-level Reset). */
  async clickCancel(): Promise<void> {
    await this.editCancelButton.click();
  }

  // ---- assertions ----
  async expectError(message: string): Promise<void> {
    await expect(this.errorBanner).toContainText(message);
  }

  /**
   * The client-side computed totals shown above Comments: `#risk-rating` is the grand total (the PRODUCT
   * of each section's summed answer weights — the same product rule the backend applies) and
   * `#max-risk-rating` its ceiling, both ReadOnlyField text. Retrying `toHaveText`, not a snapshot: the total is
   * recomputed from React state on every answer change, so a bare read can land before the re-render.
   */
  async expectComputedTotals(total: string, maxTotal: string): Promise<void> {
    await expect(this.field('risk-rating')).toHaveText(total);
    await expect(this.field('max-risk-rating')).toHaveText(maxTotal);
  }

  /** The header field naming the subject (scaler licence / scale site id) shows the expected value. */
  async expectHeaderSubject(subjectId: string): Promise<void> {
    await expect(this.field(this.routes.headerFieldId)).toHaveText(subjectId);
  }

  /**
   * Assert a set of read-only header "tombstone" fields by id -> expected value. The shared form renders
   * these from `config.headerFields` (e.g. the scaler's client / region / district); the subject page
   * objects name them in their own vocabulary. Kept generic here so both subjects reuse the one loop.
   */
  async expectHeaderFields(fields: readonly { id: string; value: string }[]): Promise<void> {
    for (const { id, value } of fields) {
      await expect(this.field(id)).toHaveText(value);
    }
  }

  async expectAssessmentId(assessmentId: string): Promise<void> {
    await expect(this.field('risk-questionnaire-id')).toHaveText(assessmentId);
  }

  /**
   * Proves the read-only view: every answer and the Comments read as text (ReadOnlyField / span, "—"
   * when empty), with no answer <select> and no Comments box at all.
   */
  async expectAllControlsReadOnly(): Promise<void> {
    // Wait for the answers to paint (the header is loaded by a different query) — don't count blind.
    await expect(this.viewAnswers.first(), 'expected the questionnaire to render its answers').toBeVisible();
    await expect(this.answerSelects).toHaveCount(0);
    await expect(this.commentsInput).toBeVisible();
    await expect(this.page.locator('textarea#comments')).toHaveCount(0);
  }

  /** View mode shows Edit Risk Assessment (no editor, no Save) and no Back: the breadcrumb leads back. */
  async expectViewActions(): Promise<void> {
    await expect(this.backButton).toHaveCount(0);
    await expect(previousCrumb(this.page)).toBeVisible();
    await expect(this.editButton).toBeVisible();
    await expect(this.editForm).toHaveCount(0);
    await expect(this.saveButton).toHaveCount(0);
  }

  /** Edit in place shows its editor with Cancel + Save changes in the title bar (Edit Risk Assessment hidden). */
  async expectEditActions(): Promise<void> {
    await expect(this.editForm).toBeVisible();
    await expect(this.editSaveButton).toBeVisible();
    await expect(this.editCancelButton).toBeVisible();
    await expect(this.editButton).toHaveCount(0);
  }

  /** Still in the edit form (a rejected save did NOT close the editor or leave the edit route). */
  async expectStillOnEditForm(assessmentId: string): Promise<void> {
    await expect(this.page).toHaveURL(this.routes.editUrlPattern(assessmentId));
    await expect(this.editForm).toBeVisible();
  }

  /** Back on the read-only view after Cancel / Save changes: the view address, the editor closed. */
  async expectBackOnView(assessmentId: string): Promise<void> {
    await expect(this.page).toHaveURL(this.routes.viewUrlPattern(assessmentId));
    await expect(this.field('risk-questionnaire-id')).toHaveText(assessmentId);
    await expect(this.editForm).toHaveCount(0);
    await expect(this.editButton).toBeVisible();
  }

  /** On the create form (used after clicking Add, and to prove a blocked save did not navigate away). */
  async expectOnCreateForm(): Promise<void> {
    await expect(this.page).toHaveURL(/\/risk-assessments\/create$/);
    await expect(this.createSaveButton).toBeVisible();
  }
}
