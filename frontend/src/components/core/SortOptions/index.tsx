import { Grid, Column } from '@carbon/react';
import { type FC } from 'react';

import FormSelect from '@/components/core/FormSelect';

interface Option {
  value: string;
  label: string;
}

interface Props {
  title?: string;
  options: Option[];
  secondaryOptions?: Option[];
  primarySort: string;
  onPrimarySortChange: (value: string) => void;
  secondarySort: string;
  onSecondarySortChange: (value: string) => void;
  includeEmptySecondary?: boolean;
  size?: 'sm' | 'md' | 'lg';
  /**
   * 'boxed' (default) and 'form' render a titled section. 'cells' renders only the two selects, as
   * siblings, for a caller to place in its own `criteria-grid` (nr-cbr's criteria layout).
   */
  layout?: 'boxed' | 'form' | 'cells';
  showHeading?: boolean;
  disabled?: boolean;
}

const SortOptions: FC<Props> = ({
  title = 'Choose your sort order.',
  options,
  secondaryOptions,
  primarySort,
  onPrimarySortChange,
  secondarySort,
  onSecondarySortChange,
  includeEmptySecondary = true,
  layout = 'boxed',
  showHeading = true,
  disabled = false,
}) => {
  const resolvedSecondaryOptions = secondaryOptions ?? options;
  const toSelectOptions = (opts: Option[]) => opts.map((opt) => ({ value: opt.value, text: opt.label }));

  // The sort selects are FormSelects with no "Select…" placeholder: Primary always holds a sort, and
  // Secondary's blank entry is its own wording ("None", or blank in the boxed layout), meaning no
  // second sort. A sort is never a retired value, so nothing is shown as "(no longer available)".
  const primarySelect = (labelText: string, hideLabel = false) => (
    <FormSelect
      id="primary-sort"
      value={primarySort}
      onChange={onPrimarySortChange}
      options={toSelectOptions(options)}
      placeholder={null}
      disabled={disabled}
      labelText={labelText}
      hideLabel={hideLabel}
    />
  );
  const secondarySelect = (labelText: string, emptyText: string, hideLabel = false) => (
    <FormSelect
      id="secondary-sort"
      value={secondarySort}
      onChange={onSecondarySortChange}
      options={toSelectOptions(resolvedSecondaryOptions)}
      placeholder={includeEmptySecondary ? emptyText : null}
      disabled={disabled}
      labelText={labelText}
      hideLabel={hideLabel}
    />
  );

  if (layout === 'cells') {
    return (
      <>
        {primarySelect('Primary Sort')}
        {secondarySelect('Secondary Sort', 'None')}
      </>
    );
  }

  if (layout === 'form') {
    return (
      <section className="report-section sort">
        {showHeading ? <h4 style={{ marginBottom: '32px' }}>{title}</h4> : null}
              <Grid className="scs__form__grid" style={{ rowGap: '32px' }}>
          <Column lg={8} md={8} sm={4}>
            {primarySelect('Primary Sort')}
          </Column>
          <Column lg={8} md={8} sm={4}>
            {secondarySelect('Secondary Sort', 'None')}
          </Column>
        </Grid>
        <div style={{ borderTop: '1px solid var(--cds-border-subtle)', marginTop: '32px', marginBottom: '40px' }} />
      </section>
    );
  }

  return (
    <section className="report-section sort">
      <h4 style={{ marginBottom: '32px' }}>{title}</h4>
      <div className="params-table sort-table">
        <div className="sort-columns">
          <div className="sort-col">
            <label className="param-label" htmlFor="primary-sort">Primary Sort</label>
            {primarySelect('', true)}
          </div>

          <div className="sort-col">
            <label className="param-label" htmlFor="secondary-sort">Secondary Sort</label>
            {secondarySelect('', '', true)}
          </div>
        </div>
      </div>
      <div style={{ borderTop: '1px solid var(--cds-border-subtle)', marginTop: '32px', marginBottom: '40px' }} />
    </section>
  );
};

export default SortOptions;
