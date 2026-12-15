import { Column, Form, Grid, InlineNotification } from '@carbon/react';
import type { ComponentProps, FC, FocusEvent, ReactNode } from 'react';
import { useMemo } from 'react';

import Button from '@/components/core/Button';
import PageTitle from '@/components/core/PageTitle';
import ReportOutputOptions from '@/components/core/ReportOutputOptions';
import SortOptions from '@/components/core/SortOptions';
import { holdFocus, useFieldErrors } from '@/hooks/useFieldErrors';
import { isValidEmail } from '@/utils/email';

import './index.scss';

export type ReportOutputOptionsProps = ComponentProps<typeof ReportOutputOptions>;
export type SortOptionsProps = ComponentProps<typeof SortOptions>;

type ReportPageOutputOptions = ReportOutputOptionsProps & {
  onSend?: () => void;
  onReset?: () => void;
  onBack?: () => void;
  onValidationError?: (message: string) => void;
  /**
   * Send / View Report was pressed but the output options refused it, so `onSend` is not called. A page
   * with criteria of its own shows all of their errors here too (its `useFieldErrors` `submit`), so the
   * one press shows every error on the screen.
   */
  onSendRefused?: () => void;
  sendDisabled?: boolean;
  layout?: 'boxed' | 'form';
};


interface Props {
  title: string;
  subtitle?: string;
  formClassName: string;
  isLoading: boolean;
  success?: string | null;
  error?: string | null;
  children: ReactNode;
  outputOptions: ReportPageOutputOptions;
  sortOrder?: SortOptionsProps | null;
  showParametersHeading?: boolean;
  parametersHeading?: string;
  /**
   * 'legacy' (default): the boxed form with section headings. 'criteria': nr-cbr's report layout —
   * a full-width page with a "Reports" breadcrumb, the criteria (the children, laid out by the page in
   * a `criteria-grid`), the sort selects in a row of their own, then the output options and the
   * buttons right-aligned in `criteria-actions`. No section headings in this layout.
   */
  variant?: 'legacy' | 'criteria';
}

/** The Reports section opens on its first screen (as Queries' breadcrumb opens Client Search). */
const REPORTS_BREADCRUMB = [{ name: 'Reports', path: '/reports/scaler-register' }];

/**
 * Why the output options cannot be sent: no preview without an email recipient, or a malformed one.
 * Null when they can.
 */
/** The Email Recipient input's id (ReportOutputOptions), whose blur shows its error. */
const EMAIL_RECIPIENT_ID = 'email-recipient';

const outputValidationError = (
  previewReport: ReportPageOutputOptions['previewReport'],
  emailRecipient: ReportPageOutputOptions['emailRecipient'],
): string | null => {
  const trimmedEmail = (emailRecipient ?? '').trim();

  if (previewReport === 'No' && !trimmedEmail) {
    return 'If Preview Report has been set to No then the Email Recipient is required.';
  }

  if (trimmedEmail && !isValidEmail(trimmedEmail)) {
    return 'Email Recipient must be a valid email address.';
  }

  return null;
};

const ReportNotifications: FC<{ isLoading: boolean; success?: string | null; error?: string | null }> = ({
  isLoading,
  success,
  error,
}) => (
  <>
    {isLoading ? (
      <InlineNotification kind="info" title="Report Generating..." lowContrast className="mt-4" />
    ) : null}

    {success ? (
      <InlineNotification kind="success" title={success} lowContrast className="mt-4" />
    ) : null}

    {error ? (
      <InlineNotification kind="error" title="Unable to submit report" subtitle={error} lowContrast className="mt-4" />
    ) : null}
  </>
);

type ActionsProps = {
  outputOptions: ReportPageOutputOptions;
  onSend: () => void;
  outputDisabled: boolean;
  sendDisabled: boolean;
};

/** The criteria layout's buttons, right-aligned (nr-cbr's): Back, a ghost Clear, then the report's action. */
const CriteriaActions: FC<ActionsProps> = ({ outputOptions, onSend, outputDisabled, sendDisabled }) => (
  <div className="criteria-actions report-page__actions">
    {outputOptions.onBack ? (
      <Button kind="secondary" onClick={outputOptions.onBack} disabled={outputDisabled}>
        Back
      </Button>
    ) : null}
    {outputOptions.onReset ? (
      <Button kind="ghost" onMouseDown={holdFocus} onClick={outputOptions.onReset} disabled={outputDisabled}>
        Clear
      </Button>
    ) : null}
    {outputOptions.onSend ? (
      <Button kind="tertiary" onMouseDown={holdFocus} onClick={onSend} disabled={sendDisabled}>
        Send / View Report
      </Button>
    ) : null}
  </div>
);

/** The legacy layout's buttons: Back, Send / View Report, Reset. */
const LegacyActions: FC<ActionsProps> = ({ outputOptions, onSend, outputDisabled, sendDisabled }) => (
  <div className="form-actions">
    {outputOptions.onBack ? (
      <Button kind="tertiary" onClick={outputOptions.onBack} disabled={outputDisabled}>
        Back
      </Button>
    ) : null}
    {outputOptions.onSend ? (
      <Button kind="primary" onMouseDown={holdFocus} onClick={onSend} disabled={sendDisabled}>
        Send / View Report
      </Button>
    ) : null}
    {outputOptions.onReset ? (
      <Button kind="secondary" onMouseDown={holdFocus} onClick={outputOptions.onReset} disabled={outputDisabled}>
        Reset
      </Button>
    ) : null}
  </div>
);

