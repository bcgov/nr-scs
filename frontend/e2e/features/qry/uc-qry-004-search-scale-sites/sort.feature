# Header sort on the Scale Site Search results (new-app behaviour; replaces the form's Primary / Secondary
# Sort selects, which are gone). As Scaler Search and nr-cbr's Site Search: each results header sorts, and
# a click adds that column after the ones already sorted, to break their ties — ascending, then descending,
# then out of the sort. "Clear sort" returns to the default order (by Scale Site #). The sort is done on the
# server, every row rather than the page on screen: each click is a new GET /api/scale-sites/search carrying
# repeated `sortBy` / `sortDirection` pairs, most significant first, and starts again at the first page.
# The %TEMBEC% family (sites 520, 521, 525) is pinned in fixtures/qry/qry-scale-site-test-data.ts and
# guarded by preflight/anchors.setup.ts.
@qry @UC-QRY-004
Feature: Search Scale Sites — Sorting the Results by Their Headers

  @S01 @p1
  Scenario: A header click sorts the results on the server, ascending, then descending, then not at all
    Given I am on the Scale Site Search page
    When I search scale sites by "scale site name" of "%TEMBEC%"
    Then the scale site results should list sites "520, 521, 525" in that order
    And the scale site results offer no Clear sort
    When I click the scale site results header "Scale Site #"
    Then the scale site search should have been sorted by "SITE_NUMBER ASC"
    And the scale site results header "Scale Site #" should be sorted "ascending"
    And the scale site results should list sites "520, 521, 525" in that order
    When I click the scale site results header "Scale Site #"
    Then the scale site search should have been sorted by "SITE_NUMBER DESC"
    And the scale site results header "Scale Site #" should be sorted "descending"
    And the scale site results should list sites "525, 521, 520" in that order
    When I click the scale site results header "Scale Site #"
    Then the scale site search should have been sorted by "none"
    And the scale site results header "Scale Site #" should be sorted "none"
    And the scale site results should list sites "520, 521, 525" in that order

  @S01 @p1
  Scenario: Several headers sort the results in combination, the first clicked deciding
    Given I am on the Scale Site Search page
    When I search scale sites by "scale site name" of "%TEMBEC%"
    And I click the scale site results header "Region"
    Then the scale site search should have been sorted by "REGION ASC"
    When I click the scale site results header "Scale Site #"
    Then the scale site search should have been sorted by "REGION ASC, SITE_NUMBER ASC"
    When I click the scale site results header "Scale Site #"
    Then the scale site search should have been sorted by "REGION ASC, SITE_NUMBER DESC"
    And the scale site results header "Region" should be sorted "ascending"
    And the scale site results header "Scale Site #" should be sorted "descending"
    And the scale site results should show 3 records
    When I click the scale site results header "Site Owner (Client / Loc)"
    Then the scale site search should have been sorted by "REGION ASC, SITE_NUMBER DESC, SITE_OWNER ASC"
    # Taking the first column out leaves the others, in their order.
    When I click the scale site results header "Region"
    And I click the scale site results header "Region"
    Then the scale site search should have been sorted by "SITE_NUMBER DESC, SITE_OWNER ASC"
    And the scale site results header "Region" should be sorted "none"

  @S01 @p1
  Scenario: Clear sort returns the results to their default order by Scale Site #
    Given I am on the Scale Site Search page
    When I search scale sites by "scale site name" of "%TEMBEC%"
    And I click the scale site results header "Scale Site #"
    And I click the scale site results header "Scale Site #"
    And I click the scale site results header "Scale Site Name"
    Then the scale site results should list sites "525, 521, 520" in that order
    When I clear the scale site results sort
    Then the scale site search should have been sorted by "none"
    And the scale site results header "Scale Site #" should be sorted "none"
    And the scale site results header "Scale Site Name" should be sorted "none"
    And the scale site results should list sites "520, 521, 525" in that order
    And the scale site results offer no Clear sort

  # Every column the legacy Primary / Secondary Sort offered is a sortable header now.
  @S01 @p2
  Scenario Outline: Each results column sorts the search on the server by its own column
    Given I am on the Scale Site Search page
    When I search scale sites by "scale site name" of "%TEMBEC%"
    And I click the scale site results header "<header>"
    Then the scale site search should have been sorted by "<column> ASC"
    And the scale site results should show 3 records

    Examples:
      | header                    | column      |
      | Scale Site #              | SITE_NUMBER |
      | Scale Site Name           | SITE_NAME   |
      | Region                    | REGION      |
      | District                  | DISTRICT    |
      | Site Type                 | SITE_TYPE   |
      | Site Owner (Client / Loc) | SITE_OWNER  |
