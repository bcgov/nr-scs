import { Search as SearchIcon } from '@carbon/icons-react';
import { Column, Form, Grid, InlineNotification, Select, SelectItem, TextInput } from '@carbon/react';
import type { FormEvent, ReactNode } from 'react';

import Button from '@/components/core/Button';
import PageTitle from '@/components/core/PageTitle';
import SearchResultsTable, { type SearchResultsColumn } from '@/components/core/SearchResultsTable';
import type { SortOrder } from '@/utils/headerSort';

import { RISK_ASSESSMENT_PAGE_SIZES } from './riskAssessmentSearchPaging';

import './RiskAssessmentSearchLayout.scss';

/** A `{ value, label }` pair as produced by `mapStaticLovOptions`. */
export type LovOption = { value: string; label: string };

/** The results table: one page of rows, paged and sorted in the database by the screen. */
export type RiskAssessmentResults<Row, SortColumn extends string> = {
  /** Prefix for the table's data-testids (`${testId}-results`, `${testId}-sort-${column}`, …). */
  testId: string;
  /** "No scaler risk assessments found." */
  emptyText: string;
  columns: SearchResultsColumn<Row, SortColumn>[];
  rows: Row[];
  rowKey: (row: Row) => string;
  totalItems: number;
  loading: boolean;
  /** True when the search failed: its banner shows instead of rows that do not answer it. */
  error: boolean;
  /** Zero-based. */
  page: number;
  pageSize: number;
  onPageChange: (next: { page: number; pageSize: number }) => void;
  sort: SortOrder<SortColumn>;
  onSortChange: (next: SortOrder<SortColumn>) => void;
};

type Props<Row, SortColumn extends string> = {
  /** Page/form/notification/results class names, which differ per screen. */
  pageClassName: string;
  formClassName: string;
  notificationClassName: string;
  resultsClassName: string;

  title: string;
  subtitle: string;
  breadCrumbs: { name: string; path?: string }[];

  lovError: string | null;
  serverError: string | null;
  onDismissServerError: () => void;

  /** True once a search has been run: the results appear only then. */
  hasSearched: boolean;
  /** The results' heading noun: "Scaler Risk Assessments" → "Scaler Risk Assessments — 3 matches". */
  resultsTitle: string;
  /** True while a LOV is loading or a search is in flight; disables every control. */
  disabled: boolean;

  // --- The three filters both screens share ---
  riskQuestionnaireId: string;
  riskTypeCode: string;
  completeInd: string;
  riskLevelOptions: LovOption[];
  onInputChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void;

  /** The screen's own criteria, rendered after the three shared ones as cells of the criteria grid. */
  children: ReactNode;

  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onReset: () => void;

  results: RiskAssessmentResults<Row, SortColumn>;
};

/**
 * The shared shell for the two risk-assessment query screens. Scaler and Scale Site risk
 * assessments run the same search form over the same three common filters, actions and results
 * table (paged and sorted in the database by its headers, as Scale Site Search); only their titles,
 * class names, own filter fields and columns differ, which come in as props and `children`.
 */
const RiskAssessmentSearchLayout = <Row, SortColumn extends string>({
  pageClassName,
  formClassName,
  notificationClassName,
  resultsClassName,
  title,
  subtitle,
  breadCrumbs,
  lovError,
  serverError,
  onDismissServerError,
  hasSearched,
  resultsTitle,
  disabled,
  riskQuestionnaireId,
  riskTypeCode,
  completeInd,
  riskLevelOptions,
  onInputChange,
  children,
  onSubmit,
  onReset,
  results,
}: Props<Row, SortColumn>) => (
  // Laid out as Scale Site Search / nr-cbr's Site Search: title, criteria four per row, Clear / Search
  // right-aligned under them, then the results once a search has been run. Ordering is by the
  // results' column headers.
  <Grid fullWidth className={`default-grid ${pageClassName}`}>
    <PageTitle title={title} subtitle={subtitle} breadCrumbs={breadCrumbs} />

    {lovError || serverError ? (
      <Column sm={4} md={8} lg={16}>
        {lovError ? (
          <InlineNotification
            kind="error"
            lowContrast
            title="Could not load dropdown options"
            subtitle={lovError}
            hideCloseButton
            className={notificationClassName}
          />
        ) : null}

        {serverError ? (
          <InlineNotification
            kind="error"
            lowContrast
            title="Search failed"
            subtitle={serverError}
            onCloseButtonClick={onDismissServerError}
            className={notificationClassName}
          />
        ) : null}
      </Column>
    ) : null}

    <Column sm={4} md={8} lg={16}>
      <Form onSubmit={onSubmit} className={formClassName}>
        <div className="criteria-grid">
          <TextInput
            id="riskQuestionnaireId"
            name="riskQuestionnaireId"
            labelText="Assessment ID"
            value={riskQuestionnaireId}
            onChange={onInputChange}
            disabled={disabled}
          />

          <Select
            id="riskTypeCode"
            name="riskTypeCode"
            labelText="Level"
            value={riskTypeCode}
            onChange={onInputChange}
            disabled={disabled}
          >
            <SelectItem value="" text="" />
            {riskLevelOptions.map((option) => (
              <SelectItem key={option.value} value={option.value} text={option.label} />
            ))}
          </Select>

          <Select
            id="completeInd"
            name="completeInd"
            labelText="Complete"
            value={completeInd}
            onChange={onInputChange}
            disabled={disabled}
          >
            <SelectItem value="" text="" />
            <SelectItem value="Y" text="Yes" />
            <SelectItem value="N" text="No" />
          </Select>

          {children}
        </div>

        <div className="criteria-actions">
          <Button type="button" kind="ghost" onClick={onReset} disabled={disabled}>
            Clear
          </Button>
          <Button type="submit" renderIcon={SearchIcon} disabled={disabled}>
            Search
          </Button>
        </div>
      </Form>
    </Column>

    {hasSearched ? (
      <Column sm={4} md={8} lg={16} className={`risk-assessment-search__results ${resultsClassName}`}>
        {/* A failed search shows its banner, not the previous search's rows as if they answered it. */}
        {results.error ? null : (
          <SearchResultsTable
            title={resultsTitle}
            emptyText={results.emptyText}
            testId={results.testId}
            columns={results.columns}
            rows={results.rows}
            rowKey={results.rowKey}
            totalItems={results.totalItems}
            loading={results.loading}
            // Carbon's Pagination is one-based.
            page={results.page + 1}
            pageSize={results.pageSize}
            pageSizes={RISK_ASSESSMENT_PAGE_SIZES}
            onPageChange={results.onPageChange}
            sort={results.sort}
            onSortChange={results.onSortChange}
          />
        )}
      </Column>
    ) : null}
  </Grid>
);

export default RiskAssessmentSearchLayout;
