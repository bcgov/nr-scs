# Slice: UC-CHK-006 state/navigation — action-row buttons, STA-003 (return type locked), STA-005
# (Back gating), plus S09/S10 which are not automatable at E2E today (see inline notes + defects.md).
#
# The form's buttons follow nr-cbr's: Cancel and Save changes, right-aligned under the last card, with
# Create Letter kept. Cancel replaces legacy's Back and Reset, so STA-005 (Back shown only from a scaler
# context) re-grounds to Cancel returning to that scaler context. Delete Record has left the form: the
# record is deleted from its row on the scaler's Summary Check Scales tab (see the -delete feature).
@chk @UC-CHK-006
Feature: Update Summary Check Scale — Navigation, Buttons, and Access

  @S01 @p2
  Scenario: The update form shows the standard action row
    Given I am editing an existing summary check scale
    Then the "Cancel" action should be visible on the update form
    And the "Save changes" action should be visible on the update form
    And the "Delete Record" action should not be rendered on the update form
    And the "Create Letter" action should be visible on the update form

  @S01 @p2
  Scenario: Return Type is locked once the record has SPG rows (STA-003)
    Given I am editing an existing summary check scale
    Then the Return Type options should be disabled

  @S01 @p2
  Scenario: Cancel returns to the scaler context the form was reached from (STA-005)
    Given I am editing a summary check scale reached from scaler "JANE DOE" returning to "/scalers/900Z/check-scales"
    When I cancel the update form
    Then I should be returned to "/scalers/900Z/check-scales"
    And no update request should be sent
