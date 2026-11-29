# en16931-parser

[![npm version](https://img.shields.io/npm/v/en16931-parser.svg)](https://www.npmjs.com/package/en16931-parser)
[![CI](https://github.com/sunasty-labs/en16931-parser/actions/workflows/ci.yml/badge.svg)](https://github.com/sunasty-labs/en16931-parser/actions/workflows/ci.yml)
![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)
![Dependencies: Zero](https://img.shields.io/badge/dependencies-zero-brightgreen.svg)

Zero-dependency TypeScript/ESM library and CLI for parsing and arithmetically validating **EN 16931**, **Factur-X**, **ZUGFeRD** (UN/CEFACT CII `CrossIndustryInvoice`), and **XRechnung / Peppol** (OASIS UBL 2.1 `Invoice` and `CreditNote`) electronic invoices.

- **Documentation**: [Sunasty Labs Docs](https://sunasty-docs.readthedocs.io/en/latest/) (`en16931-parser`)
- **Live Browser Demo**: [sunasty.com/einvoice-viewer/](https://sunasty.com/einvoice-viewer/) (runs locally without uploads)
- **Agent Skill (`agentskills.io`)**: `npx skills add sunasty-labs/skills --skill en16931-parser`

## Installation

```bash
npm install en16931-parser
```

## Programmatic Usage

```ts
import {
  SAMPLE_FACTURX_CII_XML,
  parseEinvoiceXml,
  einvoiceLinesToCsv,
  einvoiceToJson,
} from 'en16931-parser';

const result = parseEinvoiceXml(SAMPLE_FACTURX_CII_XML);
if (!result.ok) {
  throw new Error(`${result.errorCode}: ${result.reason}`);
}

const { invoice } = result;
console.log(invoice.profileLabel, invoice.totals.grandTotal, invoice.currency);
console.log('Arithmetic valid:', invoice.arithmeticCheck.passed);
console.log(einvoiceLinesToCsv(invoice, true));
console.log(einvoiceToJson(invoice));
```

## CLI Usage

```bash
npx en16931-parser invoice.xml
npx en16931-parser --sample cii --json
npx en16931-parser --sample ubl --csv --bom > lines.csv
cat invoice.xml | npx en16931-parser --stdin --json
```

## Exported API

| Export | Description |
| :--- | :--- |
| `parseEinvoiceXml(rawXml)` | Blocks XXE (`<!DOCTYPE>`, `<!ENTITY>`), parses CII or UBL 2.1, validates totals within `0.02` rounding tolerance, and checks IBAN Mod-97. Returns `{ ok: true, invoice, formattedXml }` or `{ ok: false, errorCode, reason }`. |
| `pickEmbeddedEinvoiceXmlAttachment(attachments)` | Selects and UTF-8 decodes embedded Factur-X / ZUGFeRD / XRechnung XML files from a PDF attachment `Map` or object. |
| `selectEmbeddedXmlAttachmentCandidate(attachments)` | Selects the preferred XML attachment entry before decoding bytes. |
| `decodeEmbeddedXmlBytes(bytes)` | Decodes UTF-8 bytes and strips a leading UTF-8 BOM. |
| `einvoiceLinesToCsv(invoice, includeBom?)` | Exports line items as RFC 4180 CSV with optional UTF-8 BOM. |
| `einvoiceToJson(invoice)` | Serializes a parsed `ParsedEinvoice` structure to formatted JSON. |
| `normalizeEinvoiceDate(raw)` | Normalizes CII `YYYYMMDD` or ISO `YYYY-MM-DD` dates to `YYYY-MM-DD`. |
| `formatIbanDisplay(rawIban)` | Formats an IBAN in 4-character display groups. |

## Scope and Limitations

- **Zero external dependencies or network requests**: Does not fetch remote XML schemas or run external EN 16931 Schematron rules.
- **XML-level parser**: Does not decode PDF containers directly; pass extracted PDF `/EmbeddedFiles` attachments (e.g. from `pdfjs-dist`) into `pickEmbeddedEinvoiceXmlAttachment()`.
- **ESM only**: Exposes named ESM exports (`Node >= 18`, Deno, Bun, Web Workers, Browsers).

## Security & Governance

- Zero network calls, telemetry, or lifecycle install scripts.
- Governed by [Sunasty Labs Contributing Guidelines](https://github.com/sunasty-labs/.github/blob/main/CONTRIBUTING.md) and [Security Policy](https://github.com/sunasty-labs/.github/blob/main/SECURITY.md).
- Licensed under the [MIT License](./LICENSE).
