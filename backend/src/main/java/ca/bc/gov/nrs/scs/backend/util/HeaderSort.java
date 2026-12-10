package ca.bc.gov.nrs.scs.backend.util;

import ca.bc.gov.nrs.scs.backend.model.SortDirection;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.function.Function;
import org.springframework.data.domain.Sort;

/**
 * A search's header multi-sort (the {@code sortBy} / {@code sortDirection} lists every Queries search
 * takes), turned into a Spring Data {@link Sort}. Shared by the JPA search services, which add their
 * own default and tie-break orders after the requested ones.
 *
 * <p>Each column counts once, at its first mention; a null column is skipped. A column's direction is
 * the {@code sortDirection} at the same index, ascending when missing. A column may sort on several
 * properties ("9 / 63": rating, then max rating), all in that direction.
 *
 * @param <C> the search's sort-column enum
 */
public final class HeaderSort<C extends Enum<C>> {

  private final List<Sort.Order> orders = new ArrayList<>();
  private final Set<C> columns;

  private HeaderSort(Class<C> columnType) {
    this.columns = EnumSet.noneOf(columnType);
  }

  /** The requested orders, most significant first. */
  public static <C extends Enum<C>> HeaderSort<C> of(
      Class<C> columnType,
      List<C> sortBy,
      List<SortDirection> sortDirection,
      Function<C, List<String>> properties) {
    HeaderSort<C> sort = new HeaderSort<>(columnType);
    if (sortBy == null) {
      return sort;
    }
    for (int i = 0; i < sortBy.size(); i++) {
      C column = sortBy.get(i);
      if (column != null && sort.columns.add(column)) {
        Sort.Direction direction = isDescending(sortDirection, i) ? Sort.Direction.DESC : Sort.Direction.ASC;
        properties.apply(column).forEach(property -> sort.orders.add(new Sort.Order(direction, property)));
      }
    }
    return sort;
  }

  private static boolean isDescending(List<SortDirection> sortDirection, int index) {
    return sortDirection != null
        && index < sortDirection.size()
        && sortDirection.get(index) == SortDirection.DESC;
  }

  /** Whether the user sorted on this column. */
  public boolean has(C column) {
    return columns.contains(column);
  }

  /** Whether the user sorted on no column at all. */
  public boolean isEmpty() {
    return columns.isEmpty();
  }

  /** Appends an ascending order (a default or tie-break) after those requested. */
  public HeaderSort<C> thenAsc(String property) {
    orders.add(Sort.Order.asc(property));
    return this;
  }

  public Sort toSort() {
    return Sort.by(orders);
  }
}
