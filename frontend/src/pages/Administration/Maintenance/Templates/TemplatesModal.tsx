import {
    Button,
    Column,
    Form,
    Grid,
    SkeletonText,
    TextInput
} from '@carbon/react';
import React from 'react';
import AuditFields from '@/components/core/AuditFields';
import Dialog, { DialogActions } from '@/components/core/Dialog';
import FormSelect from '@/components/core/FormSelect';
import ReadOnlyField from '@/components/core/ReadOnlyField';
import TableResource from '@/components/Form/TableResource';
import type { PageableResponse, TableHeaderType } from '@/components/Form/TableResource/types';
import PermissionGate from '@/components/PermissionGate';
import { PERMISSIONS } from '@/context/auth/permissions';
import { useAuth } from '@/context/auth/useAuth';
import API from '@/services/APIs';
import type { StaticLov } from '@/services/lov.service';
import type { ScaleAuthTemplate } from '@/services/scaleAuthTemplates.service';
import type { ScaleAuthCondition } from '@/services/scalerAuthorizations.service';
import { requiredLabel } from '@/utils/requiredLabel';
import { scrollToError } from '@/utils/scrollToError';

import { lovOptions as toOptions } from '../lovOptions';
import { type TemplateFieldErrors, type TemplateFormValues, validateTemplateForm } from './validate';
import { useEffect, useMemo, useRef, useState } from 'react';

type FormValues = TemplateFormValues;

/** Row shape for the nested conditions table. `select` is a render-only column (no data). */
type ConditionRow = {
  id: string;
  select?: never;
  conditionNo: number | string;
  title: string;
  mandatory: string;
  description: string;
};

const toConditionRow = (c: ScaleAuthCondition): ConditionRow => ({
  id: String(c.scaleAuthConditionId ?? ''),
  conditionNo: c.scaleAuthConditionId ?? '',
  title: c.scaleAuthConditionTitle ?? '',
  mandatory: c.ministryStandardInd ?? '',
  description: c.scaleAuthConditionDesc ?? '',
});

type Props = {
  modalMode: 'create' | 'edit' | 'view' | null;
  setModalMode: (m: 'create' | 'edit' | 'view' | null) => void;
  selectedTemplate: ScaleAuthTemplate | null;
  detail?: ScaleAuthTemplate;
  detailQueryLoading: boolean;
  typeCodes: StaticLov[];
  /** The current districts (`/region-district-lov`): the Reg / Dist dropdown's list. */
  regionDistricts: StaticLov[];
  /** False while the lists load: a value not yet among them is not called retired, nor refused. */
  listsReady?: boolean;
  /** Field errors from the server's 400 (ReferenceDataValidator), shown under their inputs. */
  serverFieldErrors?: TemplateFieldErrors;
  formValues: FormValues;
  handleFieldChange: (field: keyof FormValues, value: string) => void;
  handleSave: (conditions?: Array<{ scaleConditionClassCode?: string | null; scaleAuthConditionId?: number | null }>) => void;
  savePending: boolean;
};

