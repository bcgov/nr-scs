import { Add, Location } from '@carbon/icons-react';
import { Column, Grid, InlineNotification } from '@carbon/react';
import type { FC, FocusEvent, ReactNode } from 'react';

import TableRemoveButton from '@/components/Form/TableRemoveButton';
import Button from '@/components/core/Button';
import RecordCard from '@/components/core/RecordCard';
import ScaleSiteCombo from '@/components/core/ScaleSiteCombo';
import TableResource from '@/components/Form/TableResource';
import { type PageableResponse, type TableHeaderType } from '@/components/Form/TableResource/types';
import { type ScaleSiteSearchResult } from '@/services/scaleSites.service';

import './index.scss';

export type SelectedScaleSite = {
  scaleSiteIdNmbr: string;
  siteName?: string | null;
};

type ScaleSitesSectionProps = {
  districtWideInd: '' | 'Y' | 'N';
  scaleSiteInput: string;
  onScaleSiteInputChange: (value: string) => void;
  scaleSites: SelectedScaleSite[];
  /** Adds the site # typed in full (the host looks it up first). */
  onAddScaleSite: () => void;
  /** A site picked from the Site # type-ahead's suggestions: the host adds it to the list. */
  onPickScaleSite: (site: ScaleSiteSearchResult) => void;
  onRemoveScaleSite: (scaleSiteIdNmbr: string) => void;
  isAddingScaleSite?: boolean;
  addDisabled?: boolean;
  /** Disables the Site # type-ahead. */
  pickDisabled?: boolean;
  labelText: ReactNode;
  invalid?: boolean;
  invalidText?: string;
  sectionError?: string | null;
  sectionErrorTitle?: string;
  /**
   * Opt-in: render the section as a record card (nr-cbr's layout), titled "Scale Sites", instead of a
   * divider and heading. Off by default so hosts not yet converted keep their layout.
   */
  asCard?: boolean;
  /**
   * The list can't change (an edit locked by an issued letter): no Site # type-ahead, Add or Remove,
   * and an empty list reads as a sentence. Card layout only.
   */
  readOnly?: boolean;
  /**
   * Called when focus leaves the Site # row (the type-ahead and its Add button) for somewhere else
   * on the page: the host's useFieldErrors `leave`, so the list's error shows from then on. Moving
   * from the type-ahead to Add does not count as leaving.
   */
  onFieldBlur?: () => void;
};

/** The Remove column: a remove button per row, right-aligned. */
const removeColumn = (onRemoveScaleSite: (scaleSiteIdNmbr: string) => void) => ({
  key: 'remove',
  header: '\u00A0',
  selected: true,
  renderAs: (_value: unknown, row: SelectedScaleSite) => (
    <div style={{ textAlign: 'right' }}>
      <TableRemoveButton onClick={() => onRemoveScaleSite(row.scaleSiteIdNmbr)} />
    </div>
  ),
});

/** The card's list: the table, or — when the list can't change — a sentence for an empty one. */
const cardListBody = (table: ReactNode, readOnly: boolean): ReactNode => {
  if (table) {
    return <div className="record-card__table-scroll">{table}</div>;
  }
  return readOnly ? <p className="record-card__empty">No scale sites recorded.</p> : null;
};

const ScaleSitesSection: FC<ScaleSitesSectionProps> = ({
  districtWideInd,
  scaleSiteInput,
  onScaleSiteInputChange,
  scaleSites,
  onAddScaleSite,
  onPickScaleSite,
  onRemoveScaleSite,
  isAddingScaleSite = false,
  addDisabled = false,
  pickDisabled = false,
  labelText,
  invalid = false,
  invalidText,
  sectionError,
  sectionErrorTitle = 'Scale Sites',
  asCard = false,
  readOnly = false,
  onFieldBlur,
}) => {
  if (districtWideInd !== 'N') {
    return null;
  }

  const scaleSiteTableContent: PageableResponse<SelectedScaleSite> = {
    content: scaleSites.map((site) => ({ ...site, id: site.scaleSiteIdNmbr })),
    page: {
      size: Math.max(1, scaleSites.length),
      number: 0,
      totalElements: scaleSites.length,
      totalPages: 1,
    },
  };

  const errorNode = sectionError ? (
    <InlineNotification
      kind="error"
      lowContrast
      title={sectionErrorTitle}
      subtitle={sectionError}
      style={{ marginBottom: '16px' }}
    />
  ) : null;

  // The Site # type-ahead: a pick goes straight into the list (as the search dialog's pick did) and
  // the field empties for the next; a site # typed in full is added with Add.
  const onRowBlur = onFieldBlur
    ? (event: FocusEvent<HTMLDivElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          onFieldBlur();
        }
      }
    : undefined;
  const inputRow = (
    <div className="scale-sites-section__input-row" onBlur={onRowBlur}>
      <ScaleSiteCombo
        id="scale-site-number"
        titleText={labelText}
        value={scaleSiteInput}
        onChange={onScaleSiteInputChange}
        onPick={onPickScaleSite}
        clearOnSelect
        disabled={pickDisabled}
        invalid={invalid}
        invalidText={invalidText}
      />
      <div className="scale-sites-section__button-group">
        <Button
          kind="secondary"
          className="scs__input-search-button"
          onClick={onAddScaleSite}
          disabled={addDisabled}
          renderIcon={Add}
        >
          {isAddingScaleSite ? 'Adding...' : 'Add'}
        </Button>
      </div>
    </div>
  );

  const table =
    scaleSites.length > 0 ? (
      <TableResource
        headers={
          [
            { key: 'scaleSiteIdNmbr', header: 'Site #', selected: true },
            { key: 'siteName', header: 'Site Name', selected: true },
            ...(readOnly ? [] : [removeColumn(onRemoveScaleSite)]),
          ] as TableHeaderType<SelectedScaleSite>[]
        }
        content={scaleSiteTableContent}
        loading={false}
        error={false}
        size={asCard ? 'md' : undefined}
      />
    ) : null;

  if (asCard) {
    return (
      <RecordCard title="Scale Sites" icon={Location} testId="scale-sites-section">
        {errorNode}
        {readOnly ? null : (
          <div className="criteria-grid scale-sites-section__card-controls">
            <div className="criteria-grid__wide">{inputRow}</div>
          </div>
        )}
        {cardListBody(table, readOnly)}
      </RecordCard>
    );
  }

  return (
    <>
      <div className="scs__form__divider" />
      <h4 className="scs__form__section-title">Scale Sites</h4>
      {errorNode}
      <Grid className="scs__form__grid scale-sites-section__grid">
        <Column lg={8} md={8} sm={4}>
          {inputRow}
        </Column>
      </Grid>
      {table}
    </>
  );
};

export default ScaleSitesSection;
