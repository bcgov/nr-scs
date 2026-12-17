import { Document, Email, Send } from '@carbon/icons-react';
import { Column, Form, Grid, InlineNotification, TextArea } from '@carbon/react';
import { type FC, useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import Button from '@/components/core/Button';
import FormSelect from '@/components/core/FormSelect';
import PageTitle from '@/components/core/PageTitle';
import RecordCard from '@/components/core/RecordCard';
import RegDistSelect from '@/components/core/RegDistSelect';
import ReportOutputOptions from '@/components/core/ReportOutputOptions';
import { useReportDownload } from '@/components/core/ReportPage/useReportDownload';
import SectionError from '@/components/core/SectionError';
import { useAuth } from '@/context/auth/useAuth';
import { trailFromState } from '@/context/breadcrumbTrail';
import { holdFocus, useFieldErrors } from '@/hooks/useFieldErrors';
import API from '@/services/APIs';
import type { RegionDistrictRollupLov } from '@/services/lov.service';
import type { ScaleSignatoryBlock } from '@/services/signatureBlocks.service';
import { detached } from '@/utils/detached';
import { isValidEmail } from '@/utils/email';
import { extractApiError, extractApiErrorAsync } from '@/utils/extractApiError';
import { requiredLabelIf } from '@/utils/requiredLabel';
import { scrollToError } from '@/utils/scrollToError';

const SIGNATURE_REQUIRED_MESSAGE = 'Signature block is required.';
const PREVIEW_EMAIL_REQUIRED_MESSAGE =
  'If Preview Report has been set to No then the Email Recipient is required.';
const EMAIL_INVALID_MESSAGE = 'Email Recipient must be a valid email address.';

/** The fields this page checks before sending. */
type LetterField = 'signature' | 'emailRecipient';

const YES_NO_OPTIONS = [
  { value: 'Y', text: 'Yes' },
  { value: 'N', text: 'No' },
];

type ReportDownload = {
  blob: Blob;
  filename?: string | null;
};

type LetterReportRequest = {
  regDist: string;
  ccField?: string;
  showSignatureBlockInd?: 'Y' | 'N';
  scaleSignatoryBlockId?: number;
  outputFormat: 'PDF';
  emailRecipient?: string;
  preview: boolean;
};

interface Props {
  /** The record the letter is for, as its own page titles it, e.g. "Scaler Authorization 149316". */
  recordLabel: string;
  /** That record's page: the default breadcrumb when the page was reached with no trail. */
  recordPath: string;
  /** The letter's name after the record in the title: "Letter" (default) or e.g. "Advisory Letter". */
  letterName?: string;
  reportBaseName: string;
  letterId: number;
  /** Where to go once the letter is sent (the host page; unchanged by the layout). */
  onBack: () => void;
  // Show the "Show … Signature" toggle (scaler / scale-site auth letters only).
  showSignatureBlockToggle?: boolean;
  // Label for that toggle when shown (legacy: `Show {reportTitle} Signature`).
  signatureLabel?: string;
  // Allow an empty signatory (check scale advisory letter R004 only).
  allowEmptySignatory?: boolean;
  createLetter: (letterId: number, payload: LetterReportRequest, token?: string) => Promise<ReportDownload>;
  /**
   * Runs once the letter is stored, before going back: a host whose lists show whether a letter exists
   * ("View Letter") clears them here, so they read it again rather than show the copy from before.
   */
  onCreated?: () => void;
}

const LetterOptionsPage: FC<Props> = ({
  recordLabel,
  recordPath,
  letterName = 'Letter',
  reportBaseName,
  letterId,
  onBack,
  showSignatureBlockToggle = true,
  signatureLabel = 'Show Signature',
  allowEmptySignatory = false,
  createLetter,
  onCreated,
}) => {
  const { userToken } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const title = `${recordLabel} ${letterName}`;

  const [regDist, setRegDist] = useState('');
  const [ccField, setCcField] = useState('');
  const [showSignatureBlockInd, setShowSignatureBlockInd] = useState<'Y' | 'N'>('Y');
  const [signatureBlocks, setSignatureBlocks] = useState<ScaleSignatoryBlock[]>([]);
  // Set when the signatory lookup itself fails (403 / 5xx / network). Kept apart from "no blocks for
  // this district" so a failed lookup can never pass for an empty one and let a letter go out unsigned.
  const [signatureBlocksError, setSignatureBlocksError] = useState<string | null>(null);
  // Bumped by "Try again" to re-run the signatory lookup for an unchanged district (e.g. after a failure).
  const [signatureBlocksReload, setSignatureBlocksReload] = useState(0);
  const [selectedBlockId, setSelectedBlockId] = useState('');
  const [emailRecipient, setEmailRecipient] = useState('');
  const [previewReport, setPreviewReport] = useState('Yes');
  // API failures (a failed send) only: the banner. A missing signatory shows under its select, the
  // email / preview rule under Email Recipient; both are worked out from the values on every render.
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [orgUnits, setOrgUnits] = useState<RegionDistrictRollupLov[]>([]);

  const downloadReport = useReportDownload('PDF', reportBaseName);

  useEffect(() => {
    let mounted = true;

    const loadOrgUnits = async () => {
      try {
        const token = await userToken();
        const results = await API.lov.getRegionDistrictRollupLov(undefined, token);
        if (!mounted) {
          return;
        }
        setOrgUnits(results ?? []);
      } catch {
        if (!mounted) {
          return;
        }
        setOrgUnits([]);
      }
    };

    loadOrgUnits();
    return () => {
      mounted = false;
    };
  }, [userToken]);

  const selectedOrgUnit = useMemo(() => {
    return orgUnits.find((opt) => String(opt.orgUnitCode ?? '') === String(regDist)) ?? null;
  }, [orgUnits, regDist]);

  const orgUnitNo = selectedOrgUnit?.code ?? null;
  const rollupRegionNo = selectedOrgUnit?.rollupRegionNo ?? null;

  useEffect(() => {
    let mounted = true;

    const loadBlocks = async () => {
      try {
        const token = await userToken();
        const requestParams: { orgUnitNo?: number; rollupRegionNo?: number } = {};

        if (orgUnitNo != null) {
          requestParams.orgUnitNo = Number(orgUnitNo);
        }

        if (rollupRegionNo != null) {
          requestParams.rollupRegionNo = Number(rollupRegionNo);
        }

        // The letter lookup, not the Maintenance search: letter authors such as the Check Scaler hold
        // LETTER_SIGNATORY_QUERY but no MAINTAIN_SIGNATORIES_* permission.
        const blocks = await API.signatureBlocks.searchLetterSignatureBlocks(requestParams, token);
        if (!mounted) {
          return;
        }
        setSignatureBlocksError(null);
        setSignatureBlocks(blocks ?? []);
        const firstId = blocks?.[0]?.scaleSignatoryBlockId;
        setSelectedBlockId(firstId ? String(firstId) : '');
      } catch (err) {
        if (!mounted) {
          return;
        }
        setSignatureBlocks([]);
        setSelectedBlockId('');
        setSignatureBlocksError(extractApiError(err, 'Unable to load signature blocks.'));
      }
    };

    loadBlocks();
    return () => {
      mounted = false;
    };
  }, [orgUnitNo, rollupRegionNo, signatureBlocksReload, userToken]);

  const blockLabel = useCallback((block: ScaleSignatoryBlock) => {
    if (block.fullName) {
      return block.signatureTitle ? `${block.fullName} - ${block.signatureTitle}` : block.fullName;
    }

    const name = [block.lastName, block.firstName].filter(Boolean).join(', ');
    return block.signatureTitle ? `${name} - ${block.signatureTitle}` : name;
  }, []);

  const signatureBlockOptions = useMemo(
    () =>
      signatureBlocks.map((block) => ({
        value: String(block.scaleSignatoryBlockId ?? ''),
        text: blockLabel(block),
      })),
    [blockLabel, signatureBlocks],
  );

  // Required on every letter but the advisory one (R004 allows no signatory) — whether or not any
  // blocks loaded. Keying this on "blocks loaded" is what let an empty picker skip the check.
  const signatureBlockRequired = !allowEmptySignatory;

  const reportRegDist = regDist.trim();

  // A failed signatory lookup can be retried without changing district (it used to be Reset's job).
  const retrySignatureBlocks = useCallback(() => {
    setSignatureBlocksError(null);
    setSignatureBlocksReload((n) => n + 1);
  }, []);

  // Cancel returns to the record: the caller's `backTo`, else the record the trail came by (with the
  // trail as it stood there, as a breadcrumb does), else back.
  const onCancel = useCallback(() => {
    const backTo = (location.state as { backTo?: unknown } | null)?.backTo;
    if (typeof backTo === 'string' && backTo) {
      detached(navigate(backTo));
      return;
    }
    const trail = trailFromState(location.state);
    const recordIndex = trail ? trail.map((crumb) => Boolean(crumb.path)).lastIndexOf(true) : -1;
    if (trail && recordIndex >= 0) {
      const crumbPath = trail[recordIndex].path as string;
      detached(
        navigate(crumbPath, recordIndex > 0 ? { state: { trail: trail.slice(0, recordIndex) } } : undefined),
      );
      return;
    }
    detached(navigate(-1));
  }, [location.state, navigate]);

  // The email / preview rules (what ReportPage checked for the report screens): under the email field.
  const emailRuleError = useCallback((): string | null => {
    const trimmedEmail = emailRecipient.trim();
    if (previewReport === 'No' && !trimmedEmail) {
      return PREVIEW_EMAIL_REQUIRED_MESSAGE;
    }
    if (trimmedEmail && !isValidEmail(trimmedEmail)) {
      return EMAIL_INVALID_MESSAGE;
    }
    return null;
  }, [emailRecipient, previewReport]);

  // The page's own rules, applied to the values as they are now, and shown as nr-cbr shows a form's
  // errors (useFieldErrors): once the field is left, and all of them on Send. A failed signatory lookup
  // has its own notification by the picker (and disables Send), so it raises no "required" too.
  const validationErrors = useMemo(
    () => ({
      signature:
        signatureBlockRequired && !signatureBlocksError && !selectedBlockId
          ? SIGNATURE_REQUIRED_MESSAGE
          : undefined,
      emailRecipient: emailRuleError() ?? undefined,
    }),
    [emailRuleError, selectedBlockId, signatureBlockRequired, signatureBlocksError],
  );
  const { shown, leave, submit } = useFieldErrors<LetterField>(validationErrors);
  const signatureError = shown.signature ?? null;
  const emailError = shown.emailRecipient ?? null;

  const payload: LetterReportRequest = useMemo(
    () => ({
      regDist: reportRegDist,
      ccField: ccField || undefined,
      showSignatureBlockInd: showSignatureBlockToggle ? showSignatureBlockInd : undefined,
      // Omitted — never `Number('')`, i.e. 0 — when nothing is selected.
      scaleSignatoryBlockId: selectedBlockId ? Number(selectedBlockId) : undefined,
      outputFormat: 'PDF',
      emailRecipient: emailRecipient || undefined,
      preview: previewReport === 'Yes',
    }),
    [
      allowEmptySignatory,
      ccField,
      emailRecipient,
      previewReport,
      reportRegDist,
      selectedBlockId,
      showSignatureBlockInd,
      showSignatureBlockToggle,
    ],
  );

  const handleSend = useCallback(async () => {
    if (!submit()) {
      // Client-side validation: each under its field, no banner.
      setError(null);
      setSuccess(null);
      scrollToError();
      return;
    }

    if (!letterId || letterId <= 0) {
      setError('Invalid letter id.');
      return;
    }

    // A failed signatory lookup already shows its own notification by the picker (and disables Send).
    if (signatureBlocksError) {
      return;
    }

    setError(null);
    setSuccess(null);
    setIsLoading(true);

    try {
      const token = await userToken();
      const { blob, filename } = await createLetter(letterId, payload, token);

      if (previewReport === 'Yes' || !emailRecipient) {
        downloadReport(blob, filename);
      }

      setSuccess('Letter generated');
      onCreated?.();
      onBack();
    } catch (err) {
      // The letter is requested as a file (responseType 'blob'), so a failure's `{ code, message }` body
      // arrives as a Blob: read it, or the banner can only say "Request failed with status code 500".
      setError(await extractApiErrorAsync(err, 'Unable to submit letter request'));
    } finally {
      setIsLoading(false);
    }
  }, [
    letterId,
    createLetter,
    downloadReport,
    emailRecipient,
    onBack,
    onCreated,
    payload,
    previewReport,
    signatureBlocksError,
    submit,
    userToken,
  ]);

  return (
    // Laid out as the create pages (nr-cbr's Add Site): the title with Cancel and Send beside it, then
    // the options as cards on a grey pane.
    <Grid fullWidth className="default-grid letter-options-page">
      <PageTitle title={title} breadCrumbs={[{ name: recordLabel, path: recordPath }]}>
        <div className="page-title-actions">
          <Button kind="secondary" onMouseDown={holdFocus} onClick={onCancel} disabled={isLoading} noIcon>
            Cancel
          </Button>
          <Button
            kind="primary"
            renderIcon={Send}
            onMouseDown={holdFocus}
            onClick={() => void handleSend()}
            // A failed signatory lookup blocks sending outright; the notification in the card says why.
            disabled={isLoading || signatureBlocksError != null}
          >
            {isLoading ? 'Sending…' : 'Send / View Letter'}
          </Button>
        </div>
      </PageTitle>

      <Column sm={4} md={8} lg={16}>
        <Form
          onSubmit={(e) => e.preventDefault()}
          className={`letter-options-form record-page__pane${isLoading ? ' is-loading' : ''}`}
        >
          {isLoading ? <InlineNotification kind="info" title="Report Generating..." lowContrast /> : null}
          {success ? <InlineNotification kind="success" title={success} lowContrast /> : null}
          {/* A failed send only: client-side checks show under their fields. */}
          {error ? (
            <InlineNotification kind="error" title="Unable to submit report" subtitle={error} lowContrast />
          ) : null}

          <RecordCard title="Letter Options" icon={Document} testId="letter-options">
            <div className="criteria-grid">
              <div>
                <RegDistSelect
                  value={regDist}
                  onChange={setRegDist}
                  hideLabel={false}
                  labelText="Org. Unit Signature Block"
                  placeholder="All"
                  disabled={isLoading}
                  districtsOnly={true}
                />
              </div>

              {/* React's onBlur bubbles: the wrapper reports leaving the select. */}
              <div onBlur={() => leave('signature')}>
                {/*
                  Required on every letter but the advisory one (signatureBlockRequired, the rule handleSend
                  enforces), so the asterisk follows it. On the advisory letter blank means "no signatory".
                */}
                <FormSelect
                  id="signature-blocks-select"
                  labelText={requiredLabelIf(signatureBlockRequired, 'Select Letter Signature')}
                  required={signatureBlockRequired}
                  value={selectedBlockId}
                  onChange={setSelectedBlockId}
                  options={signatureBlockOptions}
                  placeholder={signatureBlockRequired ? 'Select…' : 'None'}
                  invalid={Boolean(signatureError)}
                  invalidText={signatureError ?? undefined}
                  disabled={isLoading || signatureBlocks.length === 0}
                />
                {/* A disabled select (no blocks to pick) draws no invalid text, so say it beside the picker. */}
                <SectionError
                  message={signatureBlocks.length === 0 ? signatureError : null}
                  testId="letter-signature-error"
                />
              </div>

              {showSignatureBlockToggle && (
                <div>
                  <FormSelect
                    id="show-signature-block-select"
                    labelText={signatureLabel}
                    value={showSignatureBlockInd}
                    onChange={(value) => setShowSignatureBlockInd(value as 'Y' | 'N')}
                    options={YES_NO_OPTIONS}
                    placeholder={null}
                    disabled={isLoading}
                  />
                </div>
              )}

              {signatureBlocksError ? (
                <div className="criteria-grid__wide" style={{ gridColumn: '1 / -1' }}>
                  <InlineNotification
                    kind="error"
                    title="Unable to load signature blocks"
                    subtitle={signatureBlocksError}
                    lowContrast
                    hideCloseButton
                  />
                  <Button kind="ghost" size="sm" onClick={retrySignatureBlocks} disabled={isLoading} noIcon>
                    Try again
                  </Button>
                </div>
              ) : null}
              {!signatureBlocksError && regDist && signatureBlocks.length === 0 ? (
                <div className="criteria-grid__wide" style={{ gridColumn: '1 / -1' }}>
                  <InlineNotification
                    kind="warning"
                    title="No signature blocks"
                    subtitle="No signature blocks found for this Reg / Dist."
                    lowContrast
                  />
                </div>
              ) : null}

              {/* Free text for the letter's CC line: the card's full width, not one cell. */}
              <div className="criteria-grid__wide" style={{ gridColumn: '1 / -1' }}>
                <TextArea
                  id="cc-field"
                  labelText="CC Text"
                  rows={3}
                  value={ccField}
                  onChange={(e) => setCcField(e.target.value)}
                  disabled={isLoading}
                />
              </div>
            </div>
          </RecordCard>

          {/* The report pages' output options (ReportOutputOptions, as cells of a criteria grid). */}
          <RecordCard title="Output Options" icon={Email} testId="letter-output-options">
            {/* Leaving Email Recipient (not the Preview choice) shows its rule's message from then on. */}
            <div
              className="criteria-grid"
              onBlur={(event) => {
                if (event.target.id === 'email-recipient') {
                  leave('emailRecipient');
                }
              }}
            >
              <ReportOutputOptions
                emailRecipient={emailRecipient}
                onEmailRecipientChange={setEmailRecipient}
                previewReport={previewReport}
                onPreviewChange={setPreviewReport}
                validationError={emailError}
                disabled={isLoading}
                variant="cells"
              />
            </div>
          </RecordCard>
        </Form>
      </Column>
    </Grid>
  );
};

export default LetterOptionsPage;
