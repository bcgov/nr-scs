# Chain: (none — APP-ONLY capability) › THIS FILE
#
# How the actor gets into and out of the edit form, and the two abandon paths (Cancel, and Cancel then
# Edit again — the form edits in place on the view, nr-cbr's pattern, with no Back or Reset). Both
# abandon scenarios PROVE the negative twice over: no PUT was issued (endpoint spy === 0) AND the record
# itself still holds what it held when the form loaded (API read-back against the pre-edit baseline).
# A missing redirect alone would not be proof — the write could fire and the URL still look unchanged.
#
# The re-opened form's assertion compares against the baseline the API reported at load time, so no date or answer
# literal is pinned: a DB re-extract or a different seeded record cannot make it stale.

@ins @UC-INS-003 @edit @app-only
Feature: Edit Site Inspection — navigation (app-only)

  # The entry point a real user takes: the "Edit Inspection Report Details" button in the view's first
  # card header. UC-INS-002 asserts the button RENDERS; this asserts it actually opens the edit form, in
  # place, for the same inspection.
  @S02 @p1
  Scenario: Edit Inspection Report Details on the inspection view opens the edit form for that inspection
    Given I have a recorded site inspection on scale site "520"
    When I open the site inspection view
    And I click Edit Inspection Report Details on the inspection view
    Then the inspection edit form opens for that inspection

  @S02 @p1
  Scenario: Cancel on the edit form returns to the view and abandons the changes
    Given I have a recorded site inspection on scale site "520"
    When I open the site inspection edit form
    And I change the inspection header and answers
    And I cancel the inspection edit
    Then the site inspection view is shown for that inspection
    And no inspection update request should be sent
    And the persisted inspection is unchanged

  @S03 @p2
  Scenario: Cancel then Edit again restores the values the edit form loaded with
    Given I have a recorded site inspection on scale site "520"
    When I open the site inspection edit form
    And I change the inspection header and answers
    And I cancel the inspection edit and open it again
    Then the inspection edit form shows the originally loaded values
    And no inspection update request should be sent
