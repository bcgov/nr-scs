# UC-CHK-005 S04/S08 (leaving the form) + S07 (unauthorized — skipped, see below).
# Legacy Back -> summaryCheckScales.do (a list screen that does not exist in the new app). The new app
# follows nr-cbr: two page actions beside the title, Cancel and Save (no Back, no Reset). Cancel returns
# to the caller-provided backTo (the scaler record), else to the previous page. S01 scenarios 1-2
# (list->create nav, licence pre-fill) are legacy-only with no new-app equivalent — tracked in
# defects.md Coverage gaps, not automatable.
@chk @UC-CHK-005
Feature: Create Summary Check Scale — navigation and page actions

  @S08 @p2
  Scenario: S08 The create form offers Cancel and Save, and nothing else
    Given I am on the Summary Check Scale create form
    Then the create form offers only Cancel and Save

  @S04 @p2
  Scenario: S04 Arrived from a scaler, Cancel returns to the referring screen
    Given I am on the Summary Check Scale create form arrived from scaler "Test Scaler" returning to "/dashboard"
    When I click Cancel on the create form
    Then I should be returned to "/dashboard"
