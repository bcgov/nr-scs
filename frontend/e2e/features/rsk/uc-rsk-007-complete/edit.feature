# Chain: UC-RSK-007.md › -detailed.md › -slices.md › gherkin/UC-RSK-007-S03.feature › THIS FILE
#
# Re-grounded from UC-RSK-007 S03 (edit an existing assessment) onto the new React app. Notes:
#  - Edit is the routed page /scale-site-risk-assessments/edit/:riskQuestionnaireId: the read-only view with
#    its edit in place already open (nr-cbr's pattern; the view's "Edit Risk Assessment" opens the same
#    editor). It loads existing responses/comments; Cancel / Save changes sit under the last card; there is
#    no Back button (nr-cbr: the breadcrumb is the way back). A successful Save changes returns to the
#    read-only view of the assessment (the view address).
#    Re-grounded 2026-12-02: before edit in place, Save went to the scale site's Risk Rating tab.
#  - The assessment under edit is SEEDED via the API (POST /scale-sites/{id}/risk-assessments) so the
#    test owns its own record (parallel-safe) and cleans it up at the DB (no delete endpoint exists).
#  - The single-answer change keeps the product-rating in range (q281 403->402: rating 90 -> 135, still
#    High <= 141) so the edited row remains visible to the read-back.

@rsk @UC-RSK-007
Feature: Complete Scale Site Risk Assessment — Edit

  @S03 @p1
  Scenario: District Scaling Manager edits an existing assessment
    Given a completed scale site risk assessment exists on site "520"
    And I am editing that risk assessment
    When I change the first risk answer to a different in-range option
    And I enter assessment comments "e2e RSK scale site edit — updated comments"
    And I save the assessment
    Then I am returned to the read-only view of that risk assessment
    And the updated assessment reads back with rating "135" and my new comments
