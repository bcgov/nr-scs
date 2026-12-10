# Slice: UC-CHK-006-S04 (delete the entire summary check scale record)
# Re-grounded onto the new app: DELETE /api/summary-check-scales/{id} (SPG rows cascade).
# Placement: a summary check scale is opened from a row of its scaler's "Summary Check Scales" tab, so
# Delete is that row's action (nr-cbr's monitoring-items table: Edit ghost / Delete danger--ghost in an
# Actions column), not part of the update form. After the delete the user stays on the scaler record and
# the list reloads without the row (legacy createAfterDelete forwarded to the create form instead).
# Self-cleaning by construction: the scenario deletes the record it seeded, so teardown finds it gone.
@chk @UC-CHK-006
Feature: Update Summary Check Scale — Delete Whole Record

  @S04 @p1
  Scenario: The record is deleted from its row on the scaler's Summary Check Scales tab
    Given a summary check scale is listed on its scaler's Summary Check Scales tab
    When I delete that summary check scale from its row
    Then it should no longer be listed on the Summary Check Scales tab
    And the summary check scale record should no longer exist

  # The row offers Delete only. Its Check Scale # link opens the record read-only, and the record's own
  # title-bar Edit opens the form (there is no row Edit since 2026-12-07).
  @S04 @p2
  Scenario: The row offers Delete; the record is edited from its own page
    Given a summary check scale is listed on its scaler's Summary Check Scales tab
    Then the "Delete" row action should be visible for that summary check scale
    And the "Edit" row action should not be offered for that summary check scale
    When I open that summary check scale from its Check Scale # link
    Then the summary check scale should be shown read-only
    When I edit the summary check scale
    Then the update form for that summary check scale should be displayed
