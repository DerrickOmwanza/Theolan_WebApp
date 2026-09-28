/**
 * PDF template for a generated order document (quotation / invoice / receipt).
 *
 * Written with plain React.createElement — NOT JSX. The backend has no build
 * step / JSX transpiler (it's plain Node ESM), so a .jsx file would not run.
 * @react-pdf/renderer only needs createElement calls; JSX is sugar we don't
 * have available here.
 *
 * Layout matches the client's real quotation samples exactly — see
 * Docs/DOCUMENTS_AND_REPORTS_SPEC.md Part A1/A5. Everything under COMPANY and
 * PAYMENT_INSTRUCTIONS is UNCONFIRMED static content lifted from those
 * samples; update it the moment the client answers Part C, in this one place.
 */
import React from 'react';
import { Document, Page, Text, View, Image, StyleSheet } from '@react-pdf/renderer';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// A raw file path made @react-pdf/renderer's Node image resolver attempt a
// fetch() (and fail silently, dropping the logo) rather than reading the
// file directly. A base64 data URI sidesteps its resolver entirely — no
// filesystem or network access at render time, which also means one less
// thing that can fail on the production host.
//
// Logo clarity (audit #123). The only logo the client has ever supplied is
// 206x206px (every version in git history), and only ~47% of that canvas is
// artwork — the rest is transparent padding — so at the old 44pt box the mark
// was ~30pt wide and its wordmark ("THE OLAN / ALUM-INT LTD") an illegible
// smear. logo-document.png is that same file with the padding trimmed and
// upscaled 3x (Lanczos + light sharpen), so the artwork fills its box and PDF
// viewers don't have to stretch a tiny image. It adds no real detail: the real
// fix is the original high-resolution or vector logo from the client — drop it
// in here as logo-document.png and nothing else needs to change, because the
// box is sized from the file's own aspect ratio below.
const LOGO_BUFFER = fs.readFileSync(path.join(__dirname, '../assets/logo-document.png'));
const LOGO_DATA_URI = `data:image/png;base64,${LOGO_BUFFER.toString('base64')}`;
// PNG IHDR: width is the big-endian uint32 at byte 16, height at byte 20.
const LOGO_HEIGHT = 84;
const LOGO_WIDTH = Math.round(
  (LOGO_HEIGHT * LOGO_BUFFER.readUInt32BE(16)) / LOGO_BUFFER.readUInt32BE(20)
);

// The authorised signatory's signature (audit #132), printed above "AUTHORIZED
// SIGNATURE" on every document. signature.png is the client's handwritten signature
// lifted from a photo of it on paper: only the blue ink is kept (transparent
// background, no paper tint), with nothing redrawn or smoothed, so it reads as a
// pen signature on any paper. Same drop-in rule as the logo — replace the file and
// the box resizes itself from the file's own aspect ratio.
//
// Deliberately read with no fallback: if the file were ever missing the API would
// fail to start and the deploy health check would catch it at once, instead of
// silently issuing quotations and invoices that look signed-off but are not.
const SIGNATURE_BUFFER = fs.readFileSync(path.join(__dirname, '../assets/signature.png'));
const SIGNATURE_DATA_URI = `data:image/png;base64,${SIGNATURE_BUFFER.toString('base64')}`;
const SIGNATURE_HEIGHT = 58;
const SIGNATURE_WIDTH = Math.round(
  (SIGNATURE_HEIGHT * SIGNATURE_BUFFER.readUInt32BE(16)) / SIGNATURE_BUFFER.readUInt32BE(20)
);

const h = React.createElement;

// ============================================================
// Static content — confirm with the client (Docs/DOCUMENTS_AND_REPORTS_SPEC.md Part A5)
// ============================================================

const COMPANY = {
  name: 'THE OLAN ALUM-INT LTD',
  contactPerson: 'Fredrick',
  addressLines: ['P.o box 50710-00200', 'Nairobi', 'Kenya'],
  phones: '0712916504, 0104687552',
  emails: 'info@theolanalumint.co.ke',
  kraPin: 'PIN NO. P052438239L'
};

const PAYMENT_INSTRUCTIONS = {
  bank: 'Co-operative Bank',
  account: 'A/C No. 01102423741001',
  paybill: 'Paybill 400200',
  paybillAccounts: ['A/c 1118887', '1118311']
};

const DOC_TITLES = { quotation: 'QUOTATION', invoice: 'INVOICE', receipt: 'RECEIPT' };
const NUMBER_LABELS = { quotation: 'Quotation#', invoice: 'Invoice#', receipt: 'Receipt#' };
const INTRO_TEXT = {
  quotation: 'Thank you for your valuable inquiry. We are pleased to quote as below:',
  invoice: 'Thank you for your business. Please find the invoice details below:',
  receipt: 'Thank you for your payment. Please find the receipt details below:'
};
const CLOSING_TEXT = 'We hope you find our offer to be in line with your requirement.';

