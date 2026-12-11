import ExcelJS from 'exceljs';
import { NextResponse } from 'next/server';

type SpreadsheetColumn = { header: string; key: string };

export async function spreadsheetResponse(
  filename: string,
  columns: SpreadsheetColumn[],
  rows: Array<Record<string, unknown>>,
) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Voicing The Mute';
  const sheet = workbook.addWorksheet('Data');
  sheet.columns = columns.map((column) => ({
    header: column.header,
    key: column.key,
    width: Math.min(42, Math.max(14, column.header.length + 2)),
  }));
  for (const row of rows) {
    const values: Record<string, unknown> = {};
    for (const column of columns) {
      const value = row[column.key];
      values[column.key] = typeof value === 'string' && /^[=+\-@]/.test(value) ? `'${value}` : value ?? '';
    }
    sheet.addRow(values);
  }
  sheet.getRow(1).font = { bold: true };
  const buffer = await workbook.xlsx.writeBuffer();
  return new NextResponse(buffer, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}
