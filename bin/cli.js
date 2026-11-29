#!/usr/bin/env node
import fs from 'node:fs';
import {
  SAMPLE_FACTURX_CII_XML,
  SAMPLE_UBL_XRECHNUNG_XML,
  einvoiceLinesToCsv,
  einvoiceToJson,
  parseEinvoiceXml,
} from '../dist/index.js';

function printHelp() {
  process.stdout.write(`en16931-parser - Parse and validate Factur-X, ZUGFeRD, XRechnung, and EN 16931 XML invoices

Usage:
  en16931-parser <file.xml> [--json | --csv | --bom]
  en16931-parser --stdin [--json | --csv]
  en16931-parser --sample [cii|ubl] [--json | --csv]

Options:
  --json         Print full parsed invoice object as JSON
  --csv          Export invoice line items as CSV
  --bom          Include UTF-8 BOM when combined with --csv
  --sample [k]   Parse built-in sample (cii or ubl, default cii)
  --stdin        Read XML from standard input
  -h, --help     Show this help message
`);
}

function readInput(args) {
  const sampleIdx = args.indexOf('--sample');
  if (sampleIdx !== -1) {
    const next = args[sampleIdx + 1];
    return next && next.toLowerCase() === 'ubl' ? SAMPLE_UBL_XRECHNUNG_XML : SAMPLE_FACTURX_CII_XML;
  }
  if (args.includes('--stdin') || args.includes('-')) {
    return fs.readFileSync(0, 'utf8');
  }
  const fileArg = args.find((a) => !a.startsWith('-'));
  if (!fileArg) {
    printHelp();
    process.exit(1);
  }
  return fs.readFileSync(fileArg, 'utf8');
}

const args = process.argv.slice(2);
if (args.length === 0 || args.includes('-h') || args.includes('--help')) {
  printHelp();
  process.exit(0);
}

const xml = readInput(args);
const result = parseEinvoiceXml(xml);
if (!result.ok) {
  process.stderr.write(`Error [${result.errorCode}]: ${result.errorMessage}\n`);
  process.exit(1);
}

const { invoice } = result;
if (args.includes('--json')) {
  process.stdout.write(einvoiceToJson(invoice) + '\n');
} else if (args.includes('--csv')) {
  process.stdout.write(einvoiceLinesToCsv(invoice, args.includes('--bom')));
} else {
  const lines = [
    `${invoice.profileLabel} (${invoice.standard} / ${invoice.documentKind} #${invoice.typeCode || '-'})`,
    `Invoice: ${invoice.invoiceNumber || '-'} | Issue: ${invoice.issueDate || '-'} | Due: ${invoice.dueDate || '-'}`,
    `Seller:  ${invoice.seller.name || '-'} (${invoice.seller.vatId || 'no VAT ID'})`,
    `Buyer:   ${invoice.buyer.name || '-'} (${invoice.buyer.vatId || 'no VAT ID'})`,
    `Lines:   ${invoice.lines.length} | Currency: ${invoice.currency}`,
    `Totals:  Net ${invoice.totals.lineTotal.toFixed(2)} + Tax ${invoice.totals.taxTotal.toFixed(2)} = Grand ${invoice.totals.grandTotal.toFixed(2)} | Due ${invoice.totals.duePayable.toFixed(2)}`,
    `Math OK: ${invoice.arithmeticCheck.passed ? 'PASS' : 'MISMATCH'} | IBAN Valid: ${invoice.payment.iban ? String(invoice.payment.ibanValid) : 'N/A'}`,
  ];
  process.stdout.write(lines.join('\n') + '\n');
}
