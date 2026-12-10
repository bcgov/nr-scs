# Re-grounded from UC-SCA-001 S02 (header field-required errors) plus the create screen's business rules
# (≥1 Job Function, ≥1 Scale Site when District Wide=No, SFP required when the "Special Forest Product" job
# function is selected). The page is one step: "Save" runs the full validate in one pass (required header
# fields + date order + the job-function / scale-site / SFP rules), errors inline under their fields. Each case asserts the re-grounded message AND proves no create request was sent
# (scalerAuthCreateCalls === 0). Messages are the app's ACTUAL text (some differ from legacy wording, e.g.
# ERR-006/007 date-format checks are gone — the API takes typed dates — and "Licence # is required" has no
# trailing period). Legacy yyyyMMdd format errors + max-years + site-within-district have NO new-app
# enforcement (see coverage.md); the site add-by-number NOT-FOUND half of legacy ERR-012 does exist
# (onAddScaleSite searches the site and reports "Scale site N was not found.") and is covered below.
@sca @UC-SCA-001
Feature: Create Scaler Authorization — Validation

  @S02 @p1
  Scenario Outline: Save blocks a missing "<field>"
    Given I am on the Scaler Authorization create form
    When I fill valid scaler auth basics except "<field>" is "<value>"
    And I click Save
    Then I should see the error "<message>"
    And I should remain on the scaler authorization create form
    And no scaler authorization should be created

    Examples:
      | field          | value | message                     |
      | Licence #      |       | Licence # is required       |
      | Effective Date |       | Effective Date is required. |
      | Expiry Date    |       | Expiry Date is required.    |
      | Reg / Dist     |       | Reg / Dist is required.     |
      | District Wide? |       | District Wide is required.  |

  @S02 @p1
  Scenario: Save blocks an expiry date on or before the effective date
    Given I am on the Scaler Authorization create form
    When I enter a scaler auth expiry date before the effective date
    And I click Save
    Then I should see the error "Expiry Date must be after Effective Date."
    And I should remain on the scaler authorization create form
    And no scaler authorization should be created

  # The Scale Sites section follows the District Wide select live (no step to reveal it): shown for No,
  # hidden again for Yes.
  @S07 @p1
  Scenario: The Scale Sites section follows District Wide
    Given I am on the Scaler Authorization create form
    When I fill valid scaler auth basics with District Wide "No"
    Then the Scale Sites section is shown
    When I change District Wide on the create form to "Yes"
    Then the Scale Sites section is hidden
    And no scaler authorization should be created

  @S01 @p1
  Scenario: Save is blocked when no Job Function is selected
    Given I am on the Scaler Authorization create form
    When I fill valid scaler auth basics with District Wide "Yes"
    And I click Save
    Then I should see the error "At least one Job Function is required."
    And I should remain on the scaler authorization create form
    And no scaler authorization should be created

  @S01 @p1
  Scenario: Save is blocked when District Wide is No and no scale site is added
    Given I am on the Scaler Authorization create form
    When I fill valid scaler auth basics with District Wide "No"
    And I select job function "Piece Scale"
    And I click Save
    Then I should see the error "At least one Scale Site is required when District Wide is No."
    And no scaler authorization should be created

  @S03 @p1
  Scenario: Adding a scale site that does not exist is rejected
    Given I am on the Scaler Authorization create form
    When I fill valid scaler auth basics with District Wide "No"
    And I add a scale site that does not exist
    Then I should see the error "Scale site 99999999 was not found."
    And no scaler authorization should be created

  @S01 @p1
  Scenario: Selecting the Special Forest Product job function requires at least one SFP
    Given I am on the Scaler Authorization create form
    When I fill valid scaler auth basics with District Wide "Yes"
    And I select job function "Special Forest Product"
    And I click Save
    Then I should see the error "At least one Special Forest Product is required when Special Forest Product is selected."
    And no scaler authorization should be created
