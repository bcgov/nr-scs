import type { CarbonIconType } from '@carbon/icons-react';
import type { FC, ReactNode } from 'react';

import './index.scss';

type Props = {
  title: string;
  icon: CarbonIconType;
  testId?: string;
  /** The card's own actions, e.g. "Edit Record" or "Add …", at the right of its title. */
  action?: ReactNode;
  children: ReactNode;
};

/**
 * One section of a record's tab: a white card on the tab's grey pane, titled with an icon, its
 * actions in the card's header. nr-cbr's Structure page `Card`.
 *
 * <p>The classes in `index.scss` lay out what goes in it: `record-card__fields` (label-over-value
 * fields in four columns), `record-card__empty` (a list with no rows), `record-card__table-scroll`
 * (a wide table scrolls inside the card) and `record-card__row-actions` (a row's Edit / Delete).
 * `record-card-stack` stacks a tab's cards.
 */
const RecordCard: FC<Props> = ({ title, icon: Icon, testId, action, children }) => (
  <section className="record-card" data-testid={testId}>
    <header className="record-card__header">
      <h2 className="record-card__title">
        <Icon size={20} aria-hidden="true" />
        <span>{title}</span>
      </h2>
      {action ? <div className="record-card__actions">{action}</div> : null}
    </header>
    {children}
  </section>
);

export default RecordCard;
