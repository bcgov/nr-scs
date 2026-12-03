# Spec: epics.md Epic SEC — SEC-1 (Welcome / Landing) › UC-SYS-004 › pages/Landing › backend WelcomeService
#       › THIS FILE
#
# THE PAGE EVERY AUTHORIZED USER LANDS ON (the Dashboard, at /dashboard).
#
# The page used to show a summary grid — Version, Environment, Server, Roles and Organization. That grid
# was removed on 2026-12-01 when the page was restyled after nr-cbr's Dashboard, and the scenarios that
# asserted it went with it (see coverage.md). What the page still renders from the welcome summary is
# Current News (`current-news*.feature`), and the read's own failure arm, below.
@sec @SEC-1 @cross-cutting @welcome
Feature: Dashboard — the welcome summary read

  # ---------------------------------------------------------------- the read's own failure arm
  #
  # The page distinguishes "the news could not be read" from "there is no news", which matters because
  # the two would otherwise look identical. Stubbed at the response, since the branch is a property of
  # the page rather than of the backend. A 500 and not a 401: a 401 is intercepted globally and signs
  # the user out instead — that path is `../chrome-boundaries/error-containment.feature`'s.

  @p1 @UC-SYS-004 @S04
  Scenario: A failed welcome read is reported rather than shown as empty news
    Given I am signed in through IDIR
    And the welcome summary cannot be read
    When I open the welcome page
    Then the news should be reported unavailable
