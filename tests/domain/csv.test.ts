import { describe, expect, it } from 'vitest';

import { toCsv, type CsvCell } from '@/domain/csv';

import { deepFreeze } from './helpers';

/** Minimal RFC 4180-style parser used only to assert round trips of toCsv output. */
function parseCsv(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let index = 0;

  while (index < csv.length) {
    const char = csv.charAt(index);
    if (inQuotes) {
      if (char === '"') {
        if (csv.charAt(index + 1) === '"') {
          field += '"';
          index += 2;
          continue;
        }
        inQuotes = false;
        index += 1;
        continue;
      }
      field += char;
      index += 1;
      continue;
    }

    if (char === '"') {
      inQuotes = true;
      index += 1;
      continue;
    }
    if (char === ',') {
      row.push(field);
      field = '';
      index += 1;
      continue;
    }
    if (char === '\r' && csv.charAt(index + 1) === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      index += 2;
      continue;
    }
    field += char;
    index += 1;
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

describe('21.9 toCsv', () => {
  it('joins plain fields with commas and rows with CRLF without a trailing line break', () => {
    const csv = toCsv([
      ['Date', 'Approved', 'Denied'],
      ['2026-12-16', 4, 1],
      ['2026-12-17', 0, 0],
    ]);

    expect(csv).toBe('Date,Approved,Denied\r\n2026-12-16,4,1\r\n2026-12-17,0,0');
    expect(csv.endsWith('\r\n')).toBe(false);
    expect(csv.split('\r\n')).toEqual(['Date,Approved,Denied', '2026-12-16,4,1', '2026-12-17,0,0']);
  });

  it('returns an empty string for empty input and single empty rows', () => {
    expect(toCsv([])).toBe('');
    expect(toCsv([[]])).toBe('');
    expect(toCsv([[], []])).toBe('\r\n');
  });

  it('converts null and undefined to empty fields and stringifies numbers and booleans', () => {
    expect(
      toCsv([
        ['Name', 'Count', 'Active', 'Missing', 'Unset', 'Blank'],
        ['Alice', 0, false, null, undefined, ''],
        ['Bob', 42, true, null, undefined, ''],
      ]),
    ).toBe('Name,Count,Active,Missing,Unset,Blank\r\nAlice,0,false,,,\r\nBob,42,true,,,');
  });

  it('quotes fields containing a comma, double quote, LF, CRLF, or CR and doubles embedded quotes', () => {
    expect(toCsv([['a,b', 'plain']])).toBe('"a,b",plain');
    expect(toCsv([['He said "hi"']])).toBe('"He said ""hi"""');
    expect(toCsv([['"quoted"']])).toBe('"""quoted"""');
    expect(toCsv([['line1\nline2']])).toBe('"line1\nline2"');
    expect(toCsv([['line1\r\nline2']])).toBe('"line1\r\nline2"');
    expect(toCsv([['carriage\rreturn']])).toBe('"carriage\rreturn"');
    expect(toCsv([['plain']])).toBe('plain');
  });

  it('round-trips cells with commas, quotes and newlines through a CSV parser', () => {
    const rows: CsvCell[][] = [
      ['Date', 'Note', 'Count'],
      ['2026-12-16', 'Said "ok", then\nleft', 3],
      ['2026-12-17', 'Line one\r\nLine two', -1],
      ['2026-12-18', '', null],
    ];

    expect(parseCsv(toCsv(rows))).toEqual([
      ['Date', 'Note', 'Count'],
      ['2026-12-16', 'Said "ok", then\nleft', '3'],
      ['2026-12-17', 'Line one\r\nLine two', '-1'],
      ['2026-12-18', '', ''],
    ]);
  });

  it('is pure and does not mutate the input rows', () => {
    const rows = deepFreeze<CsvCell[][]>([
      ['a,b', 'c'],
      ['"d"', 'e\nf'],
    ]);
    const snapshot = structuredClone(rows);

    expect(toCsv(rows)).toBe('"a,b",c\r\n"""d""","e\nf"');
    expect(rows).toEqual(snapshot);
  });
});
