import {
  FilterableMultiSelect,
  TextInputSkeleton,
  type FilterableMultiSelectProps,
} from '@carbon/react';

import './index.scss';

/**
 * Props for the ActiveMultiSelect component.
 *
 * @template ItemType The type of the items in the multi-select.
 * @property {boolean} [showSkeleton=false] - If true, displays a skeleton loader instead of the multi-select.
 */
interface ActiveMultiSelectProps<ItemType> extends FilterableMultiSelectProps<ItemType> {
  showSkeleton?: boolean;
}

const renderSkeleton = (): React.ReactElement => <TextInputSkeleton hideLabel />;

/** The list's own order (the code table's) rather than Carbon's alphabetical, selected-first. */
const keepOrder = <ItemType,>(items: ItemType[]): ItemType[] => items;

/** A primitive's text; anything else (an object, a function) has none. */
const primitiveText = (value: unknown): string | null => {
  switch (typeof value) {
    case 'string':
      return value;
    case 'number':
    case 'boolean':
    case 'bigint':
      return String(value);
    default:
      return null;
  }
};

/** An item's name without `itemToString`: its `text`, else its `label`, else the item itself if a primitive. */
const defaultItemText = (item: unknown): string => {
  if (item == null) {
    return '';
  }
  if (typeof item !== 'object') {
    return primitiveText(item) ?? '';
  }
  const { text, label } = item as { text?: unknown; label?: unknown };
  return primitiveText(text ?? label) ?? '';
};

/**
 * A form field that takes several values, as nr-cbr's MultiCodeSelect: Carbon's `FilterableMultiSelect`,
 * with the picks' names shown in the box rather than only a count ("1 ×"), cut off with an ellipsis
 * when they do not fit. The placeholder shows only while nothing is picked. Ticking does not move an
 * item (`selectionFeedback="fixed"`), so the list keeps the code table's order while the user works
 * through it. Renders a skeleton while `showSkeleton`.
 */
const ActiveMultiSelect = <ItemType,>({
  showSkeleton = false,
  selectionFeedback = 'fixed',
  sortItems = keepOrder,
  className,
  ...props
}: ActiveMultiSelectProps<ItemType>): React.ReactElement => {
  if (showSkeleton) {
    return renderSkeleton();
  }
  const picked = (props.selectedItems ?? props.initialSelectedItems ?? []) as ItemType[];
  const toText = (item: ItemType): string => {
    if (props.itemToString) {
      return props.itemToString(item);
    }
    return defaultItemText(item);
  };
  const names = picked.map(toText).filter(Boolean).join(', ');
  return (
    <FilterableMultiSelect
      {...props}
      className={['active-multi-select', names ? 'active-multi-select--picked' : '', className]
        .filter(Boolean)
        .join(' ')}
      placeholder={names || props.placeholder}
      selectionFeedback={selectionFeedback}
      sortItems={sortItems as FilterableMultiSelectProps<ItemType>['sortItems']}
    />
  );
};

export default ActiveMultiSelect;
