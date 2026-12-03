# Header sort on the Scaler Risk Assessment Search results (new-app behaviour; replaces the form's Primary /
# Secondary Sort selects, which are gone). As Scale Site Search and nr-cbr's Site Search: each results header
# sorts, and a click adds that column after the ones already sorted, to break their ties — ascending, then
# descending, then out of the sort. "Clear sort" returns to the default order (by Assessment ID). The sort is
# done on the server, every row rather than the page on screen: each click is a new
# GET /api/scaler-risk-assessments/search carrying repeated `sortBy` / `sortDirection` pairs, most significant
# first, and starts again at the first page. The licence-9710 set (assessments 723, 1144, 1224, 1226, 1341)
# is pinned in fixtures/rsk/scaler-risk-assessment-test-data.ts and guarded by preflight/anchors.setup.ts.
@rsk @UC-QRY-007
Feature: Search Scaler Risk Assessments — Sorting the Results by Their Headers

  @S01 @p1
  Scenario: A header click sorts the results on the server, ascending, then descending, then not at all
    Given I am on the Scaler Risk Assessment Search page
    When I search scaler risk assessments by "Licence #" of "9710"
    Then the scaler risk assessment results appear in assessment-id order "723, 1144, 1224, 1226, 1341"
    And the scaler risk assessment results offer no Clear sort
    When I click the scaler risk assessment results header "Assessment ID"
    Then the scaler risk assessment search should have been sorted by "ASSESSMENT_ID ASC"
    And the scaler risk assessment results header "Assessment ID" should be sorted "ascending"
    And the scaler risk assessment results appear in assessment-id order "723, 1144, 1224, 1226, 1341"
    When I click the scaler risk assessment results header "Assessment ID"
    Then the scaler risk assessment search should have been sorted by "ASSESSMENT_ID DESC"
    And the scaler risk assessment results header "Assessment ID" should be sorted "descending"
    And the scaler risk assessment results appear in assessment-id order "1341, 1226, 1224, 1144, 723"
    When I click the scaler risk assessment results header "Assessment ID"
    Then the scaler risk assessment search should have been sorted by "none"
    And the scaler risk assessment results header "Assessment ID" should be sorted "none"
    And the scaler risk assessment results appear in assessment-id order "723, 1144, 1224, 1226, 1341"

  @S01 @p1
  Scenario: Several headers sort the results in combination, the first clicked deciding
    Given I am on the Scaler Risk Assessment Search page
    When I search scaler risk assessments by "Licence #" of "9710"
    And I click the scaler risk assessment results header "Level"
    Then the scaler risk assessment search should have been sorted by "LEVEL ASC"
    When I click the scaler risk assessment results header "Assessment ID"
    Then the scaler risk assessment search should have been sorted by "LEVEL ASC, ASSESSMENT_ID ASC"
    When I click the scaler risk assessment results header "Assessment ID"
    Then the scaler risk assessment search should have been sorted by "LEVEL ASC, ASSESSMENT_ID DESC"
    And the scaler risk assessment results header "Level" should be sorted "ascending"
    And the scaler risk assessment results header "Assessment ID" should be sorted "descending"
    And the scaler risk assessment results should show 5 records
    When I click the scaler risk assessment results header "Reg / Dist"
    Then the scaler risk assessment search should have been sorted by "LEVEL ASC, ASSESSMENT_ID DESC, REG_DIST ASC"
    # Taking the first column out leaves the others, in their order.
    When I click the scaler risk assessment results header "Level"
    And I click the scaler risk assessment results header "Level"
    Then the scaler risk assessment search should have been sorted by "ASSESSMENT_ID DESC, REG_DIST ASC"
    And the scaler risk assessment results header "Level" should be sorted "none"

  @S01 @p1
  Scenario: Clear sort returns the results to their default order by Assessment ID
    Given I am on the Scaler Risk Assessment Search page
    When I search scaler risk assessments by "Licence #" of "9710"
    And I click the scaler risk assessment results header "Assessment ID"
    And I click the scaler risk assessment results header "Assessment ID"
    And I click the scaler risk assessment results header "Client Name"
    Then the scaler risk assessment results appear in assessment-id order "1341, 1226, 1224, 1144, 723"
    When I clear the scaler risk assessment results sort
    Then the scaler risk assessment search should have been sorted by "none"
    And the scaler risk assessment results header "Assessment ID" should be sorted "none"
    And the scaler risk assessment results header "Client Name" should be sorted "none"
    And the scaler risk assessment results appear in assessment-id order "723, 1144, 1224, 1226, 1341"
    And the scaler risk assessment results offer no Clear sort

  # Every column the legacy Primary / Secondary Sort offered — and the ones it did not — is a sortable header.
  @S01 @p2
  Scenario Outline: Each results column sorts the search on the server by its own column
    Given I am on the Scaler Risk Assessment Search page
    When I search scaler risk assessments by "Licence #" of "9710"
    And I click the scaler risk assessment results header "<header>"
    Then the scaler risk assessment search should have been sorted by "<column> ASC"
    And the scaler risk assessment results should show 5 records

    Examples:
      | header                | column         |
      | Assessment ID         | ASSESSMENT_ID  |
      | Rating / Max Rating   | RATING         |
      | Responses / Questions | RESPONSES      |
      | Level                 | LEVEL          |
      | Range                 | RANGE          |
      | Ver.                  | VERSION        |
      | Licence #             | LICENCE_NUMBER |
      | Scaler (Client / Loc) | SCALER_CLIENT  |
      | Reg / Dist            | REG_DIST       |
      | Client Name           | CLIENT_NAME    |
