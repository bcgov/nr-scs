# Spec: the roles & permissions matrix §3 column `OWN` (+ §4 prose)
#       › RolePermissions.scaleSiteOwner() (backend enforcer) › permissions.ts (frontend mirror) › THIS FILE
#
# LEVEL 1 of 3 — GUI. What the application OFFERS a scale site owner: navigation entries, record tabs,
# and in-page write controls. This level proves the permission mirror turns a call the API would refuse
# into a control that was never rendered. It does NOT prove containment — see url-access.feature and
# api-access.feature for that.
#
# The role is the MIRROR IMAGE of the industry scaler, and this file is where that shows most: the owner
# lives on the SCALE-SITE record (nine readable tabs) and opens only its own scaler record — it sees other
# people's scalers as licence numbers only (2026-12-15) — while the industry scaler is the other way round. Where a scenario exists only to pin that inversion, the
# comment says so.
#
# Every deny scenario is paired with the same assertion run as an administrator. Without that contrast a
# "the button is not there" test also passes when the button moved, was renamed, or the page failed to
# load — i.e. it would pass for reasons that have nothing to do with the role.
@sec @SEC-9 @OWN
Feature: Scale Site Owner — GUI access

  Background:
    Given I am signed in as a scale site owner for my own client

  @p0
  Scenario: The navigation offers only the three query screens the matrix grants
    When I open the side navigation
    Then the Queries menu should offer exactly the scale site owner screens

  @p0
  Scenario: No administrative, reporting or create menu is offered
    When I open the side navigation
    Then no restricted menu should be offered to a scale site owner

  # Contrast: those menus DO render for a role that holds them, so the scenario above is asserting a role
  # decision rather than an empty or broken navigation.
  @p1
  Scenario Outline: An administrator is offered the menus the scale site owner is not
    Given I am signed in as a system administrator
    When I open the side navigation
    Then the "<menu>" menu should be offered

    Examples:
      | menu           |
      | Reports        |
      | Create         |
      | Administration |

  # ------------------------------------------------------------------ the scale-site record

  @p0
  Scenario: Every readable tab of the scale site record is available
    When I open my own scale site record
    Then the scale site record should offer every readable tab

  # The Risk Rating tab is now OFFERED. §3's "Scale Site Record – Risk Rating Criteria" reads `-` for
  # OWN, but the client's 2026-09-02 spec overrides it: this column reads the assessments on the record
  # it lives on, client-scoped. The site record therefore opens whole for this role.
  @p1
  Scenario: The Risk Rating tab is offered on the role's own scale site record
    When I open my own scale site record
    Then the scale site record should offer the Risk Rating tab

  # Every write cell in the OWN column is "-", so no tab of the site record may offer a create or edit
  # control. One scenario per tab, because each tab renders its own control and a single check would
  # silently stop covering the others.
  @p0
  Scenario Outline: No "<control>" control is offered on the site record's <tab> tab
    When I open my own scale site record on the "<tab>" tab
    Then the "<control>" control should not be offered

    Examples:
      | tab                | control                    |
      | summary            | Edit Summary               |
      | contacts           | Add Primary Contact        |
      | contacts           | Add Site Contact           |
      | authorizations     | Add Authorization          |
      | authorized-scalers | Add Authorization          |
      | msd                | Add Mark Site Designation  |
      | inspections        | Add Inspection             |
      | check-scales       | Add Check Scale            |

  # Contrast for the outline above: each of those controls exists for a role that holds the permission.
  @p1
  Scenario Outline: An administrator is offered the "<control>" control on the <tab> tab
    Given I am signed in as a system administrator
    When I open my own scale site record on the "<tab>" tab
    Then the "<control>" control should be offered

    Examples:
      | tab                | control                    |
      | summary            | Edit Summary               |
      | contacts           | Add Primary Contact        |
      | contacts           | Add Site Contact           |
      | authorizations     | Add Authorization          |
      | authorized-scalers | Add Authorization          |
      | msd                | Add Mark Site Designation  |
      | inspections        | Add Inspection             |
      | check-scales       | Add Check Scale            |

  # The Contacts tab is the one place where hiding the buttons is not enough. Gating only Edit/Delete
  # leaves a headed "Actions" column full of empty cells, so the column itself is dropped for a role
  # holding neither verb. Asserted against a site with TWO real contact rows — on an empty tab the
  # row-action denial would pass vacuously.
  @p0
  Scenario: The contacts table offers no row actions and no Actions column
    When I open my own scale site record on the "contacts" tab
    Then the contacts table should list my site's contacts
    And the contacts table should offer no row actions

  @p1
  Scenario: An administrator gets the contacts Actions column on the same record
    Given I am signed in as a system administrator
    When I open my own scale site record on the "contacts" tab
    Then the contacts table should offer row actions

  # ------------------------------------------------------------------ scalers, as licence numbers only
  #
  # The business decided on 2026-12-15 that a Scale Site Owner sees the scalers authorized at its sites as
  # licence numbers only — what the public Harvest Billing System page shows — and nothing else about them.
  # So the site's Authorized Scalers tab shows no Name column and no link to the scaler record, and that
  # scaler's record does not open. The owner's OWN scaler record does, with its Summary tab only, as in legacy. Seeded on `4313` at the owned site `619`, so the tab has a row to
  # assert on and the refused record is one the owner can genuinely see listed.
  @p0
  Scenario: The Authorized Scalers tab lists scalers by licence number only
    Given a scaler is authorized to scale at a site I own
    When I open the Authorized Scalers tab of the site that scaler is authorized at
    Then the authorized scaler should be listed by licence number only

  @p1
  Scenario: An administrator sees the scaler's name and record link on the same tab
    Given a scaler is authorized to scale at a site I own
    And I am signed in as a system administrator
    When I open the Authorized Scalers tab of the site that scaler is authorized at
    Then the authorized scaler should be listed with its name and record link

  @p0
  Scenario: A scaler authorized at my site does not open as a record
    Given a scaler is authorized to scale at a site I own
    When I open the record of the scaler authorized at my site
    Then I should be told I have no access to that record

  # The owner's own client's scaler (an owner who is personally a licensed scaler) opens with its Summary
  # tab only, as legacy showed an owner (action_lnk.sql grants SCS_OWNER scalerSummary and no other
  # scaler tab; decided 2026-12-15): no address cards, no Exams / Upgrades.
  @p0
  Scenario: My own scaler record opens with its Summary tab only
    When I open my own scaler record as a scale site owner
    Then my own scaler record should offer only its Summary tab

  # ------------------------------------------------------------------ query pages

  # Searching and creating are separate matrix rows: §3.D grants OWN "Queries – Scale Sites" but leaves
  # "Scale Site – Create" as "-". This control was ungated until SCS_OWNER was enabled.
  @p0
  Scenario: The Scale Sites query page offers no Create Scale Site control
    When I search my own scale sites
    Then the "Create Scale Site" control should not be offered

  @p1
  Scenario: An administrator is offered Create Scale Site on the same page
    Given I am signed in as a system administrator
    When I search all scale sites as an administrator
    Then the "Create Scale Site" control should be offered
