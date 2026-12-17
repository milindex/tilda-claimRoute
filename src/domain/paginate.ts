export interface Page<T> {
  items: T[];
  /** 1-based page number, clamped to [1, pageCount]. */
  page: number;
  /** Total number of pages, at least 1. */
  pageCount: number;
  total: number;
  /** 1-based index of the first item on this page, 0 when empty. */
  from: number;
  /** 1-based index of the last item on this page, 0 when empty. */
  to: number;
}

/**
 * Slices a list into a single page (AGENT.md Section 21.5). Pure: never mutates the input and
 * returns a new items array. Invalid or out-of-range page requests are clamped.
 */
export function paginate<T>(items: readonly T[], requestedPage: number, pageSize: number): Page<T> {
  const normalizedPageSize = Number.isFinite(pageSize) && pageSize >= 1 ? Math.floor(pageSize) : 1;
  const total = items.length;
  const pageCount = Math.max(1, Math.ceil(total / normalizedPageSize));

  if (total === 0) {
    return { items: [], page: 1, pageCount: 1, total: 0, from: 0, to: 0 };
  }

  const normalizedRequest =
    Number.isFinite(requestedPage) && requestedPage >= 1 ? Math.floor(requestedPage) : 1;
  const page = Math.min(pageCount, Math.max(1, normalizedRequest));
  const startIndex = (page - 1) * normalizedPageSize;
  const pageItems = items.slice(startIndex, startIndex + normalizedPageSize);
  const from = startIndex + 1;
  const to = from + pageItems.length - 1;

  return { items: pageItems, page, pageCount, total, from, to };
}
