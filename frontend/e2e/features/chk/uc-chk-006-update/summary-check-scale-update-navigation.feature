# Slice: UC-CHK-006 state/navigation — title-bar actions, STA-003 (return type locked), STA-005
# (Back gating), plus S09/S10 which are not automatable at E2E today (see inline notes + defects.md).
#
# The page follows nr-cbr's whole-page edit (as the Scaler Authorization record): it opens read-only with
# "Edit Summary Check Scale" and Create Letter in the title bar; Edit turns it into the form, and the title
# bar then carries only Cancel and Save changes. Cancel replaces legacy's Back and Reset and returns to the
# read-only record; the way back to the scaler context (STA-005) is the record's breadcrumb. Delete Record
# has left the page: the record is deleted from its row on the scaler's Summary Check Scales tab (see the
# -delete feature).
@chk @UC-CHK-006
Feature: Update Summary Check Scale — Navigation, Buttons, and Access

  @S01 @p2
  Scenario: The record opens read-only with Edit and Create Letter in the title bar
    Given I am viewing an existing summary check scale
    Then the summary check scale should be shown read-only
    And the "Edit Summary Check Scale" action should be visible on the update form
    And the "Create Letter" action should be visible on the update form
    And the "Save changes" action should not be rendered on the update form
    And the "Delete Record" action should not be rendered on the update form

  @S01 @p2
  Scenario: While editing, the title bar carries only Cancel and Save changes
    Given I am viewing an existing summary check scale
    When I edit the summary check scale
    Then the "Cancel" action should be visible on the update form
    And the "Save changes" action should be visible on the update form
    And the "Create Letter" action should not be rendered on the update form
    And the "Edit Summary Check Scale" action should not be rendered on the update form
    And the "Delete Record" action should not be rendered on the update form

  @S01 @p2
  Scenario: Return Type is locked once the record has SPG rows (STA-003)
    Given I am editing an existing summary check scale
    Then the Return Type should be shown read-only

  @S01 @p2
  Scenario: Cancel returns to the record, whose breadcrumb leads back to the scaler context (STA-005)
    Given I am editing a summary check scale reached from scaler "JANE DOE" returning to "/scalers/900Z/check-scales"
    When I cancel the update form
    Then the summary check scale should be shown read-only
    And its breadcrumb should lead back to "/scalers/900Z/check-scales"
    And no update request should be sent
