import { Tag } from '@carbon/react';
import type { FC } from 'react';

import { statusTagLabel, statusTagType } from '@/utils/statusTag';

type Props = {
  status: string | null | undefined;
  'data-testid'?: string;
};

/**
 * A record's status as a coloured chip, as nr-cbr shows site and inspection statuses — the colour
 * from `utils/statusTag`, so a status is the same colour on every screen. Nothing at all for a
 * record with no status, rather than an empty chip; a caller showing a field puts its "—" there.
 */
const StatusTag: FC<Props> = ({ status, 'data-testid': testId }) =>
  status?.trim() ? (
    <Tag type={statusTagType(status)} size="sm" data-testid={testId}>
      {statusTagLabel(status)}
    </Tag>
  ) : null;

export default StatusTag;
