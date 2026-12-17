import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Page } from '@/domain/paginate';
import { Pagination } from '@/features/queue/Pagination';
import type { ClaimListItem } from '@/services/claimService';

function pageOf(
  fields: Pick<Page<ClaimListItem>, 'page' | 'pageCount' | 'total' | 'from' | 'to'>,
): Page<ClaimListItem> {
  return { ...fields, items: [] };
}

afterEach(() => {
  cleanup();
});

describe('Pagination (AGENT.md Section 21.5 / 21.13)', () => {
  it('shows the result range text and marks only the active page with aria-current', () => {
    render(
      <Pagination
        pageData={pageOf({ page: 2, pageCount: 5, total: 120, from: 26, to: 50 })}
        onPageChange={vi.fn()}
      />,
    );

    expect(screen.getByText('Showing 26 to 50 of 120 claims')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Pagination' })).toBeInTheDocument();

    const active = document.querySelectorAll('[aria-current="page"]');
    expect(active).toHaveLength(1);
    expect(active[0]).toHaveTextContent('2');
    expect(screen.getByRole('button', { name: 'Page 2' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: 'Page 1' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('button', { name: 'Page 5' })).not.toHaveAttribute('aria-current');
  });

  it('disables Previous on the first page and allows moving forward', () => {
    const onPageChange = vi.fn();
    render(
      <Pagination
        pageData={pageOf({ page: 1, pageCount: 5, total: 120, from: 1, to: 25 })}
        onPageChange={onPageChange}
      />,
    );

    expect(screen.getByText('Showing 1 to 25 of 120 claims')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onPageChange).toHaveBeenCalledTimes(1);
    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  it('disables Next on the last page and allows moving back', () => {
    const onPageChange = vi.fn();
    render(
      <Pagination
        pageData={pageOf({ page: 5, pageCount: 5, total: 120, from: 101, to: 120 })}
        onPageChange={onPageChange}
      />,
    );

    expect(screen.getByText('Showing 101 to 120 of 120 claims')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: 'Previous page' }));
    expect(onPageChange).toHaveBeenCalledTimes(1);
    expect(onPageChange).toHaveBeenCalledWith(4);
  });

  it('calls onPageChange for Next and numbered buttons, but not for the active page', () => {
    const onPageChange = vi.fn();
    render(
      <Pagination
        pageData={pageOf({ page: 2, pageCount: 5, total: 120, from: 26, to: 50 })}
        onPageChange={onPageChange}
      />,
    );

    expect(screen.getByRole('button', { name: 'Previous page' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onPageChange).toHaveBeenLastCalledWith(3);

    fireEvent.click(screen.getByRole('button', { name: 'Page 4' }));
    expect(onPageChange).toHaveBeenLastCalledWith(4);

    fireEvent.click(screen.getByRole('button', { name: 'Page 1' }));
    expect(onPageChange).toHaveBeenLastCalledWith(1);

    onPageChange.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Page 2' }));
    expect(onPageChange).not.toHaveBeenCalled();
  });

  it('disables both controls and keeps accessible names on a single page', () => {
    render(
      <Pagination
        pageData={pageOf({ page: 1, pageCount: 1, total: 25, from: 1, to: 25 })}
        onPageChange={vi.fn()}
      />,
    );

    expect(screen.getByText('Showing 1 to 25 of 25 claims')).toBeInTheDocument();
    const previous = screen.getByRole('button', { name: 'Previous page' });
    const next = screen.getByRole('button', { name: 'Next page' });
    expect(previous).toBeDisabled();
    expect(next).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Page 1' })).toHaveAttribute('aria-current', 'page');
  });

  it('collapses long page lists with ellipses while keeping the active page reachable', () => {
    render(
      <Pagination
        pageData={pageOf({ page: 5, pageCount: 10, total: 250, from: 101, to: 125 })}
        onPageChange={vi.fn()}
      />,
    );

    const nav = screen.getByRole('navigation', { name: 'Pagination' });
    expect(within(nav).getByRole('button', { name: 'Page 1' })).toBeInTheDocument();
    expect(within(nav).getByRole('button', { name: 'Page 4' })).toBeInTheDocument();
    expect(within(nav).getByRole('button', { name: 'Page 5' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(nav).getByRole('button', { name: 'Page 6' })).toBeInTheDocument();
    expect(within(nav).getByRole('button', { name: 'Page 10' })).toBeInTheDocument();
    expect(within(nav).queryByRole('button', { name: 'Page 3' })).not.toBeInTheDocument();
    expect(within(nav).getAllByText('…')).toHaveLength(2);
  });
});
