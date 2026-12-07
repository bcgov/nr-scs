# Slice: UC-CHK-006-S01 (header edit + save), UC-CHK-006-S05 (reset discards edits)
# Re-grounded from UC-CHK-006-S01.feature / -S05.feature onto the new React app:
#  - legacy /summaryCheckScaleViewUpdate.do -> /summary-check-scales/{id}/edit
#  - save persists via PUT /api/summary-check-scales/{id}; the page re-hydrates from the server
#  - the record opens read-only; "Edit Summary Check Scale" (title bar) opens the form, and Save changes
#    returns to the read-only record showing what was stored
#  - legacy Reset is now nr-cbr's Cancel: it drops what was typed (no write occurs) and returns to the
#    read-only record; opening the form again (Edit) shows the persisted values
@chk @UC-CHK-006
Feature: Update Summary Check Scale — Header Edits

  @S01 @p0
  Scenario: Check Scaler edits header fields and saves
    Given I am editing an existing summary check scale
    When I change the "Check Scaler Comment" field to "UPDATED via e2e"
    And I change the "Followed Good Practices" field to "No"
    And I change the "Check Scale Type" field to "SEC"
    And I save the summary check scale
    Then I should remain on the update form
    And the summary check scale should be shown read-only
    And the saved summary check scale header should reflect my changes

  @S05 @p1
  Scenario: Cancel discards unsaved header edits
    Given I am editing an existing summary check scale
    When I change the "Check Scaler Comment" field to "unsaved edit that should vanish"
    And I cancel the update form
    Then the summary check scale should be shown read-only
    When I open the summary check scale update form again
    Then the Check Scaler Comment should display "e2e seed original comment"
    And no update request should be sent
