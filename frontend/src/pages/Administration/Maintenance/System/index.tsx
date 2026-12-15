import { Settings } from '@carbon/icons-react';
import {
  Column,
  Form,
  Grid,
  InlineNotification,
  TextArea,
} from '@carbon/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ChangeEvent, type FC, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import Button from '@/components/core/Button';
import { WELCOME_SUMMARY_QUERY_KEY } from '@/config/react-query/queryKeys';
import PageTitle from '@/components/core/PageTitle';
import RecordCard from '@/components/core/RecordCard';
import { useAuth } from '@/context/auth/useAuth';
import { holdFocus, useFieldErrors } from '@/hooks/useFieldErrors';
import API from '@/services/APIs';
import type { SystemSetting, SystemSettingUpdateRequest } from '@/services/systemSettings.service';

import { extractApiError } from '@/utils/extractApiError';
import { requiredLabel } from '@/utils/requiredLabel';
import { scrollToError } from '@/utils/scrollToError';

import './index.scss';

const SYSTEM_SETTING_KEY = 'WMSG';
const NEWS_LABEL = 'Current News';
const NEWS_MAX_LENGTH = 4000;

/**
 * Client-side validation for the welcome message, mirroring the backend
 * `SystemSettingService.validateValue` rules so the administrator gets an immediate, meaningful
 * message without a round-trip. The backend still enforces both (bean-validation `@Size` +
 * service check) as a backstop. Returns null when the value is valid.
 */
function validateNews(value: string): string | null {
  if (!value.trim()) {
    return `${NEWS_LABEL} is required.`;
  }
  if (value.length > NEWS_MAX_LENGTH) {
    return `${NEWS_LABEL} can not be greater than ${NEWS_MAX_LENGTH} characters.`;
  }
  return null;
}

const SystemAdminPage: FC = () => {
  const { userToken } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [currentNews, setCurrentNews] = useState('');
  const [initialNews, setInitialNews] = useState('');
  const [success, setSuccess] = useState<string | null>(null);

  const settingQuery = useQuery<SystemSetting, Error>({
    queryKey: ['system-setting', SYSTEM_SETTING_KEY],
    queryFn: async () => {
      const token = await userToken();
      return API.systemSettings.getSystemSetting(SYSTEM_SETTING_KEY, token);
    },
  });

  useEffect(() => {
    if (!settingQuery.data) {
      return;
    }
    const value = settingQuery.data.systemSettingValue ?? '';
    setCurrentNews(value);
    setInitialNews(value);
  }, [settingQuery.data]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const token = await userToken();
      const payload: SystemSettingUpdateRequest = { systemSettingValue: currentNews };
      return API.systemSettings.updateSystemSetting(SYSTEM_SETTING_KEY, payload, token);
    },
    onSuccess: async (data) => {
      const value = data.systemSettingValue ?? '';
      setInitialNews(value);
      setCurrentNews(value);
      setSuccess('System setting saved.');
      await queryClient.invalidateQueries({ queryKey: ['system-setting', SYSTEM_SETTING_KEY] });
      // The Home/welcome screen renders this same setting as "Current News" through its own
      // ['welcome-summary'] query. Drop it, or navigating Home after a save shows the pre-save
      // value until the user reloads the browser. `removeQueries`, not `invalidateQueries`: the
      // Landing page is unmounted while we are on this screen, so its query is inactive and the
      // global `refetchOnMount: false` means an invalidated-but-cached entry would still be served
      // when it remounts. Removing the entry leaves nothing to serve, which forces the refetch.
      queryClient.removeQueries({ queryKey: WELCOME_SUMMARY_QUERY_KEY });
    },
    onError: () => {
      setSuccess(null);
    },
  });

  // The field's error, from its value on every render, shown as nr-cbr shows it (useFieldErrors): once
  // the field has been left, or on Save.
  const validation = useMemo(() => ({ news: validateNews(currentNews) ?? undefined }), [currentNews]);
  const { shown, leave, submit, reset: resetFieldErrors } = useFieldErrors<'news'>(validation);
  const validationError = shown.news;

  const handleSave = () => {
    if (!submit()) {
      setSuccess(null);
      scrollToError();
      return;
    }
    saveMutation.mutate();
  };

  const errorMessage = useMemo(() => {
    if (settingQuery.isError) {
      return extractApiError(settingQuery.error, 'Unable to load system setting.');
    }
    if (saveMutation.isError) {
      return extractApiError(saveMutation.error, 'Unable to save system setting.');
    }
    return null;
  }, [saveMutation.error, saveMutation.isError, settingQuery.error, settingQuery.isError]);

  const isLoading = settingQuery.isLoading || saveMutation.isPending;
  const isSaveDisabled = isLoading || currentNews === initialNews;

  const handleReset = () => {
    setCurrentNews(initialNews);
    setSuccess(null);
    resetFieldErrors();
    saveMutation.reset();
  };

  return (
    <Grid fullWidth className="default-grid system-settings-page">
      <PageTitle
        title="Maintain - System"
        breadCrumbs={[{ name: 'Administration' }, { name: 'Maintenance' }]}
      />

      <Column lg={16} md={8} sm={4}>
        <div className="record-page__pane">
          <RecordCard title="System Settings" icon={Settings}>
            {settingQuery.isLoading ? (
              <InlineNotification kind="info" title="Loading system settings..." lowContrast />
            ) : null}

            {success ? (
              <InlineNotification kind="success" title={success} lowContrast />
            ) : null}

            {/* API failures only: a validation error shows under the Current News field. */}
            {errorMessage ? (
              <InlineNotification
                kind="error"
                title={settingQuery.isError ? 'Unable to load system settings' : 'Unable to save system settings'}
                subtitle={errorMessage}
                lowContrast
              />
            ) : null}

            <Form onSubmit={(e) => e.preventDefault()} className={`report-form system-settings-form${isLoading ? ' is-loading' : ''}`}>
              <TextArea
                id="current-news"
                // Required on save (validateNews and SystemSettingService), so it carries the asterisk.
                labelText={requiredLabel(NEWS_LABEL)}
                value={currentNews}
                onChange={(e: ChangeEvent<HTMLTextAreaElement>) => {
                  setCurrentNews(e.target.value);
                  setSuccess(null);
                }}
                onBlur={() => leave('news')}
                rows={10}
                disabled={isLoading}
                invalid={Boolean(validationError)}
                invalidText={validationError}
              />

              <div className="form-actions">
                <Button kind="secondary" type="button" onClick={() => navigate('/dashboard')}>
                  Back
                </Button>
                <Button kind="secondary" onClick={handleReset} disabled={isLoading || currentNews === initialNews}>
                  Reset
                </Button>
                <Button kind="primary" onMouseDown={holdFocus} onClick={handleSave} disabled={isSaveDisabled}>
                  Save Record
                </Button>
              </div>
            </Form>
          </RecordCard>
        </div>
      </Column>
    </Grid>
  );
};

export default SystemAdminPage;
