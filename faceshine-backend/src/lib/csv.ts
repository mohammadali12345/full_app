/**
 * One CSV cell. Quotes when needed and neutralises spreadsheet formulas: customer-controlled text such as
 * a name starting with "=", "+", "-", "@", tab or CR would run as a formula when the export is opened in
 * Excel/Sheets (CSV injection). Such cells get a leading apostrophe. Plain numbers (e.g. "-5.00") are kept.
 */
export function escapeCsvCell(value: string): string {
    let v = value;
    if (/^[=+\-@\t\r]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v)) v = `'${v}`;
    if (/[",\n\r]/.test(v)) return `"${v.replace(/"/g, '""')}"`;
    return v;
}
