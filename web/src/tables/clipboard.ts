/**
 * Clipboard text → grid. Handles the quoting Google Sheets and Excel emit
 * when a cell itself contains a tab or a newline: such a cell arrives
 * wrapped in double quotes with embedded quotes doubled, so a naive
 * `split('\n').map(split('\t'))` tears one cell into several rows. This is
 * a small RFC 4180-style state machine over the TSV the clipboard gives us.
 */
export function parseClipboardGrid(text: string, delimiter = '\t'): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];

    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }

      continue;
    }

    if (char === '"' && field === '') {
      quoted = true;
      continue;
    }

    if (char === delimiter) {
      row.push(field);
      field = '';
      continue;
    }

    if (char === '\r') continue;

    if (char === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      continue;
    }

    field += char;
  }

  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  // A trailing newline yields one empty row; drop it rather than importing
  // a blank record.
  return rows.filter((line) => line.some((cell) => cell !== ''));
}
