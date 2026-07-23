import jsPDF from 'jspdf';
import type { Document as PayerDocument, UpdateDetail, UpdateItem } from '../api/types';

function stripHtml(html: string) {
  const div = document.createElement('div');
  div.innerHTML = html;
  return div.textContent || div.innerText || '';
}

function formatDate(d: string | null) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

const MARGIN = 44;
const PAGE_WIDTH = 612; // Letter size in points at 72dpi

function drawUpdateBlock(docPdf: jsPDF, update: UpdateDetail | UpdateItem, startY: number): number {
  let y = startY;
  const contentWidth = PAGE_WIDTH - MARGIN * 2;

  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(9);
  docPdf.setTextColor(150, 110, 60);
  docPdf.text(update.priority.toUpperCase() + ' PRIORITY', MARGIN, y);
  docPdf.setTextColor(140, 140, 140);
  docPdf.text(update.payerName.toUpperCase(), PAGE_WIDTH - MARGIN, y, { align: 'right' });
  y += 18;

  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(16);
  docPdf.setTextColor(20, 30, 25);
  const titleLines = docPdf.splitTextToSize(update.title, contentWidth);
  docPdf.text(titleLines, MARGIN, y);
  y += titleLines.length * 18 + 8;

  docPdf.setFont('helvetica', 'normal');
  docPdf.setFontSize(10.5);
  docPdf.setTextColor(60, 70, 65);
  const bodyLines = docPdf.splitTextToSize(stripHtml(update.body), contentWidth);
  docPdf.text(bodyLines, MARGIN, y);
  y += bodyLines.length * 13 + 14;

  // Impact matrix box
  const boxHeight = 54;
  docPdf.setDrawColor(210, 214, 205);
  docPdf.setFillColor(246, 247, 243);
  docPdf.rect(MARGIN, y, contentWidth, boxHeight, 'FD');
  const colWidth = contentWidth / 4;
  const cells = [
    ['AFFECTED TEAMS', update.affectedTeams || '—'],
    ['EFFECTIVE FROM', formatDate(update.effectiveDate)],
    ['PRIORITY', update.priority],
    ['ACK REQUIRED', update.ackRequired ? 'Yes' : 'No'],
  ];
  cells.forEach((cell, i) => {
    const x = MARGIN + i * colWidth + 10;
    docPdf.setFont('helvetica', 'normal');
    docPdf.setFontSize(7.5);
    docPdf.setTextColor(140, 150, 140);
    docPdf.text(cell[0], x, y + 18);
    docPdf.setFont('helvetica', 'bold');
    docPdf.setFontSize(10);
    docPdf.setTextColor(20, 30, 25);
    const valueLines = docPdf.splitTextToSize(cell[1], colWidth - 16);
    docPdf.text(valueLines, x, y + 33);
  });
  y += boxHeight + 24;

  docPdf.setDrawColor(220, 222, 216);
  docPdf.line(MARGIN, y, PAGE_WIDTH - MARGIN, y);
  y += 24;

  return y;
}

export function downloadUpdatePdf(update: UpdateDetail) {
  const docPdf = new jsPDF({ unit: 'pt', format: 'letter' });
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(11);
  docPdf.setTextColor(20, 30, 25);
  docPdf.text('CredentialHub — Payer Update', MARGIN, 40);

  drawUpdateBlock(docPdf, update, 70);
  docPdf.save(`update-${update.id}.pdf`);
}

export function downloadPayerUpdatesPdf(payerName: string, updates: UpdateItem[]) {
  const docPdf = new jsPDF({ unit: 'pt', format: 'letter' });
  const pageHeight = docPdf.internal.pageSize.getHeight();
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(13);
  docPdf.setTextColor(20, 30, 25);
  docPdf.text(`CredentialHub — ${payerName}: All Updates`, MARGIN, 40);

  let y = 70;
  updates.forEach((update) => {
    if (y > pageHeight - 200) {
      docPdf.addPage();
      y = 50;
    }
    y = drawUpdateBlock(docPdf, update, y);
  });

  docPdf.save(`${payerName.toLowerCase().replace(/\s+/g, '-')}-all-updates.pdf`);
}

export function downloadDocumentSamplePdf(payerName: string, documentItem: PayerDocument) {
  const docPdf = new jsPDF({ unit: 'pt', format: 'letter' });
  const contentWidth = PAGE_WIDTH - MARGIN * 2;
  let y = 44;

  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(13);
  docPdf.setTextColor(20, 30, 25);
  docPdf.text('CredentialHub - Sample Document', MARGIN, y);
  y += 34;

  docPdf.setFontSize(20);
  const titleLines = docPdf.splitTextToSize(documentItem.title, contentWidth);
  docPdf.text(titleLines, MARGIN, y);
  y += titleLines.length * 24 + 12;

  docPdf.setFont('helvetica', 'normal');
  docPdf.setFontSize(11);
  docPdf.setTextColor(75, 90, 99);
  docPdf.text(`Payer: ${payerName}`, MARGIN, y);
  y += 18;
  docPdf.text(`Version: ${documentItem.version}${documentItem.isCurrent ? ' (current)' : ''}`, MARGIN, y);
  y += 18;
  docPdf.text(`Uploaded by: ${documentItem.uploadedByName || 'Unknown'}`, MARGIN, y);
  y += 30;

  docPdf.setDrawColor(217, 220, 210);
  docPdf.setFillColor(246, 247, 243);
  docPdf.rect(MARGIN, y, contentWidth, 120, 'FD');
  y += 28;

  docPdf.setFont('helvetica', 'bold');
  docPdf.setTextColor(22, 35, 47);
  docPdf.text('Document Notes', MARGIN + 18, y);
  y += 22;

  docPdf.setFont('helvetica', 'normal');
  docPdf.setTextColor(60, 70, 65);
  const description = documentItem.description || 'This is a sample downloadable PDF generated from the payer document row.';
  const descriptionLines = docPdf.splitTextToSize(description, contentWidth - 36);
  docPdf.text(descriptionLines, MARGIN + 18, y);

  const filename = `${payerName}-${documentItem.title}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  docPdf.save(`${filename || 'sample-document'}.pdf`);
}
