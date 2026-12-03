import {
  Column,
  Form,
  Grid,
  InlineNotification,
  Select,
  SelectItem,
  TextArea,
  TextInput,
} from '@carbon/react';
import { Category, Location, Reset as ResetIcon, Save as SaveIcon } from '@carbon/icons-react';
import type { FC } from 'react';
import Button from '@/components/core/Button';
import ClientLocCombo from '@/components/core/ClientLocCombo';
import DmsInput from '@/components/core/DmsInput';
import DistrictSelect from '@/components/core/DistrictSelect';
import RecordCard from '@/components/core/RecordCard';
import { requiredLabel } from '@/utils/requiredLabel';
import { coordinateFieldMessages, coordinateInvalidParts } from './logic';
import type {
  ScaleSiteFormMode,
  ScaleSiteFormValues,
  ScaleSiteFormErrors,
  ScaleSiteSiteTypeOption,
} from './logic';

import './index.scss';

export type {
  ScaleSiteFormMode,
  ScaleSiteFormValues,
  ScaleSiteFormErrors,
  ScaleSiteSiteTypeOption,
} from './logic';

export interface ScaleSiteFormProps {
  mode: ScaleSiteFormMode;
  values: ScaleSiteFormValues;
  onChange: <K extends keyof ScaleSiteFormValues>(field: K, value: ScaleSiteFormValues[K]) => void;
  errors: ScaleSiteFormErrors;
  submitAttempted: boolean;
  isSubmitting: boolean;
  formError: string | null;
  loadError: string | null;
  onSave: () => void;
  /** The stacked layout's Reset; the create page (`card`) has none. */
  onReset?: () => void;
  siteTypeOptions: ScaleSiteSiteTypeOption[];
  isLoadingSiteTypes: boolean;
  /**
   * Laid out as a record page's form (nr-cbr's Add Site): each section a white card, its inputs in
   * the four-column grid, and no button row of its own — the page puts Cancel / Save beside its
   * title. Without it, the stacked layout the edit modal uses, with its own buttons.
   */
  card?: boolean;
  /**
   * nr-cbr's edit in place: the record's Summary card turned into this form — its four-column grid,
   * grey inputs, the site types under a sub-heading, and Cancel / Save changes small at the right.
   */
  inline?: boolean;
  /** Inline edit: leave the form, discarding what was typed. */
  onCancel?: () => void;
}

