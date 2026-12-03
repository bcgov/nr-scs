import { User } from '@carbon/icons-react';
import { InlineNotification, SkeletonText } from '@carbon/react';
import type { FC } from 'react';

import Button from '@/components/core/Button';
import RecordCard from '@/components/core/RecordCard';

// Shared loading / error panels for the single-contact view and edit screens, so the
// "Scale Site Contact" panel chrome and the could-not-load error UI live in one place.

interface LoadingProps {
  title?: string;
  lineCount?: number;
}

export const ContactLoadingPanel: FC<LoadingProps> = ({ title = 'Scale Site Contact', lineCount = 4 }) => (
  <div className="scs__tab-view__panel">
    <RecordCard title={title} icon={User}>
      <SkeletonText paragraph lineCount={lineCount} />
    </RecordCard>
  </div>
);

interface ErrorProps {
  subtitle: string;
  onClose: () => void;
  title?: string;
}

export const ContactLoadError: FC<ErrorProps> = ({ subtitle, onClose, title = 'Scale Site Contact' }) => (
  <div className="scs__tab-view__panel">
    <RecordCard title={title} icon={User}>
      <InlineNotification
        kind="error"
        lowContrast
        title="Could not load contact."
        subtitle={subtitle}
        className="scs__notification"
      />
      <div className="form-actions view-scale-site__card-actions">
        <Button kind="secondary" type="button" onClick={onClose}>Back</Button>
      </div>
    </RecordCard>
  </div>
);
