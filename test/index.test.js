import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  SAMPLE_FACTURX_CII_XML,
  SAMPLE_UBL_XRECHNUNG_XML,
  decodeEmbeddedXmlBytes,
  einvoiceLinesToCsv,
  einvoiceToJson,
  extractPdfTextSnippet,
  formatIbanDisplay,
  normalizeEinvoiceDate,
  parseEinvoiceXml,
  pickEmbeddedEinvoiceXmlAttachment,
  selectEmbeddedXmlAttachmentCandidate,
} from '../dist/index.js';

test('parses built-in Factur-X CII sample with arithmetic & IBAN checks', () => {
  const res = parseEinvoiceXml(SAMPLE_FACTURX_CII_XML);
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.invoice.standard, 'CII');
  assert.equal(res.invoice.documentKind, 'Invoice');
  assert.equal(res.invoice.invoiceNumber, 'FX-2026-0142');
  assert.equal(res.invoice.issueDate, '2026-03-15');
  assert.equal(res.invoice.payment.ibanValid, true);
  assert.equal(res.invoice.arithmeticCheck.passed, true);
  assert.equal(res.invoice.lines.length, 2);
});

test('parses built-in XRechnung UBL 2.1 sample', () => {
  const res = parseEinvoiceXml(SAMPLE_UBL_XRECHNUNG_XML);
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.invoice.standard, 'UBL');
  assert.equal(res.invoice.currency, 'EUR');
  assert.equal(res.invoice.arithmeticCheck.passed, true);
});

test('blocks XXE <!DOCTYPE> and <!ENTITY> payloads and rejects empty/unsupported XML', () => {
  const empty = parseEinvoiceXml('   ');
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.equal(empty.errorCode, 'EMPTY_INPUT');

  const xxe = parseEinvoiceXml('<?xml version="1.0"?><!DOCTYPE foo [<!ENTITY xxe "pwn">]><Invoice/>');
  assert.equal(xxe.ok, false);
  if (!xxe.ok) assert.equal(xxe.errorCode, 'XXE_BLOCKED');

  const unsupported = parseEinvoiceXml('<CustomRoot><Child>1</Child></CustomRoot>');
  assert.equal(unsupported.ok, false);
  if (!unsupported.ok) assert.equal(unsupported.errorCode, 'UNSUPPORTED_SCHEMA');
});

test('handles CreditNote, embedded PDF attachments, date/IBAN formatting, CSV/JSON', () => {
  assert.equal(normalizeEinvoiceDate('20260315'), '2026-03-15');
  assert.equal(formatIbanDisplay('FR7630006000011234567890189'), 'FR76 3000 6000 0112 3456 7890 189');

  const candidate = selectEmbeddedXmlAttachmentCandidate({
    'notes.xml': { content: new Uint8Array([60, 63]) },
    'factur-x.xml': { content: new TextEncoder().encode(SAMPLE_FACTURX_CII_XML) },
  });
  assert.equal(candidate?.filename, 'factur-x.xml');

  const picked = pickEmbeddedEinvoiceXmlAttachment({
    'factur-x.xml': { content: new TextEncoder().encode(SAMPLE_FACTURX_CII_XML) },
  });
  assert.equal(picked?.filename, 'factur-x.xml');
  assert.equal(picked ? parseEinvoiceXml(picked.xml).ok : false, true);

  assert.equal(decodeEmbeddedXmlBytes(new Uint8Array([0xef, 0xbb, 0xbf, 60, 120, 62])), '<x>');
  assert.match(extractPdfTextSnippet([{ str: 'Hello' }, { str: 'Invoice' }]), /Hello Invoice/);

  const res = parseEinvoiceXml(SAMPLE_FACTURX_CII_XML);
  assert.equal(res.ok, true);
  if (!res.ok) return;
  const csvBom = einvoiceLinesToCsv(res.invoice, true);
  assert.equal(csvBom.startsWith('\uFEFF'), true);
  const parsedJson = JSON.parse(einvoiceToJson(res.invoice));
  assert.equal(parsedJson.invoiceNumber, 'FX-2026-0142');
});

test('CLI supports --sample summary, --sample --json, and prints XXE reason on stderr', () => {
  const summaryOut = execFileSync(process.execPath, ['bin/cli.js', '--sample', 'cii'], {
    encoding: 'utf8',
  });
  assert.match(summaryOut, /Math OK: PASS/);
  assert.doesNotMatch(summaryOut, /undefined/);

  const jsonOut = execFileSync(process.execPath, ['bin/cli.js', '--sample', 'ubl', '--json'], {
    encoding: 'utf8',
  });
  const parsed = JSON.parse(jsonOut);
  assert.equal(parsed.standard, 'UBL');

  let stderrOut = '';
  try {
    execFileSync(process.execPath, ['bin/cli.js', '--stdin'], {
      input: '<!DOCTYPE x><Invoice/>',
      encoding: 'utf8',
      stdio: 'pipe',
    });
    assert.fail('Expected non-zero exit for XXE payload');
  } catch (err) {
    stderrOut = String(err.stderr || '');
  }
  assert.match(stderrOut, /XXE_BLOCKED/);
  assert.doesNotMatch(stderrOut, /undefined/);
});