// ============================================================
// Styles
// ============================================================

const styles = StyleSheet.create({
  page: { padding: 36, fontSize: 10, fontFamily: 'Helvetica', color: '#1a1a1a' },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 20 },
  companyBlock: { flexDirection: 'row' },
  // Dark plate behind the logo (audit #141): the wordmark is light-toned and washed out on white paper.
  logoPlate: { backgroundColor: '#1a1f26', padding: 6, borderRadius: 4, marginRight: 14, alignSelf: 'flex-start' },
  logo: { width: LOGO_WIDTH, height: LOGO_HEIGHT },
  companyText: { fontSize: 9, lineHeight: 1.4 },
  companyName: { fontSize: 13, fontFamily: 'Helvetica-Bold', marginBottom: 2 },
  docTitle: { fontSize: 18, fontFamily: 'Helvetica-Bold' },
  toRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16 },
  toBlock: { fontSize: 10, lineHeight: 1.4, width: '58%' },
  metaBlock: { fontSize: 10, width: '35%', textAlign: 'right' },
  intro: { fontSize: 10, marginBottom: 4 },
  introBody: { fontSize: 10, marginBottom: 12 },
  table: { borderTopWidth: 1, borderTopColor: '#333333', borderBottomWidth: 1, borderBottomColor: '#333333' },
  tableHeaderRow: {
    flexDirection: 'row',
    backgroundColor: '#f0f0f0',
    paddingVertical: 5,
    fontFamily: 'Helvetica-Bold'
  },
  tableRow: { flexDirection: 'row', borderBottomWidth: 0.5, borderBottomColor: '#cccccc', paddingVertical: 5 },
  colNum: { width: '6%', paddingHorizontal: 4 },
  colDesc: { width: '44%', paddingHorizontal: 4 },
  colQty: { width: '15%', paddingHorizontal: 4, textAlign: 'right' },
  colPrice: { width: '17%', paddingHorizontal: 4, textAlign: 'right' },
  colTotal: { width: '18%', paddingHorizontal: 4, textAlign: 'right' },
  grandTotalRow: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 8, paddingRight: 4 },
  grandTotalLabel: { fontFamily: 'Helvetica-Bold', fontSize: 11, marginRight: 24 },
  grandTotalValue: { fontFamily: 'Helvetica-Bold', fontSize: 11 },
  closing: { fontSize: 10, marginTop: 16, marginBottom: 16 },
  notesBlock: { fontSize: 9, marginBottom: 16, padding: 8, backgroundColor: '#f7f7f7' },
  notesLabel: { fontFamily: 'Helvetica-Bold', marginBottom: 2 },
  footerRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 24 },
  footerLeft: { fontSize: 9, lineHeight: 1.5 },
  footerRight: { fontSize: 9, textAlign: 'center', width: 160 },
  signature: { width: SIGNATURE_WIDTH, height: SIGNATURE_HEIGHT, alignSelf: 'center', marginTop: 2, marginBottom: 2 },
  bold: { fontFamily: 'Helvetica-Bold' }
});

// ============================================================
// Formatters
// ============================================================