const ReportPage: FC<Props> = ({
  title,
  subtitle,
  formClassName,
  isLoading,
  success,
  error,
  children,
  outputOptions,
  sortOrder,
  showParametersHeading = true,
  parametersHeading = 'Choose your report parameters.',
  variant = 'legacy',
}) => {
  const outputDisabled = outputOptions.disabled ?? isLoading;
  const sendDisabled = outputOptions.sendDisabled ?? outputDisabled;
  // The output options' error, from their values on every render, shown as nr-cbr shows errors
  // (useFieldErrors): once Email Recipient has been left, and on Send / View Report.
  const outputErrors = useMemo(
    () => ({
      emailRecipient: outputValidationError(outputOptions.previewReport, outputOptions.emailRecipient) ?? undefined,
    }),
    [outputOptions.emailRecipient, outputOptions.previewReport],
  );
  const {
    shown: shownOutputErrors,
    leave: leaveOutputField,
    submit: submitOutput,
    reset: resetOutputErrors,
  } = useFieldErrors<'emailRecipient'>(outputErrors);
  const validationError = shownOutputErrors.emailRecipient ?? null;
  const onFormBlur = (event: FocusEvent<HTMLFormElement>) => {
    if (event.target instanceof Element && event.target.id === EMAIL_RECIPIENT_ID) {
      leaveOutputField('emailRecipient');
    }
  };
  const resolvedSortOrder = sortOrder
    ? { ...sortOrder, disabled: sortOrder.disabled ?? isLoading }
    : null;

  const handleSend = () => {
    if (!submitOutput()) {
      outputOptions.onValidationError?.(outputErrors.emailRecipient ?? '');
      outputOptions.onSendRefused?.();
      return;
    }
    outputOptions.onSend?.();
  };

  // Clear / Reset starts the output options over too: nothing left, nothing sent.
  const resolvedOutputOptions = outputOptions.onReset
    ? {
        ...outputOptions,
        onReset: () => {
          resetOutputErrors();
          outputOptions.onReset?.();
        },
      }
    : outputOptions;

  const notifications = <ReportNotifications isLoading={isLoading} success={success} error={error} />;

  if (variant === 'criteria') {
    const hasNotification = isLoading || Boolean(success) || Boolean(error);
    return (
      <Grid fullWidth className="default-grid report-page">
        <PageTitle title={title} subtitle={subtitle} breadCrumbs={REPORTS_BREADCRUMB} />

        {hasNotification ? (
          <Column sm={4} md={8} lg={16} className="report-page__notifications">
            {notifications}
          </Column>
        ) : null}

        <Column sm={4} md={8} lg={16}>
          <Form
            onSubmit={(e) => e.preventDefault()}
            onBlur={onFormBlur}
            className={`report-form report-page__form ${formClassName}${isLoading ? ' is-loading' : ''}`}
          >
            {/* One grid, four fields to a row, as nr-cbr's report criteria: the report's own criteria
                (its `criteria-grid` flattened into this one), then the sort, then the output options
                starting a row of their own. */}
            <div className="criteria-grid report-page__grid">
              {children}

              {resolvedSortOrder ? <SortOptions {...resolvedSortOrder} layout="cells" /> : null}

              <ReportOutputOptions
                fileFormat={outputOptions.fileFormat}
                onFileFormatChange={outputOptions.onFileFormatChange}
                emailRecipient={outputOptions.emailRecipient}
                onEmailRecipientChange={outputOptions.onEmailRecipientChange}
                previewReport={outputOptions.previewReport}
                onPreviewChange={outputOptions.onPreviewChange}
                validationError={validationError}
                disabled={outputDisabled}
                variant="cells"
              />
            </div>

            {/* The buttons on a row of their own, right-aligned, as nr-cbr's report buttons: a ghost
                Clear, then the report's action as a tertiary button with its icon. */}
            <CriteriaActions
              outputOptions={resolvedOutputOptions}
              onSend={handleSend}
              outputDisabled={outputDisabled}
              sendDisabled={sendDisabled}
            />
          </Form>
        </Column>
      </Grid>
    );
  }

  return (
    <Grid className="report-grid">
      <Column lg={16} md={8} sm={4}>
        <PageTitle title={title} subtitle={subtitle} />

        {notifications}

        <Form
          onSubmit={(e) => e.preventDefault()}
          onBlur={onFormBlur}
          className={`report-form ${formClassName} scs__form${isLoading ? ' is-loading' : ''}`}
        >
          {showParametersHeading ? (
            <h4 className="scs__form__section-title">{parametersHeading}</h4>
          ) : null}

          {children}

          {resolvedSortOrder ? (
            <SortOptions {...resolvedSortOrder} />
          ) : null}

          <ReportOutputOptions
            fileFormat={outputOptions.fileFormat}
            onFileFormatChange={outputOptions.onFileFormatChange}
            emailRecipient={outputOptions.emailRecipient}
            onEmailRecipientChange={outputOptions.onEmailRecipientChange}
            previewReport={outputOptions.previewReport}
            onPreviewChange={outputOptions.onPreviewChange}
            validationError={validationError}
            disabled={outputDisabled}
            showHeading={outputOptions.showHeading}
          />

          <div className="scs__form__divider scs__form__divider--actions" />

          <LegacyActions
            outputOptions={resolvedOutputOptions}
            onSend={handleSend}
            outputDisabled={outputDisabled}
            sendDisabled={sendDisabled}
          />
        </Form>
      </Column>
    </Grid>
  );
};

export default ReportPage;
