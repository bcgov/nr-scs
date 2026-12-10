/* eslint-disable @typescript-eslint/no-explicit-any */
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

import TableResource from './index';

// Mocks for Carbon and EmptySection
vi.mock('@carbon/react', () => ({
  DataTableSkeleton: (props: any) => (
    <div data-testid="skeleton">Skeleton {props['aria-label']}</div>
  ),
  Pagination: (props: any) => (
    <button data-testid="pagination" onClick={() => props.onChange?.({ page: 2, pageSize: 20 })}>
      Pagination
    </button>
  ),
  Table: (props: any) => <table data-testid="table"> {props.children} </table>,
  TableBody: (props: any) => <tbody>{props.children}</tbody>,
  TableCell: (props: any) => <td>{props.children}</td>,
  TableHead: (props: any) => <thead>{props.children}</thead>,
  TableHeader: (props: any) => <th>{props.children}</th>,
  TableRow: (props: any) => (
    <tr onClick={props.onClick} onKeyDown={props.onKeyDown} tabIndex={props.tabIndex}>{props.children}</tr>
  ),
}));
vi.mock('@/components/core/EmptySection', () => ({
  __esModule: true,
  default: (props: any) => <div data-testid="empty-section">{props.title}</div>,
}));

describe('TableResource', () => {
  const headers = [
    { key: 'id', header: 'ID', selected: true },
    { key: 'name', header: 'Name', selected: true },
    { key: 'custom', header: 'Custom', selected: true, renderAs: (val: any) => `Custom: ${val}` },
    { key: 'hidden', header: 'Hidden', selected: false },
  ];
  const content = {
    content: [
      { id: 1, name: 'Alice', custom: 'A', hidden: 'x' },
      { id: 2, name: 'Bob', custom: 'B', hidden: 'y' },
    ],
    page: { number: 0, size: 10, totalElements: 2 },
  };

  it('renders skeleton when loading', () => {
    render(<TableResource headers={headers} content={content} loading={true} error={false} />);
    expect(screen.getByTestId('skeleton')).toBeInTheDocument();
  });

  it('renders initial empty section if no content', () => {
    render(<TableResource headers={headers} content={{} as any} loading={false} error={false} />);
    expect(screen.getByTestId('empty-section')).toHaveTextContent('Nothing to show yet!');
  });

  it('renders nothing on error, leaving the page its own error banner', () => {
    const { container } = render(
      <TableResource headers={headers} content={{} as any} loading={false} error={true} />,
    );
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByText('Something went wrong!')).not.toBeInTheDocument();
  });

  it('renders no results empty section if totalElements is 0', () => {
    render(
      <TableResource
        headers={headers}
        content={{ content: [], page: { number: 0, size: 10, totalElements: 0 } }}
        loading={false}
        error={false}
      />,
    );
    expect(screen.getByTestId('empty-section')).toHaveTextContent('No results');
  });

  it('renders table with data and custom renderers', () => {
    render(<TableResource headers={headers} content={content} loading={false} error={false} />);
    expect(screen.getByTestId('table')).toBeInTheDocument();
    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
    expect(screen.getByText('Custom: A')).toBeInTheDocument();
    expect(screen.getByText('Custom: B')).toBeInTheDocument();
    // Hidden column should not be rendered
    expect(screen.queryByText('x')).toBeNull();
    expect(screen.queryByText('y')).toBeNull();
  });

  it('calls onPageChange when pagination is used', () => {
    const onPageChange = vi.fn();
    render(
      <TableResource
        headers={headers}
        content={content}
        loading={false}
        error={false}
        onPageChange={onPageChange}
      />,
    );
    fireEvent.click(screen.getByTestId('pagination'));
    expect(onPageChange).toHaveBeenCalledWith({ page: 2, pageSize: 20 });
  });

  it('formats phone numbers as XXX-XXX-XXXX', () => {
    const phoneHeaders = [{ key: 'businessPhone', header: 'Business Phone', selected: true }];
    const phoneContent = {
      content: [{ id: 1, businessPhone: '1234567890' }],
      page: { number: 0, size: 10, totalElements: 1 },
    };

    render(<TableResource headers={phoneHeaders} content={phoneContent} loading={false} error={false} />);
    expect(screen.getByText('123-456-7890')).toBeInTheDocument();
  });

  it('renders an empty table (not the No-results section) when showEmptyTableWhenNoResults is set', () => {
    render(
      <TableResource
        headers={headers}
        content={{ content: [], page: { number: 0, size: 10, totalElements: 0 } }}
        loading={false}
        error={false}
        showEmptyTableWhenNoResults
      />,
    );
    expect(screen.getByTestId('table')).toBeInTheDocument();
    expect(screen.queryByTestId('empty-section')).not.toBeInTheDocument();
  });

  it('frames a titled table as nr-cbr\'s results, with no legacy "Result List" line', () => {
    render(
      <TableResource headers={headers} content={content} loading={false} error={false} title="People — 2 matches" />,
    );
    const title = screen.getByRole('heading', { name: 'People — 2 matches' });
    expect(title).toHaveClass('table-resource__total');
    expect(title.closest('.bordered-table')).not.toBeNull();
    expect(screen.queryByText(/Result List/)).not.toBeInTheDocument();
  });

  it('shows no count line on an untitled table (a list on a record)', () => {
    render(<TableResource headers={headers} content={content} loading={false} error={false} />);
    expect(screen.queryByText(/Result List/)).not.toBeInTheDocument();
  });

  it('shows a titled search that matched nothing as its table with one "No results" row', () => {
    render(
      <TableResource
        headers={headers}
        content={{ content: [], page: { number: 0, size: 10, totalElements: 0 } }}
        loading={false}
        error={false}
        title="People — 0 matches"
      />,
    );
    expect(screen.getByTestId('table')).toBeInTheDocument();
    expect(screen.getByText('No results')).toBeInTheDocument();
    expect(screen.queryByTestId('empty-section')).not.toBeInTheDocument();
  });

  it('draws a sortable header as Carbon\'s, named by its label alone, with aria-sort', () => {
    render(
      <TableResource
        headers={[{ key: 'name', header: 'Name', selected: true, sortable: true } as any]}
        content={content}
        loading={false}
        error={false}
        sortKey="name"
        sortDirection="DESC"
        onSortChange={vi.fn()}
      />,
    );
    const header = screen.getByRole('columnheader', { name: 'Name' });
    expect(header).toHaveAttribute('aria-sort', 'descending');
    expect(header.querySelector('.cds--table-sort--descending')).not.toBeNull();
  });

  it('invokes onSortChange when a sortable header is clicked', () => {
    const onSortChange = vi.fn();
    render(
      <TableResource
        headers={[{ key: 'name', header: 'Name', selected: true, sortable: true } as any]}
        content={content}
        loading={false}
        error={false}
        sortKey="name"
        sortDirection="ASC"
        onSortChange={onSortChange}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Name/ }));
    expect(onSortChange).toHaveBeenCalledWith('name');
  });

  it('invokes rowOnClick on Enter for a clickable row', () => {
    const rowOnClick = vi.fn();
    render(<TableResource headers={headers} content={content} loading={false} error={false} rowOnClick={rowOnClick} />);
    fireEvent.keyDown(screen.getByText('Alice').closest('tr') as HTMLElement, { key: 'Enter' });
    expect(rowOnClick).toHaveBeenCalledWith(expect.objectContaining({ name: 'Alice' }));
  });
});
