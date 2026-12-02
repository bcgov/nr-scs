import {
  Column,
  Form,
  Grid,
  InlineNotification,
  Select,
  SelectItem,
  TextInput,
} from '@carbon/react';
import { Search as SearchIcon } from '@carbon/icons-react';
import type { FormEvent, ReactNode } from 'react';

import Button from '@/components/core/Button';
import PageTitle from '@/components/core/PageTitle';
import SortOptions from '@/components/core/SortOptions';
import TableResource from '@/components/Form/TableResource';
import type { PageableResponse, TableHeaderType } from '@/components/Form/TableResource/types';

import './RiskAssessmentSearchLayout.scss';

/** A `{ value, label }` pair as produced by `mapStaticLovOptions`. */
export type LovOption = { value: string; label: string };

type Props<Row> = {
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

  sortOptions: { value: string; label: string }[];
  primarySort: string;
  secondarySort: string;
  onPrimarySortChange: (value: string) => void;
  onSecondarySortChange: (value: string) => void;

  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onReset: () => void;

  tableHeaders: TableHeaderType<Row>[];
  content: PageableResponse<Row>;
  tableLoading: boolean;
  tableError: boolean;
  onPageChange: (paging: { page: number; pageSize: number }) => void;
};

/**
 * The shared shell for the two risk-assessment query screens. Scaler and Scale Site risk
 * assessments run the same search form over the same three common filters, sort options, actions
 * and results table; only their titles, class names, own filter fields and columns differ, which
 * come in as props and `children`.
 */
const RiskAssessmentSearchLayout = <Row,>({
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
  sortOptions,
  primarySort,
  secondarySort,
  onPrimarySortChange,
  onSecondarySortChange,
  onSubmit,
  onReset,
  tableHeaders,
  content,
  tableLoading,
  tableError,
  onPageChange,
}: Props<Row>) => {
  const total = content?.page?.totalElements ?? 0;

  return (
    // Laid out as Scaler Search / nr-cbr's Site Search: title, criteria four per row, Clear / Search
    // right-aligned under them, then the results once a search has been run.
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

          {/* The order is the search's own (sent with it, sorted by the server), so it stays a pair of
              selects rather than the results' column headers. */}
          <div className="criteria-grid risk-assessment-search__sort">
            <SortOptions
              layout="cells"
              options={sortOptions}
              primarySort={primarySort}
              onPrimarySortChange={onPrimarySortChange}
              secondarySort={secondarySort}
              onSecondarySortChange={onSecondarySortChange}
              disabled={disabled}
            />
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
          <TableResource
            title={`${resultsTitle} — ${total} match${total === 1 ? '' : 'es'}`}
            headers={tableHeaders}
            content={content}
            loading={tableLoading}
            error={tableError}
            onPageChange={onPageChange}
          />
        </Column>
      ) : null}
    </Grid>
  );
};

export default RiskAssessmentSearchLayout;
