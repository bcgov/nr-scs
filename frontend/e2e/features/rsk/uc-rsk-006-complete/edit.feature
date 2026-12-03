# Chain: UC-RSK-006.md › -detailed.md › -slices.md › gherkin/UC-RSK-006-S05.feature › THIS FILE
#
# Re-grounded from UC-RSK-006 S05 (edit an existing assessment) onto the new React app. Notes:
#  - Edit is the routed page /scaler-risk-assessments/edit/:riskQuestionnaireId: the read-only view with its
#    edit in place already open (nr-cbr's pattern; the view's "Edit Risk Assessment" opens the same editor).
#    It loads existing responses/comments; Cancel / Save changes sit under the last card; there is no Back
#    button (nr-cbr: the breadcrumb is the way back). A successful Save changes returns to the read-only
#    view of the assessment (the view address).
#    Re-grounded 2026-12-02: before edit in place, Save went to the scaler's Risk Rating tab.
#  - The assessment under edit is SEEDED via the API (POST /scalers/{licence}/risk-assessments) so the
#    test owns its own record (parallel-safe) and cleans it up at the DB (no delete endpoint exists).
#  - The single-answer change keeps the product-rating in range (q243 326->325: rating 90 -> 108, still
#    High <= 123) so the edited row remains visible to the read-back.
#  - Backing out of an edit lands on the owning scaler's Risk Rating tab. Before the Back button was
#    removed (nr-cbr title actions, 2026-12-03) the page's Back went there (config.successRedirect, #316).
#    Now the breadcrumb is the way back, and it follows the trail the user came by — so the discard
#    scenario opens the assessment from the scaler's Risk Rating tab, edits in place, and leaves by the
#    crumb before the assessment (the scaler, on its Risk Rating tab). Back from CREATE (S04) is Cancel.
#    The discard scenario asserts the tab landing and proves "without saving" by reading the seeded record
#    back unchanged.

@rsk @scaler @UC-RSK-006
Feature: Complete Scaler Risk Assessment — Edit

  @S05 @p1
  Scenario: District Scaling Manager edits an existing scaler assessment
    Given a completed scaler risk assessment exists for scaler "019D"
    And I am editing that scaler risk assessment
    When I change a scaler risk answer to a different in-range option
    And I enter scaler assessment comments "e2e RSK scaler edit — updated comments"
    And I save the scaler assessment
    Then I am returned to the read-only view of that scaler risk assessment
    And the updated scaler assessment reads back with rating "108" and my new comments

  # Backing out of an edit returns to the owning scaler's Risk Rating tab, matching legacy (#316).
  # Re-grounded 2026-12-03: there is no Back button (nr-cbr); the breadcrumb, which follows the trail
  # from the Risk Rating tab, is the way back.
  @S05 @p2
  Scenario: District Scaling Manager backs out of editing a scaler assessment without saving
    Given a completed scaler risk assessment exists for scaler "019D"
    And I am on the Risk Rating tab for scaler "019D"
    And I open that scaler risk assessment from the Risk Rating tab
    And I edit that scaler risk assessment in place
    When I change a scaler risk answer to a different in-range option
    And I leave the scaler assessment form by its breadcrumb
    Then I am returned to the Risk Rating tab for scaler "019D"
    And the scaler edit is discarded and the assessment still reads back with rating "90"
