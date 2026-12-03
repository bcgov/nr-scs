# Chain: UC-MNT-004.md › -detailed.md › -slices.md › gherkin/UC-MNT-004-S09 › THIS FILE
#
# Re-grounded from UC-MNT-004 S09 (delete blocked by dependent records). Unlike ExamUpgrades, this screen
# performs a CLIENT-side dependent check: Delete is a list-row action, and its click shows a "Cannot
# delete" dialog in place of the confirmation (no DELETE call). Run against a real dependent record —
# parallel-safe, no seed/cleanup. (S03 delete-without-dependents is deferred — see
# defects.md Coverage gaps: no childless real combo exists and self-seeded B/NA rows aren't reliably
# openable from the list.)

@mnt @UC-MNT-004
Feature: Maintain Valid Licence Attributes — Delete

  @S09 @p1
  Scenario: Delete is blocked when the licence attribute has dependent records
    Given a licence attribute with dependent records exists
    And I am on the Valid Licence Attributes list
    When I request to delete the dependent licence attribute from its row
    Then I should see the delete-blocked warning
    And the licence attribute should still exist
