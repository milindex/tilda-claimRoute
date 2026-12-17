/**
 * Minimal CSV serialisation for the reports export (AGENT.md Section 21.9).
 * Pure, dependency-free and non-mutating.
 */

export type CsvCell = string | number | boolean | null | undefined;
export type CsvRow = readonly CsvCell[];

/** Fields containing a comma, double quote, CR or LF must be wrapped in double quotes. */
const NEEDS_QUOTING = /[",\r\n]/;

function formatCell(cell: CsvCell): string {
  if (cell === null || cell === undefined) return '';
  const text = typeof cell === 'string' ? cell : String(cell);
  if (!NEEDS_QUOTING.test(text)) return text;
  return `"${text.replace(/"/g, '""')}"`;
}

/**
 * Serialises rows to CSV.
 *
 * Conventions (chosen here, asserted in tests):
 * - `null` and `undefined` become empty fields.
 * - Numbers and booleans are stringified with `String(value)`.
 * - Fields containing a comma, double quote, `\r` or `\n` are wrapped in double quotes,
 *   with embedded double quotes doubled (`"` -> `""`).
 * - Fields are joined with commas and rows with `\r\n` (CRLF).
 * - There is no trailing line break after the final row; an empty input returns `''`.
 */
export function toCsv(rows: readonly CsvRow[]): string {
  return rows.map((row) => row.map(formatCell).join(',')).join('\r\n');
}