const ScaleSiteForm: FC<ScaleSiteFormProps> = ({
  values,
  onChange,
  errors,
  submitAttempted,
  isSubmitting,
  formError,
  loadError,
  onSave,
  onReset,
  siteTypeOptions,
  isLoadingSiteTypes,
  card = false,
  inline = false,
  onCancel,
}) => {
  const showError = (key: string) => submitAttempted && Boolean(errors[key]);
  const saveLabel = isSubmitting ? 'Saving…' : 'Save Record';

  // Each field once; the two layouts below only arrange them.
  const scaleSiteName = (
    <TextInput
      id="scale-site-name"
      value={values.scaleSiteName}
      onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange('scaleSiteName', e.target.value)}
      labelText={requiredLabel('Scale Site Name', 'scale-site-create__required')}
      maxLength={40}
      invalid={showError('scaleSiteName')}
      invalidText={errors.scaleSiteName}
    />
  );

  // One type-ahead for the owner's client number and location (nr-cbr's client picker). A number typed
  // without a location takes 00, as the old Loc box defaulted to; cleared, both are blank and required.
  const owner = (
    <ClientLocCombo
      id="client"
      titleText={requiredLabel('Owner (Client / Loc)', 'scale-site-create__required')}
      clientNumber={values.ownerClient}
      clientLocnCode={values.ownerLoc}
      defaultLocnCode="00"
      onChange={(clientNumber, clientLocnCode) => {
        onChange('ownerClient', clientNumber);
        onChange('ownerLoc', clientLocnCode);
      }}
      invalid={showError('ownerClient') || showError('ownerLoc')}
      invalidText={[showError('ownerClient') && errors.ownerClient, showError('ownerLoc') && errors.ownerLoc]
        .filter(Boolean)
        .join(' ')}
    />
  );

  const regDist = (
    <DistrictSelect
      id="reg-dist"
      value={values.regDist}
      onChange={(v) => onChange('regDist', v)}
      hideLabel={false}
      labelText={requiredLabel('Reg / Dist', 'scale-site-create__required')}
      invalid={showError('regDist')}
      invalidText={errors.regDist}
    />
  );

  const timberBrand = (
    <TextInput
      id="timber-brand"
      value={values.timberBrand}
      onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange('timberBrand', e.target.value)}
      maxLength={7}
      labelText="Timber Brand"
      invalid={showError('timberBrand')}
      invalidText={errors.timberBrand}
    />
  );

  const latitude = (
    <DmsInput
      id="latitude"
      value={values.latitude}
      onChange={(v) => onChange('latitude', v)}
      labelText="Latitude"
      degreesDigits={2}
      allowSign
      invalid={showError('latitude')}
      invalidParts={showError('latitude') ? coordinateInvalidParts(values.latitude, 'latitude') : undefined}
      invalidMessages={showError('latitude') ? coordinateFieldMessages(values.latitude, 'latitude') : undefined}
      invalidText={errors.latitude}
    />
  );

  const longitude = (
    <DmsInput
      id="longitude"
      value={values.longitude}
      onChange={(v) => onChange('longitude', v)}
      labelText="Longitude"
      degreesDigits={3}
      allowSign
      invalid={showError('longitude')}
      invalidParts={showError('longitude') ? coordinateInvalidParts(values.longitude, 'longitude') : undefined}
      invalidMessages={showError('longitude') ? coordinateFieldMessages(values.longitude, 'longitude') : undefined}
      invalidText={errors.longitude}
    />
  );

  const siteLocation = (
    <TextArea
      id="site-location-description"
      value={values.siteLocationDescription}
      onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => onChange('siteLocationDescription', e.target.value)}
      labelText={requiredLabel('Description of Site Location', 'scale-site-create__required')}
      maxLength={200}
      invalid={showError('siteLocation')}
      invalidText={errors.siteLocation}
      rows={5}
    />
  );

  const siteTypesNotification = errors.siteTypes ? (
    <InlineNotification
      kind="error"
      lowContrast
      hideCloseButton
      title="Site type"
      subtitle={errors.siteTypes}
      style={{ marginBottom: '16px' }}
    />
  ) : null;

  const primarySiteType = (
    <Select
      id="site-type-primary"
      value={values.primarySiteType}
      onChange={(e: React.ChangeEvent<HTMLSelectElement>) => onChange('primarySiteType', e.target.value)}
      labelText={requiredLabel('Primary', 'scale-site-create__required')}
      invalid={showError('primarySiteType')}
      invalidText={errors.primarySiteType}
      disabled={isLoadingSiteTypes}
    >
      <SelectItem value="" text="Select" disabled />
      {siteTypeOptions.map((opt) => (
        <SelectItem key={opt.code} value={opt.code} text={opt.description} />
      ))}
    </Select>
  );

  const secondarySiteType = (
    <Select
      id="site-type-secondary"
      value={values.secondarySiteType}
      onChange={(e: React.ChangeEvent<HTMLSelectElement>) => onChange('secondarySiteType', e.target.value)}
      labelText="Secondary"
      disabled={isLoadingSiteTypes}
    >
      <SelectItem value="" text="Select" />
      {siteTypeOptions.map((opt) => (
        <SelectItem key={opt.code} value={opt.code} text={opt.description} />
      ))}
    </Select>
  );

  const tertiarySiteType = (
    <Select
      id="site-type-tertiary"
      value={values.tertiarySiteType}
      onChange={(e: React.ChangeEvent<HTMLSelectElement>) => onChange('tertiarySiteType', e.target.value)}
      labelText="Tertiary"
      disabled={isLoadingSiteTypes}
    >
      <SelectItem value="" text="Select" />
      {siteTypeOptions.map((opt) => (
        <SelectItem key={opt.code} value={opt.code} text={opt.description} />
      ))}
    </Select>
  );

  const notifications = (
    <>
      {formError ? (
        <InlineNotification
          kind="error"
          lowContrast
          title="Save failed."
          subtitle={formError}
          style={card ? undefined : { marginBottom: '24px' }}
        />
      ) : null}
      {loadError ? (
        <InlineNotification
          kind="error"
          lowContrast
          title="Site type options unavailable."
          subtitle={loadError}
          style={card ? undefined : { marginBottom: '24px' }}
        />
      ) : null}
    </>
  );

  if (inline) {
    return (
      <Form
        onSubmit={(e) => e.preventDefault()}
        className="scale-site-create-form record-edit"
        data-testid="scale-site-edit-form"
      >
        {notifications}
        <div className="criteria-grid">
          <div>{scaleSiteName}</div>
          <div className="criteria-grid__wide">{owner}</div>
          <div>{regDist}</div>
          <div>{timberBrand}</div>
          <div>{latitude}</div>
          <div>{longitude}</div>
          <div className="scale-site-form__full">{siteLocation}</div>
        </div>

        <h3 className="record-card__subtitle">Site Type</h3>
        {siteTypesNotification}
        <div className="criteria-grid">
          <div>{primarySiteType}</div>
          <div>{secondarySiteType}</div>
          <div>{tertiarySiteType}</div>
        </div>

        <div className="record-edit__actions">
          <Button kind="tertiary" size="sm" noIcon onClick={onCancel} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button kind="primary" size="sm" noIcon onClick={onSave} disabled={isSubmitting}>
            {isSubmitting ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      </Form>
    );
  }

  if (card) {
    return (
      <Form
        onSubmit={(e) => e.preventDefault()}
        className="scale-site-create-form scale-site-form--card record-card-stack"
      >
        {notifications}

        <RecordCard title="Scale Site Information" icon={Location} testId="scale-site-form-information">
          <div className="criteria-grid">
            <div>{scaleSiteName}</div>
            <div className="criteria-grid__wide">{owner}</div>
            <div>{regDist}</div>
            <div>{timberBrand}</div>
            <div>{latitude}</div>
            <div>{longitude}</div>
            <div className="scale-site-form__full">{siteLocation}</div>
          </div>
        </RecordCard>

        <RecordCard title="Site Type" icon={Category} testId="scale-site-form-site-type">
          {siteTypesNotification}
          <div className="criteria-grid">
            <div>{primarySiteType}</div>
            <div>{secondarySiteType}</div>
            <div>{tertiarySiteType}</div>
          </div>
        </RecordCard>
      </Form>
    );
  }

  return (
    <Form onSubmit={(e) => e.preventDefault()} className="scale-site-create-form scs__form">
      {notifications}

      <h4 className="scs__form__section-title">Scale Site Information</h4>
      <Grid className="scs__form__grid">
        <Column lg={8} md={8} sm={4}>
          {scaleSiteName}
        </Column>

        <Column lg={8} md={8} sm={4}>
          {owner}
        </Column>

        <Column lg={8} md={8} sm={4}>
          {regDist}
        </Column>

        <Column lg={8} md={8} sm={4}>
          {timberBrand}
        </Column>

        <Column lg={8} md={8} sm={4}>
          {latitude}
        </Column>

        <Column lg={8} md={8} sm={4}>
          {longitude}
        </Column>

        <Column lg={16} md={8} sm={4}>
          {siteLocation}
        </Column>
      </Grid>

      <div className="scs__form__divider" />

      <h4 className="scs__form__section-title">Site Type</h4>
      {siteTypesNotification}
      <Grid className="scs__form__grid">
        <Column lg={8} md={8} sm={4}>
          {primarySiteType}
        </Column>

        <Column lg={8} md={8} sm={4}>
          {secondarySiteType}
        </Column>

        <Column lg={8} md={8} sm={4}>
          {tertiarySiteType}
        </Column>
      </Grid>

      <div className="scs__form__divider scs__form__divider--actions" />

      <div className="form-actions">
        <Button
          kind="secondary"
          onClick={onReset}
          className="action-btn"
          renderIcon={ResetIcon}
          disabled={isSubmitting}
        >
          Reset
        </Button>
        <Button
          kind="primary"
          onClick={onSave}
          className="action-btn"
          renderIcon={SaveIcon}
          disabled={isSubmitting}
        >
          {saveLabel}
        </Button>
      </div>
    </Form>
  );
};

export default ScaleSiteForm;