const TemplatesModal: React.FC<Props> = ({
  modalMode,
  setModalMode,
  detail,
  detailQueryLoading,
  typeCodes,
  regionDistricts,
  listsReady = true,
  serverFieldErrors,
  formValues,
  handleFieldChange,
  handleSave,
  savePending,
}) => {
  const typeOptions = useMemo(() => toOptions(typeCodes), [typeCodes]);
  const districtOptions = useMemo(() => toOptions(regionDistricts), [regionDistricts]);
  const typesReady = listsReady && typeOptions.length > 0;
  const districtsReady = listsReady && districtOptions.length > 0;
  const [fieldErrors, setFieldErrors] = useState<TemplateFieldErrors>({});
  // A server refusal lands under its field; a later edit of that field clears it (below).
  useEffect(() => {
    setFieldErrors(serverFieldErrors ?? {});
  }, [serverFieldErrors]);
  useEffect(() => {
    setFieldErrors({});
  }, [modalMode]);
  const changeField = (field: keyof FormValues, value: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) {
        return prev;
      }
      const next = { ...prev };
      delete next[field];
      return next;
    });
    handleFieldChange(field, value);
  };
  // helper to slice an array into the paged PageableResponse TableResource expects
  const paginate = <T,>(rows: Array<T & { id: string }>, page: number, size: number): PageableResponse<T> => ({
    content: rows.slice(page * size, page * size + size),
    page: {
      size,
      number: page,
      totalElements: rows.length,
      totalPages: Math.max(1, Math.ceil(rows.length / size)),
    },
  });

  const { userToken } = useAuth();

  // available conditions for selected type (used in create mode)
  const [availableConditions, setAvailableConditions] = useState<ScaleAuthCondition[]>([]);
  const [loadingConditions, setLoadingConditions] = useState(false);
  const [selectedConditionIds, setSelectedConditionIds] = useState<Set<number>>(new Set());
  const [localSubmitting, setLocalSubmitting] = useState(false);
  const [condSortKey, setCondSortKey] = useState<string | null>(null);
  const [condSortDir, setCondSortDir] = useState<'ASC' | 'DESC' | 'NONE'>('NONE');

  // Pagination for the nested conditions table (shared by the view and
  // create/edit tables, which never render at the same time).
  const [condPage, setCondPage] = useState(0);
  const [condPageSize, setCondPageSize] = useState(10);
  const onCondPageChange = ({ page, pageSize }: { page: number; pageSize: number }) => {
    setCondPage(page - 1);
    setCondPageSize(pageSize);
  };

  const toggleCondSort = (key: string) => {
    setCondPage(0);
    if (condSortKey !== key) {
      setCondSortKey(key);
      setCondSortDir('ASC');
      return;
    }
    if (condSortDir === 'ASC') {
      setCondSortDir('DESC');
    } else if (condSortDir === 'DESC') {
      setCondSortKey(null);
      setCondSortDir('NONE');
    } else {
      setCondSortDir('ASC');
    }
  };

  // Reset to the first page when the modal switches record/mode or the source list changes.
  useEffect(() => {
    setCondPage(0);
  }, [modalMode, detail?.scaleAuthTemplateId, availableConditions.length]);

  // When type changes in create or edit mode, fetch conditions for that type
  useEffect(() => {
    let mounted = true;
    const load = async () => {
      if (modalMode !== 'create' && modalMode !== 'edit') {
        return;
      }
      const typeCode = formValues.scaleConditionClassCode ?? '';
      if (!typeCode) {
        setAvailableConditions([]);
        // keep selectedConditionIds if editing? clear to be safe
        setSelectedConditionIds(new Set());
        return;
      }
      setLoadingConditions(true);
      try {
        const token = await userToken();
        // Use scaler-authorizations conditions endpoint
        const conds = await API.scalerAuthorizations.searchActiveScaleAuthConditions({ scaleConditionClassCode: typeCode }, token);
        if (!mounted) {
          return;
        }
        setAvailableConditions(conds ?? []);
        // if entering create mode, clear selections; if edit, keep any existing selected ids
        if (modalMode === 'create') {
          setSelectedConditionIds(new Set());
        }
      } catch {
        if (!mounted) {
          return;
        }
        setAvailableConditions([]);
        if (modalMode === 'create') {
          setSelectedConditionIds(new Set());
        }
      } finally {
        if (mounted) {
          setLoadingConditions(false);
        }
      }
    };
    void load();
    return () => { mounted = false; };
  }, [formValues.scaleConditionClassCode, modalMode, userToken]);

  const toggleSelect = (id?: number) => {
    if (id == null) {
      return;
    }
    setSelectedConditionIds((prev) => {
      const copy = new Set(prev);
      if (copy.has(id)) {
        copy.delete(id);
      } else {
        copy.add(id);
      }
      return copy;
    });
  };

  const selectedConditionsArray = useMemo(() => {
    return Array.from(selectedConditionIds).map((id) => ({ scaleConditionClassCode: formValues.scaleConditionClassCode ?? '', scaleAuthConditionId: id }));
  }, [selectedConditionIds, formValues.scaleConditionClassCode]);

  const resetForm = () => {
    if (modalMode === 'edit' && detail) {
      handleFieldChange('scaleAuthTemplateName', detail.scaleAuthTemplateName ?? '');
      handleFieldChange('scaleConditionClassCode', detail.scaleConditionClassCode ?? '');
      handleFieldChange('orgUnitNo', detail.orgUnitNo != null ? String(detail.orgUnitNo) : '');
      // restore selected conditions to detail
      const ids = new Set<number>();
      (detail.conditions ?? []).forEach((c) => {
        if (c?.scaleAuthConditionId != null) {
          ids.add(Number(c.scaleAuthConditionId));
        }
      });
      setSelectedConditionIds(ids);
    } else {
      handleFieldChange('scaleAuthTemplateName', '');
      handleFieldChange('scaleConditionClassCode', '');
      handleFieldChange('orgUnitNo', '');
      setAvailableConditions([]);
      setSelectedConditionIds(new Set());
    }
  };

  const isFormValid =
    String(formValues.scaleAuthTemplateName ?? '').trim().length > 0 &&
    String(formValues.scaleConditionClassCode ?? '').trim().length > 0 &&
    String(formValues.orgUnitNo ?? '').trim().length > 0;

  // combined saving indicator: either parent mutation is loading or local click just happened
  const isSaving = savePending || localSubmitting;

  // Manage localSubmitting relative to parent savePending so the spinner
  // shows immediately on click and only clears when parent mutation finishes.
  const prevSavePendingRef = useRef<boolean>(savePending);
  useEffect(() => {
    // parent transitioned from loading -> not loading: mutation finished
    if (prevSavePendingRef.current && !savePending) {
      setLocalSubmitting(false);
    } else if (savePending) {
      // parent reports loading: ensure local submitting is true
      setLocalSubmitting(true);
    }
    prevSavePendingRef.current = savePending;
  }, [savePending]);

  // If the modal mode changes (closed and re-opened), ensure localSubmitting
  // is cleared unless a parent save is still in progress. This prevents the
  // modal from staying disabled when reopened after a successful save.
  useEffect(() => {
    if (!savePending) {
      setLocalSubmitting(false);
    }
    // reset prev ref to current parent state when mode changes
    prevSavePendingRef.current = savePending;
  }, [modalMode]);

  // When entering edit mode, populate the parent form values and selected conditions
  useEffect(() => {
    if (modalMode === 'edit') {
      // populate form fields from detail (detail should be prefetched by parent)
      handleFieldChange('scaleAuthTemplateName', detail?.scaleAuthTemplateName ?? '');
      handleFieldChange('scaleConditionClassCode', detail?.scaleConditionClassCode ?? '');
      handleFieldChange('orgUnitNo', detail?.orgUnitNo != null ? String(detail?.orgUnitNo) : '');

      // populate selected conditions from detail.conditions
      const ids = new Set<number>();
      (detail?.conditions ?? []).forEach((c) => {
        if (c?.scaleAuthConditionId != null) {
          ids.add(Number(c.scaleAuthConditionId));
        }
      });
      setSelectedConditionIds(ids);
    } else if (modalMode === 'create') {
      // ensure form is cleared for create
      resetForm();
    }
  }, [modalMode, detail]);

  return (
    <Dialog
      open={modalMode !== null}
      heading={modalMode === 'create' ? 'Template - Create' : modalMode === 'edit' ? 'Template - Edit' : 'Template Details'}
      variant="wide"
      data-testid="templates-dialog"
      className="templates__modal"
      onRequestClose={() => {
        if (!isSaving) {
          setModalMode(null);
        }
      }}
    >
      {modalMode === 'view' && (
        <div>
          {detailQueryLoading && <SkeletonText paragraph lineCount={4} />}
          {!detailQueryLoading && (
            <>
              {/* The template's values, read-only: label over value, "—" when empty. */}
              {detail ? (
                <>
                  <div className="scs-dialog__fields">
                    <ReadOnlyField
                      label="Template #"
                      valueId="view-template-id"
                      value={String(detail.scaleAuthTemplateId ?? '')}
                    />
                    <ReadOnlyField
                      label="Template Name"
                      valueId="view-template-name"
                      value={detail.scaleAuthTemplateName ?? ''}
                    />
                    <ReadOnlyField
                      label="Type"
                      valueId="view-template-type"
                      value={typeCodes.find((l) => l.code === detail.scaleConditionClassCode)?.description ?? detail.scaleConditionClassCode ?? ''}
                    />
                    <ReadOnlyField
                      label="Reg / Dist"
                      valueId="view-template-org"
                      value={regionDistricts.find((l) => String(l.code) === String(detail.orgUnitNo))?.description ?? ''}
                    />
                  </div>
                  <div className="scs__form__divider" />
                </>
              ) : null}

              <h4 className="scs__form__section-title">Template Conditions</h4>
              <div className="templates__conditions-wrap">
                {/* Conditions table. In view/edit show detail.conditions, in create show availableConditions with a Select column */}
                <TableResource
                  headers={([
                    { key: 'select', header: '', selected: false, renderAs: (_v, row) => (
                      modalMode === 'create' ? (
                        <input
                          type="checkbox"
                          aria-label={`Select condition ${row?.conditionNo}`}
                          checked={selectedConditionIds.has(Number(row?.conditionNo))}
                          onChange={() => toggleSelect(Number(row?.conditionNo))}
                          onClick={(e) => e.stopPropagation()}
                          onPointerDown={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                          }}
                        />
                      ) : null
                    ) },
                    { key: 'conditionNo', header: 'Condition #', selected: true, sortable: true },
                    { key: 'title', header: 'Title', selected: true, sortable: true },
                    { key: 'mandatory', header: 'Mandatory?', selected: true, renderAs: (v) => {
                      const val = String(v ?? '').toUpperCase();
                      if (val === 'Y') {
                        return 'Yes';
                      }
                      if (val === 'N') {
                        return 'No';
                      }
                      return val;
                    }, sortable: true },
                    { key: 'description', header: 'Description', selected: true, sortable: true },
                  ] satisfies TableHeaderType<ConditionRow>[])}
                  content={paginate(((modalMode === 'create' ? availableConditions : (detail?.conditions ?? [])) ?? [])
                    .map(toConditionRow)
                    .sort((a, b) => {
                      if (!condSortKey || condSortDir === 'NONE') {
                        return 0;
                      }
                      const ka = String((a as Record<string, unknown>)[condSortKey] ?? '').toLowerCase();
                      const kb = String((b as Record<string, unknown>)[condSortKey] ?? '').toLowerCase();
                      if (ka < kb) {
                        return condSortDir === 'ASC' ? -1 : 1;
                      }
                      if (ka > kb) {
                        return condSortDir === 'ASC' ? 1 : -1;
                      }
                      return 0;
                    }), condPage, condPageSize)}
                  loading={modalMode === 'create' ? loadingConditions : false}
                  error={false}
                  emptyText={modalMode === 'view' ? 'This template has no conditions.' : undefined}
                  onSortChange={toggleCondSort}
                  sortKey={condSortKey}
                  sortDirection={condSortDir}
                  onPageChange={onCondPageChange}
                />
              </div>

              <AuditFields audit={detail} loading={detailQueryLoading} layout="standalone" />
              {/*
                Templates supplies its own modal rather than MaintenanceFormModal, so it gates Edit
                directly. Delete is a row action on the list, not offered here.
              */}
              <DialogActions>
                <PermissionGate permission={PERMISSIONS.MAINTAIN_TEMPLATES_UPDATE}>
                  <Button
                    kind="primary"
                    size="md"
                    type="button"
                    data-testid="maintenance-dialog-edit"
                    onClick={() => setModalMode('edit')}
                  >
                    Edit Template
                  </Button>
                </PermissionGate>
              </DialogActions>
            </>
          )}
        </div>
      )}

      {/* A row's Edit opens the form before the template's detail has loaded. */}
      {modalMode === 'edit' && detailQueryLoading && <SkeletonText paragraph lineCount={4} />}

      {(modalMode === 'create' || (modalMode === 'edit' && !detailQueryLoading)) && (
        <Form className="scs__form">
          <h4 className="scs__form__section-title">Details</h4>
          <Grid className="scs__form__grid">
            {/* The number is assigned on save: shown once the template exists, never entered. */}
            {modalMode === 'edit' ? (
              <Column lg={8} md={8} sm={4}>
                <ReadOnlyField
                  label="Template #"
                  valueId="tmpl-id"
                  value={detail?.scaleAuthTemplateId ? String(detail.scaleAuthTemplateId) : ''}
                />
              </Column>
            ) : null}

            <Column lg={8} md={8} sm={4}>
              <TextInput
                id="tmpl-name"
                labelText={requiredLabel('Template Name', 'scs__required')}
                value={formValues.scaleAuthTemplateName}
                onChange={(e) => changeField('scaleAuthTemplateName', e.target.value)}
                disabled={isSaving}
                invalid={Boolean(fieldErrors.scaleAuthTemplateName)}
                invalidText={fieldErrors.scaleAuthTemplateName}
              />
            </Column>
            <Column lg={8} md={8} sm={4} className="templates__align-col">
              {/* The Type is fixed once the template exists. */}
              {modalMode === 'edit' ? (
                <ReadOnlyField
                  label="Type"
                  valueId="tmpl-type"
                  value={typeCodes.find((l) => l.code === formValues.scaleConditionClassCode)?.description ?? formValues.scaleConditionClassCode ?? ''}
                />
              ) : (
                <FormSelect
                  id="tmpl-type"
                  labelText={requiredLabel('Type', 'scs__required')}
                  value={formValues.scaleConditionClassCode}
                  onChange={(value) => changeField('scaleConditionClassCode', value)}
                  options={typeOptions}
                  optionsReady={typesReady}
                  disabled={isSaving}
                  invalid={Boolean(fieldErrors.scaleConditionClassCode)}
                  invalidText={fieldErrors.scaleConditionClassCode}
                />
              )}
            </Column>
            <Column lg={8} md={8} sm={4} className="templates__align-col">
              {/*
                The current districts. A template held against an obsolete district (DEV has several, e.g.
                1830 Arrow Boundary) shows it as "(no longer available)" and must move to a current one.
                The template carries no org unit name, so the retired option shows its number.
              */}
              <FormSelect
                id="tmpl-reg-dist"
                labelText={requiredLabel('Reg / Dist', 'scs__required')}
                value={formValues.orgUnitNo}
                onChange={(value) => changeField('orgUnitNo', value)}
                options={districtOptions}
                optionsReady={districtsReady}
                disabled={isSaving}
                invalid={Boolean(fieldErrors.orgUnitNo)}
                invalidText={fieldErrors.orgUnitNo}
              />
            </Column>
          </Grid>

          <div className="scs__form__divider" />

          {(modalMode === 'create' || modalMode === 'edit') && (
            <>
              {formValues.scaleConditionClassCode ? (
                <>
                  <h4 className="scs__form__section-title">Conditions</h4>
                  <div className="templates__conditions-wrap">
                    <TableResource
                      headers={([
                        { key: 'select', header: 'Select', selected: true, renderAs: (_v, row) => (
                          <input
                            type="checkbox"
                            aria-label={`Select condition ${row?.conditionNo}`}
                            checked={selectedConditionIds.has(Number(row?.conditionNo))}
                            onChange={isSaving ? undefined : () => toggleSelect(Number(row?.conditionNo))}
                            onClick={isSaving ? undefined : (e) => e.stopPropagation()}
                            onPointerDown={isSaving ? undefined : (e) => {
                              e.preventDefault();
                              e.stopPropagation();
                            }}
                            disabled={isSaving}
                          />
                        ) },
                        { key: 'conditionNo', header: 'Condition #', selected: true },
                        { key: 'title', header: 'Title', selected: true },
                        { key: 'mandatory', header: 'Mandatory?', selected: true, renderAs: (v) => {
                          const val = String(v ?? '').toUpperCase();
                          if (val === 'Y') {
                            return 'Yes';
                          }
                          if (val === 'N') {
                            return 'No';
                          }
                          return val;
                        } },
                        { key: 'description', header: 'Description', selected: true },
                      ] satisfies TableHeaderType<ConditionRow>[]) }
                      content={paginate((availableConditions ?? []).map(toConditionRow), condPage, condPageSize)}
                      loading={loadingConditions}
                      error={false}
                      rowOnClick={isSaving ? undefined : (row) => toggleSelect(Number(row.conditionNo))}
                      onPageChange={onCondPageChange}
                    />
                  </div>
                </>
              ) : null}
            </>
          )}

          <DialogActions>
            <Button kind="ghost" size="md" type="button" onClick={resetForm} disabled={isSaving}>
              Reset
            </Button>
            <Button kind="tertiary" size="md" type="button" onClick={() => setModalMode(null)} disabled={isSaving}>
              Cancel
            </Button>
            <Button
              kind="primary"
              size="md"
              type="button"
              onClick={() => {
                const errors = validateTemplateForm(
                  formValues,
                  modalMode === 'edit' ? 'edit' : 'create',
                  typesReady ? typeOptions : undefined,
                  districtsReady ? districtOptions : undefined,
                );
                setFieldErrors(errors);
                if (Object.keys(errors).length > 0) {
                  // Client-side validation: errors show under their fields, no banner.
                  scrollToError();
                  return;
                }
                setLocalSubmitting(true);
                handleSave(selectedConditionsArray);
              }}
              disabled={isSaving || !isFormValid}
              onWheel={isSaving ? (e: React.WheelEvent<HTMLButtonElement>) => {
                e.preventDefault();
                e.stopPropagation();
              } : undefined}
            >
              {isSaving ? 'Saving…' : modalMode === 'edit' ? 'Save' : 'Add'}
            </Button>
          </DialogActions>
        </Form>
      )}
    </Dialog>
  );
};

export default TemplatesModal;
