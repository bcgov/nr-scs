import {
  TextInput,
  RadioButtonGroup,
  RadioButton,
  Grid,
  Column,
} from '@carbon/react';
import { type FC } from 'react';

import FormSelect from '@/components/core/FormSelect';
import './index.scss';

/** Report output formats. The select always holds one (PDF by default), so it has no placeholder. */
const FILE_FORMAT_OPTIONS = [
  { value: 'PDF', text: 'PDF' },
  { value: 'MS Excel', text: 'MS Excel' },
];

interface Props {
  fileFormat?: string;
  onFileFormatChange?: (value: string) => void;
  emailRecipient?: string;
  onEmailRecipientChange?: (value: string) => void;
  previewReport?: string;
  onPreviewChange?: (value: string) => void;
  validationError?: string | null;
  disabled?: boolean;
  showHeading?: boolean;
  /**
   * 'grid' (default): a headed two-column grid. 'inline': the options side by side with no heading.
   * 'cells': the three options as siblings, no wrapper, for a caller's `criteria-grid` — nr-cbr's
   * criteria layout, four fields to a row (see ReportPage); the first starts a row of its own.
   */
  variant?: 'grid' | 'inline' | 'cells';
}

const ReportOutputOptions: FC<Props> = ({
  fileFormat,
  onFileFormatChange,
  emailRecipient = '',
  onEmailRecipientChange,
  previewReport = 'Yes',
  onPreviewChange,
  validationError,
  disabled = false,
  showHeading = true,
  variant = 'grid',
}: Props) => {
  const fileFormatSelect = onFileFormatChange ? (
    <FormSelect
      id="file-format"
      value={fileFormat ?? 'PDF'}
      onChange={onFileFormatChange}
      options={FILE_FORMAT_OPTIONS}
      placeholder={null}
      disabled={disabled}
      labelText="File Format"
    />
  ) : null;

  const emailInput = (
    <>
      <TextInput
        id="email-recipient"
        value={emailRecipient}
        onChange={(e: React.ChangeEvent<HTMLInputElement>) => onEmailRecipientChange?.(e.target.value)}
        disabled={disabled}
        placeholder=""
        labelText="Email Recipient"
      />
      {validationError ? (
        <p className="report-output-email-error" role="alert">
          {validationError}
        </p>
      ) : null}
    </>
  );

  const previewGroup = (
    <RadioButtonGroup
      legendText="Preview Report"
      aria-label="Preview Report"
      name="preview"
      valueSelected={previewReport}
      // Both radio values below are strings, so Carbon's `string | number` selection is a string here.
      onChange={(value) => onPreviewChange?.(value as string)}
      disabled={disabled}
    >
      <RadioButton labelText="Yes" value="Yes" id="preview-yes" />
      <RadioButton labelText="No" value="No" id="preview-no" />
    </RadioButtonGroup>
  );

  if (variant === 'cells') {
    return (
      <>
        {fileFormatSelect ? (
          <div className="report-output-options__format report-output-options__row-start">{fileFormatSelect}</div>
        ) : null}
        <div className={`report-output-options__email${fileFormatSelect ? '' : ' report-output-options__row-start'}`}>
          {emailInput}
        </div>
        <div className="report-output-options__preview">{previewGroup}</div>
      </>
    );
  }

  if (variant === 'inline') {
    return (
      <div className="report-output-options--inline">
        {fileFormatSelect ? <div className="report-output-options__format">{fileFormatSelect}</div> : null}
        <div className="report-output-options__email">{emailInput}</div>
        <div className="report-output-options__preview">{previewGroup}</div>
      </div>
    );
  }

  return (
    <>
      {showHeading ? (
        <h4 style={{ marginBottom: '24px' }}>Provide Report Output Options</h4>
      ) : null}

      <Grid className="report-output-form scs__form__grid" style={{ rowGap: '32px' }}>
        {fileFormatSelect ? (
          <Column lg={8} md={4} sm={4}>
            {fileFormatSelect}
          </Column>
        ) : null}

        <Column lg={8} md={4} sm={4}>
          {emailInput}
        </Column>

        <Column lg={8} md={4} sm={4}>
          {previewGroup}
        </Column>
      </Grid>
    </>
  );
};

export default ReportOutputOptions;
