# Header sort on the Mark Site Designation Search results (new-app behaviour; legacy had no header sort and
# listed the rows unordered). As Scale Site Search and nr-cbr's Site Search: each results header sorts, and a
# click adds that column after the ones already sorted, to break their ties — ascending, then descending,
# then out of the sort. "Clear sort" returns to the default order (timber mark, then MSD #). The sort is done
# on the server, every row rather than the page on screen: each click is a new
# GET /api/mark-site-designations/search carrying repeated `sortBy` / `sortDirection` pairs, most significant
# first, and starts again at the first page.
#
# The searched mark is GE5412 (several designations, pinned in fixtures/qry/qry-mark-site-designation-test-data.ts).
# Its rows differ between the seeded database and DEV, so the order is asserted as a relation over whatever
# rows it has ("EXPIRY_DATE DESC, MSD_NUMBER ASC"), not as pinned MSD #s. Read-only; no seed, no cleanup.
@qry @UC-QRY-005
Feature: Search Mark Site Designations — Sorting the Results by Their Headers

  @S01 @p1
  Scenario: A header click sorts the results on the server, ascending, then descending, then not at all
    Given I am on the Mark Site Designation Search page
    When I search mark site designations by the timber mark with results
    Then the mark site designation results should be in "MSD_NUMBER ASC" order
    And the mark site designation results offer no Clear sort
    When I click the mark site designation results header "Expiry Date"
    Then the mark site designation search should have been sorted by "EXPIRY_DATE ASC"
    And the mark site designation results header "Expiry Date" should be sorted "ascending"
    And the mark site designation results should be in "EXPIRY_DATE ASC, MSD_NUMBER ASC" order
    When I click the mark site designation results header "Expiry Date"
    Then the mark site designation search should have been sorted by "EXPIRY_DATE DESC"
    And the mark site designation results header "Expiry Date" should be sorted "descending"
    And the mark site designation results should be in "EXPIRY_DATE DESC, MSD_NUMBER ASC" order
    When I click the mark site designation results header "Expiry Date"
    Then the mark site designation search should have been sorted by "none"
    And the mark site designation results header "Expiry Date" should be sorted "none"
    And the mark site designation results should be in "MSD_NUMBER ASC" order

  @S01 @p1
  Scenario: Several headers sort the results in combination, the first clicked deciding
    Given I am on the Mark Site Designation Search page
    When I search mark site designations by the timber mark with results
    And I click the mark site designation results header "Expiry Date"
    Then the mark site designation search should have been sorted by "EXPIRY_DATE ASC"
    When I click the mark site designation results header "MSD #"
    And I click the mark site designation results header "MSD #"
    Then the mark site designation search should have been sorted by "EXPIRY_DATE ASC, MSD_NUMBER DESC"
    And the mark site designation results header "Expiry Date" should be sorted "ascending"
    And the mark site designation results header "MSD #" should be sorted "descending"
    And the mark site designation results should be in "EXPIRY_DATE ASC, MSD_NUMBER DESC" order
    When I click the mark site designation results header "Designated District"
    Then the mark site designation search should have been sorted by "EXPIRY_DATE ASC, MSD_NUMBER DESC, DESIGNATED_DISTRICT ASC"
    # Taking the first column out leaves the others, in their order.
    When I click the mark site designation results header "Expiry Date"
    And I click the mark site designation results header "Expiry Date"
    Then the mark site designation search should have been sorted by "MSD_NUMBER DESC, DESIGNATED_DISTRICT ASC"
    And the mark site designation results header "Expiry Date" should be sorted "none"
    And the mark site designation results should be in "MSD_NUMBER DESC" order

  @S01 @p1
  Scenario: Clear sort returns the results to their default order by timber mark, then MSD #
    Given I am on the Mark Site Designation Search page
    When I search mark site designations by the timber mark with results
    And I click the mark site designation results header "Effective Date"
    And I click the mark site designation results header "Effective Date"
    And I click the mark site designation results header "Designated District"
    Then the mark site designation results should be in "EFFECTIVE_DATE DESC, DESIGNATED_DISTRICT ASC, MSD_NUMBER ASC" order
    When I clear the mark site designation results sort
    Then the mark site designation search should have been sorted by "none"
    And the mark site designation results header "Effective Date" should be sorted "none"
    And the mark site designation results header "Designated District" should be sorted "none"
    And the mark site designation results should be in "TIMBER_MARK ASC, MSD_NUMBER ASC" order
    And the mark site designation results offer no Clear sort

  # Every results column is a sortable header (legacy offered no sort at all).
  @S01 @p2
  Scenario Outline: Each results column sorts the search on the server by its own column
    Given I am on the Mark Site Designation Search page
    When I search mark site designations by the timber mark with results
    And I click the mark site designation results header "<header>"
    Then the mark site designation search should have been sorted by "<column> ASC"
    And the mark site designation results should be in "<column> ASC, MSD_NUMBER ASC" order

    Examples:
      | header              | column              |
      | MSD #               | MSD_NUMBER          |
      | Timber Mark         | TIMBER_MARK         |
      | Effective Date      | EFFECTIVE_DATE      |
      | Expiry Date         | EXPIRY_DATE         |
      | Designated District | DESIGNATED_DISTRICT |