const formatMoney = (n) =>
  `Ksh ${Number(n).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// "3.1", "91.25", "2" — JS's own Number->String drops trailing zeros the
// same way the client's samples do, so no extra rounding logic is needed.
const formatQuantity = (quantity, unit) => {
  const qtyStr = String(Number(quantity));
  return unit ? `${qtyStr} ${unit}` : qtyStr;
};

// DD-MM-YYYY, matching the client's own documents exactly.
const formatDate = (value) => {
  const date = new Date(value);
  const dd = String(date.getUTCDate()).padStart(2, '0');
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = date.getUTCFullYear();
  return `${dd}-${mm}-${yyyy}`;
};

// ============================================================
// Template
// ============================================================

/**
 * @param {Object} args
 * @param {Object} args.document - a serialized order_documents row
 *   ({ type, number, issued_at, grand_total_kes, notes, ... })
 * @param {Array<Object>} args.lineItems - serialized order_line_items rows
 * @param {Object} args.recipient - { name, phone?, email?, company?, address? }
 *   company/address are not collected by the app today (users has no such
 *   columns) — rendered only if present, never fabricated.
 * @returns {import('react').ReactElement} pass to renderToBuffer/renderToStream
 */
export function buildDocumentPdfElement({ document, lineItems, recipient }) {
  const title = DOC_TITLES[document.type] || document.type.toUpperCase();
  const numberLabel = NUMBER_LABELS[document.type] || 'Document#';
  const intro = INTRO_TEXT[document.type] || INTRO_TEXT.quotation;

  const toBlockChildren = [h(Text, { key: 'to' }, 'To,')];
  if (recipient.company) toBlockChildren.push(h(Text, { key: 'company' }, recipient.company));
  toBlockChildren.push(h(Text, { key: 'name' }, recipient.name));
  if (recipient.address) toBlockChildren.push(h(Text, { key: 'address' }, recipient.address));
  if (recipient.phone) toBlockChildren.push(h(Text, { key: 'phone' }, recipient.phone));
  if (recipient.email) toBlockChildren.push(h(Text, { key: 'email' }, recipient.email));

  return h(
    Document,
    { title: `${title} ${document.number}` },
    h(
      Page,
      { size: 'A4', style: styles.page },
      // ---- Header: logo + company block, doc title ----
      h(
        View,
        { style: styles.headerRow },
        h(
          View,
          { style: styles.companyBlock },
          h(View, { style: styles.logoPlate }, h(Image, { src: LOGO_DATA_URI, style: styles.logo })),
          h(
            View,
            null,
            h(Text, { style: styles.companyName }, COMPANY.name),
            h(Text, { style: styles.companyText }, COMPANY.contactPerson),
            ...COMPANY.addressLines.map((line, i) =>
              h(Text, { style: styles.companyText, key: `addr-${i}` }, line)
            ),
            h(Text, { style: styles.companyText }, COMPANY.phones),
            h(Text, { style: styles.companyText }, COMPANY.emails),
            h(Text, { style: styles.companyText }, COMPANY.kraPin)
          )
        ),
        h(Text, { style: styles.docTitle }, title)
      ),
      // ---- To / meta row ----
      h(
        View,
        { style: styles.toRow },
        h(View, { style: styles.toBlock }, ...toBlockChildren),
        h(
          View,
          { style: styles.metaBlock },
          h(Text, null, `${numberLabel} ${document.number}`),
          h(Text, null, `Date: ${formatDate(document.issued_at)}`)
        )
      ),
      // ---- Salutation ----
      h(Text, { style: styles.intro }, 'Dear Sir/Madam,'),
      h(Text, { style: styles.introBody }, intro),
      // ---- Line items table ----
      h(
        View,
        { style: styles.table },
        h(
          View,
          { style: styles.tableHeaderRow },
          h(Text, { style: styles.colNum }, '#'),
          h(Text, { style: styles.colDesc }, 'DESCRIPTION'),
          h(Text, { style: styles.colQty }, 'QTY'),
          h(Text, { style: styles.colPrice }, 'PRICE'),
          h(Text, { style: styles.colTotal }, 'TOTAL')
        ),
        ...lineItems.map((item, index) =>
          h(
            View,
            { style: styles.tableRow, key: item.id || index },
            h(Text, { style: styles.colNum }, String(index + 1)),
            h(Text, { style: styles.colDesc }, item.description),
            h(Text, { style: styles.colQty }, formatQuantity(item.quantity, item.unit)),
            h(Text, { style: styles.colPrice }, formatMoney(item.unit_price_kes)),
            h(Text, { style: styles.colTotal }, formatMoney(item.line_total_kes))
          )
        )
      ),
      // ---- Grand total ----
      h(
        View,
        { style: styles.grandTotalRow },
        h(Text, { style: styles.grandTotalLabel }, 'GRAND TOTAL'),
        h(Text, { style: styles.grandTotalValue }, formatMoney(document.grand_total_kes))
      ),
      // ---- Closing ----
      h(Text, { style: styles.closing }, CLOSING_TEXT),
      // ---- Admin notes, if any ----
      document.notes
        ? h(
            View,
            { style: styles.notesBlock },
            h(Text, { style: styles.notesLabel }, 'Notes'),
            h(Text, null, document.notes)
          )
        : null,
      // ---- Payment instructions + signature ----
      // wrap={false}: never split this block across a page break, or the
      // signature could land on a page without the document it authorises.
      h(
        View,
        { style: styles.footerRow, wrap: false },
        h(
          View,
          { style: styles.footerLeft },
          h(Text, { style: styles.bold }, 'PAYMENT INSTRUCTIONS'),
          h(Text, null, PAYMENT_INSTRUCTIONS.bank),
          h(Text, null, PAYMENT_INSTRUCTIONS.account),
          h(Text, null, PAYMENT_INSTRUCTIONS.paybill),
          ...PAYMENT_INSTRUCTIONS.paybillAccounts.map((line, i) => h(Text, { key: `pb-${i}` }, line))
        ),
        h(
          View,
          { style: styles.footerRight },
          h(Text, { style: styles.bold }, `For, ${COMPANY.name}`),
          h(Image, { src: SIGNATURE_DATA_URI, style: styles.signature }),
          h(Text, null, 'AUTHORIZED SIGNATURE')
        )
      )
    )
  );
}
