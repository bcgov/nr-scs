# Re-grounded from UC-CHK-002-S01 (successfully update a non-legacy detail check scale).
# Source chain: UC-CHK-002.md › -detailed.md › -slices.md › gherkin/UC-CHK-002-S01.feature
#
# Legacy: .checkScaleView (P078) → Edit Record → .checkScaleUpdate (P077) → Save → view. New app: the
# record is edited in place on its view ("Edit Check Scale Details"; /check-scales/edit/{id} opens the
# view with the edit open), edits the six outcome fields, Save changes PUTs /api/check-scales/{id},
# then the view shows the saved values at /check-scales/view/{id}. This scenario
# creates its OWN record via the API (unused pair TALLYCHKE1/TALLYORGE1) so the shared editable fixture
# 905021 is never mutated; the created row is deleted at the DB on teardown.

@chk @UC-CHK-002
Feature: Update Detail Check Scale — Happy Path

  @S01 @p0
  Scenario: Check Scaler edits a detail check scale and saves the changes
    Given I have created a fresh detail check scale to edit
    When I edit all outcome fields with new valid values
    And I save the check scale edit
    Then I should be taken to the check scale view page
    And the saved detail check scale edit should match the new values
