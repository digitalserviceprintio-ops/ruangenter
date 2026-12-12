import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import type { ReceiptData } from '../types.ts';
import { getThermalLogoDataUrl } from './bluetoothPrinter.ts';
import { csvCellSafe, formatIDR } from './format.ts';

export interface XLSXSheetSpec {
  name: string;
  headers: string[];
  rows: (string | number)[][];
}

export function exportRowsToXLSX(sheets: XLSXSheetSpec[], filename: string) {
  const wb = XLSX.utils.book_new();
  for (const sheet of sheets) {
    const safeRows = sheet.rows.map((r) =>
      r.map((c) => (typeof c === 'string' ? csvCellSafe(c) : c))
    );
    const aoa = [sheet.headers, ...safeRows];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    // Format numeric cells with thousand separators while keeping them real numbers for formulas
    for (let rIdx = 1; rIdx < aoa.length; rIdx++) {
      const row = aoa[rIdx];
      for (let cIdx = 0; cIdx < row.length; cIdx++) {
        if (typeof row[cIdx] === 'number') {
          const addr = XLSX.utils.encode_cell({ r: rIdx, c: cIdx });
          const cell = ws[addr];
          if (cell) cell.z = '#,##0';
        }
      }
    }
    // Auto column widths for readable spreadsheets
    const colCount = Math.max(
      sheet.headers.length,
      ...safeRows.map((r) => r.length),
      1
    );
    ws['!cols'] = Array.from({ length: colCount }, (_, colIdx) => {
      let maxLen = String(sheet.headers[colIdx] ?? '').length;
      for (const r of safeRows) {
        const val = r[colIdx];
        if (val !== undefined && val !== null) {
          maxLen = Math.max(maxLen, String(val).length + (typeof val === 'number' ? Math.floor(String(val).length / 3) : 0));
        }
      }
      return { wch: Math.min(48, Math.max(12, maxLen + 3)) };
    });
    XLSX.utils.book_append_sheet(wb, ws, sheet.name.slice(0, 31));
  }
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export interface PDFSectionSpec {
  heading: string;
  headers: string[];
  rows: (string | number)[][];
  rightAlignCols?: number[];
  boldRowIndices?: number[];
}

export function exportMultiSectionPDF(params: {
  title: string;
  subtitle?: string;
  sections: PDFSectionSpec[];
  filename: string;
}) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(20, 43, 70);
  doc.rect(0, 0, pageWidth, 24, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(255, 255, 255);
  doc.text(params.title, 14, 11);

  if (params.subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(226, 232, 240);
    doc.text(params.subtitle, 14, 18);
  }

  let cursorY = 32;

  for (let sIdx = 0; sIdx < params.sections.length; sIdx++) {
    const sec = params.sections[sIdx];
    if (cursorY > 250) {
      doc.addPage();
      cursorY = 18;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(20, 43, 70);
    doc.text(sec.heading, 14, cursorY);
    cursorY += 3;

    const boldSet = new Set(sec.boldRowIndices || []);
    const rightCols = new Set(sec.rightAlignCols || []);

    autoTable(doc, {
      startY: cursorY,
      head: [sec.headers],
      body: sec.rows,
      margin: { left: 14, right: 14 },
      styles: { fontSize: 8.5, cellPadding: 2.6, textColor: [30, 41, 59] },
      headStyles: { fillColor: [20, 43, 70], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      didParseCell(data) {
        if (rightCols.has(data.column.index)) {
          data.cell.styles.halign = 'right';
        }
        if (data.section === 'body' && boldSet.has(data.row.index)) {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fillColor = [241, 245, 249];
          data.cell.styles.textColor = [20, 43, 70];
        }
      },
    });

    const lastTable = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable;
    cursorY = (lastTable?.finalY ?? cursorY) + 10;
  }

  const totalPages = doc.getNumberOfPages();
  const printedAt = new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`Dicetak: ${printedAt} WIB`, 14, 290);
    doc.text(`Halaman ${i} dari ${totalPages}`, pageWidth - 14, 290, { align: 'right' });
  }

  doc.save(params.filename.endsWith('.pdf') ? params.filename : `${params.filename}.pdf`);
}

export function exportTableToPDF(params: {
  title: string;
  subtitle?: string;
  headers: string[];
  rows: (string | number)[][];
  filename: string;
  rightAlignCols?: number[];
  boldRowIndices?: number[];
}) {
  exportMultiSectionPDF({
    title: params.title,
    subtitle: params.subtitle,
    sections: [
      {
        heading: 'Rincian Data',
        headers: params.headers,
        rows: params.rows,
        rightAlignCols: params.rightAlignCols,
        boldRowIndices: params.boldRowIndices,
      },
    ],
    filename: params.filename,
  });
}

export async function downloadThermalReceiptPDF(receipt: ReceiptData) {
  const widthMm = receipt.paperWidth === '58mm' ? 58 : 80;
  const logoDataUrl = await getThermalLogoDataUrl();
  const logoWidthMm = receipt.paperWidth === '58mm' ? 32 : 42;
  let logoHeightMm = 0;

  if (logoDataUrl) {
    try {
      const dims = await new Promise<{ w: number; h: number }>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve({ w: img.naturalWidth || 1, h: img.naturalHeight || 1 });
        img.onerror = reject;
        img.src = logoDataUrl;
      });
      logoHeightMm = Math.min(18, (logoWidthMm * dims.h) / dims.w);
    } catch {
      logoHeightMm = 0;
    }
  }

  const estHeight = Math.max(115, 76 + logoHeightMm + receipt.items.length * 10);
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [widthMm, estHeight],
  });
  const cx = widthMm / 2;
  let y = 6;

  if (logoDataUrl && logoHeightMm > 0) {
    doc.addImage(logoDataUrl, 'PNG', cx - logoWidthMm / 2, y, logoWidthMm, logoHeightMm);
    y += logoHeightMm + 3;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(receipt.paperWidth === '58mm' ? 10 : 12);
  doc.text(receipt.businessName, cx, y, { align: 'center' });
  y += 4;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  if (receipt.address) {
    doc.text(receipt.address, cx, y, { align: 'center', maxWidth: widthMm - 6 });
    y += 4;
  }
  if (receipt.phone) {
    doc.text(receipt.phone, cx, y, { align: 'center' });
    y += 4;
  }

  doc.line(3, y, widthMm - 3, y);
  y += 4;
  doc.text(`No: ${receipt.receiptNumber}`, 3, y);
  y += 3.5;
  doc.text(`Tgl: ${receipt.date}  |  ${receipt.unitName}`, 3, y);
  y += 3.5;
  if (receipt.customerName) {
    doc.text(`Pelanggan: ${receipt.customerName}`, 3, y);
    y += 3.5;
  }
  doc.line(3, y, widthMm - 3, y);
  y += 4;

  for (const item of receipt.items) {
    doc.setFont('helvetica', 'bold');
    doc.text(item.name.slice(0, receipt.paperWidth === '58mm' ? 24 : 34), 3, y);
    y += 3.5;
    doc.setFont('helvetica', 'normal');
    doc.text(`${item.qty} x ${formatIDR(item.price)}`, 3, y);
    doc.text(formatIDR(item.total), widthMm - 3, y, { align: 'right' });
    y += 4;
  }

  doc.line(3, y, widthMm - 3, y);
  y += 4;
  doc.text('Subtotal', 3, y);
  doc.text(formatIDR(receipt.subtotal), widthMm - 3, y, { align: 'right' });
  y += 3.5;
  if (receipt.discount > 0) {
    doc.text('Diskon', 3, y);
    doc.text(`-${formatIDR(receipt.discount)}`, widthMm - 3, y, { align: 'right' });
    y += 3.5;
  }
  doc.setFont('helvetica', 'bold');
  doc.text('Total', 3, y);
  doc.text(formatIDR(receipt.total), widthMm - 3, y, { align: 'right' });
  y += 3.5;
  doc.setFont('helvetica', 'normal');
  doc.text(`Bayar (${receipt.paymentMethod})`, 3, y);
  doc.text(formatIDR(receipt.paidAmount), widthMm - 3, y, { align: 'right' });
  y += 3.5;
  doc.text('Kembali', 3, y);
  doc.text(formatIDR(receipt.changeAmount), widthMm - 3, y, { align: 'right' });
  y += 3.5;
  if (receipt.remainingReceivable && receipt.remainingReceivable > 0) {
    doc.text('Sisa Piutang', 3, y);
    doc.text(formatIDR(receipt.remainingReceivable), widthMm - 3, y, { align: 'right' });
    y += 3.5;
  }
  if (receipt.depositNote) {
    y += 1;
    doc.text(receipt.depositNote, 3, y, { maxWidth: widthMm - 6 });
    y += 4;
  }
  y += 2;
  doc.line(3, y, widthMm - 3, y);
  y += 4;
  doc.text(receipt.footer || 'Terima kasih.', cx, y, { align: 'center', maxWidth: widthMm - 6 });

  doc.save(`Nota-${receipt.receiptNumber}.pdf`);
}
