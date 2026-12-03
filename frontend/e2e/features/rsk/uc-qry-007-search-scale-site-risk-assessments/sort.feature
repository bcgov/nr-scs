# Header sort on the Scale Site Risk Assessment Search results (new-app behaviour; replaces the form's
# Primary / Secondary Sort selects, which are gone). As Scale Site Search and nr-cbr's Site Search: each
# results header sorts, and a click adds that column after the ones already sorted, to break their ties —
# ascending, then descending, then out of the sort. "Clear sort" returns to the default order (by Assessment
# ID). The sort is done on the server, every row rather than the page on screen: each click is a new
# GET /api/scale-site-risk-assessments/search carrying repeated `sortBy` / `sortDirection` pairs, most
# significant first, and starts again at the first page. The "18%" set (assessments 1822, 1844, 1846, 1848,
# 1850, 1861) is pinned in fixtures/rsk/scale-site-risk-assessment-test-data.ts and guarded by
# preflight/anchors.setup.ts.
@rsk @UC-QRY-007
Feature: Search Scale Site Risk Assessments — Sorting the Results by Their Headers

  @S02 @p1
  Scenario: A header click sorts the results on the server, ascending, then descending, then not at all
    Given I am on the Scale Site Risk Assessment Search page
    When I search scale site risk assessments by "Assessment ID" of "18%"
    Then the scale site risk assessment results appear in assessment-id order "1822, 1844, 1846, 1848, 1850, 1861"
    And the scale site risk assessment results offer no Clear sort
    When I click the scale site risk assessment results header "Assessment ID"
    Then the scale site risk assessment search should have been sorted by "ASSESSMENT_ID ASC"
    And the scale site risk assessment results header "Assessment ID" should be sorted "ascending"
    And the scale site risk assessment results appear in assessment-id order "1822, 1844, 1846, 1848, 1850, 1861"
    When I click the scale site risk assessment results header "Assessment ID"
    Then the scale site risk assessment search should have been sorted by "ASSESSMENT_ID DESC"
    And the scale site risk assessment results header "Assessment ID" should be sorted "descending"
    And the scale site risk assessment results appear in assessment-id order "1861, 1850, 1848, 1846, 1844, 1822"
    When I click the scale site risk assessment results header "Assessment ID"
    Then the scale site risk assessment search should have been sorted by "none"
    And the scale site risk assessment results header "Assessment ID" should be sorted "none"
    And the scale site risk assessment results appear in assessment-id order "1822, 1844, 1846, 1848, 1850, 1861"

  @S02 @p1
  Scenario: Several headers sort the results in combination, the first clicked deciding
    Given I am on the Scale Site Risk Assessment Search page
    When I search scale site risk assessments by "Assessment ID" of "18%"
    And I click the scale site risk assessment results header "Reg / Dist"
    Then the scale site risk assessment search should have been sorted by "REG_DIST ASC"
    When I click the scale site risk assessment results header "Scale Site Name"
    Then the scale site risk assessment search should have been sorted by "REG_DIST ASC, SITE_NAME ASC"
    When I click the scale site risk assessment results header "Scale Site Name"
    Then the scale site risk assessment search should have been sorted by "REG_DIST ASC, SITE_NAME DESC"
    And the scale site risk assessment results header "Reg / Dist" should be sorted "ascending"
    And the scale site risk assessment results header "Scale Site Name" should be sorted "descending"
    And the scale site risk assessment results should show 6 records
    When I click the scale site risk assessment results header "Site Owner (Client / Loc)"
    Then the scale site risk assessment search should have been sorted by "REG_DIST ASC, SITE_NAME DESC, SITE_OWNER ASC"
    # Taking the first column out leaves the others, in their order.
    When I click the scale site risk assessment results header "Reg / Dist"
    And I click the scale site risk assessment results header "Reg / Dist"
    Then the scale site risk assessment search should have been sorted by "SITE_NAME DESC, SITE_OWNER ASC"
    And the scale site risk assessment results header "Reg / Dist" should be sorted "none"

  @S02 @p1
  Scenario: Clear sort returns the results to their default order by Assessment ID
    Given I am on the Scale Site Risk Assessment Search page
    When I search scale site risk assessments by "Assessment ID" of "18%"
    And I click the scale site risk assessment results header "Assessment ID"
    And I click the scale site risk assessment results header "Assessment ID"
    And I click the scale site risk assessment results header "Site Type"
    Then the scale site risk assessment results appear in assessment-id order "1861, 1850, 1848, 1846, 1844, 1822"
    When I clear the scale site risk assessment results sort
    Then the scale site risk assessment search should have been sorted by "none"
    And the scale site risk assessment results header "Assessment ID" should be sorted "none"
    And the scale site risk assessment results header "Site Type" should be sorted "none"
    And the scale site risk assessment results appear in assessment-id order "1822, 1844, 1846, 1848, 1850, 1861"
    And the scale site risk assessment results offer no Clear sort

  # Every column the legacy Primary / Secondary Sort offered — and the ones it did not — is a sortable header.
  @S02 @p2
  Scenario Outline: Each results column sorts the search on the server by its own column
    Given I am on the Scale Site Risk Assessment Search page
    When I search scale site risk assessments by "Assessment ID" of "18%"
    And I click the scale site risk assessment results header "<header>"
    Then the scale site risk assessment search should have been sorted by "<column> ASC"
    And the scale site risk assessment results should show 6 records

    Examples:
      | header                    | column        |
      | Assessment ID             | ASSESSMENT_ID |
      | Rating / Max Rating       | RATING        |
      | Responses / Questions     | RESPONSES     |
      | Level                     | LEVEL         |
      | Range                     | RANGE         |
      | Ver.                      | VERSION       |
      | Scale Site #              | SITE_NUMBER   |
      | Scale Site Name           | SITE_NAME     |
      | Reg / Dist                | REG_DIST      |
      | Site Type                 | SITE_TYPE     |
      | Site Owner (Client / Loc) | SITE_OWNER    |
