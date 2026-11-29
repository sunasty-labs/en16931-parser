# en16931-parser

[![npm version](https://img.shields.io/npm/v/en16931-parser.svg)](https://www.npmjs.com/package/en16931-parser)
[![JSR](https://jsr.io/badges/@sunasty/einvoice-parser)](https://jsr.io/@sunasty/einvoice-parser)
[![CI](https://github.com/sunasty-labs/en16931-parser/actions/workflows/ci.yml/badge.svg)](https://github.com/sunasty-labs/en16931-parser/actions/workflows/ci.yml)
![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)
![Dependencies: Zero](https://img.shields.io/badge/dependencies-zero-brightgreen.svg)

Zero-dependency TypeScript/ESM library and CLI for parsing and arithmetically validating **EN 16931**, **Factur-X**, **ZUGFeRD** (UN/CEFACT CII `CrossIndustryInvoice`), and **XRechnung / Peppol** (OASIS UBL 2.1 `Invoice` and `CreditNote`) electronic invoices.

- **Documentation**: [en16931-parser Reference](https://sunasty-docs.readthedocs.io/en/latest/packages/javascript-en16931-parser/)
- **Live Browser Demo**: [sunasty.com/einvoice-viewer/](https://sunasty.com/einvoice-viewer/) (runs locally without uploads)
- **Agent Skill (`agentskills.io`)**: `npx skills add sunasty-labs/skills --skill en16931-parser`

## Installation

```bash
# npm (Node.js / bundlers)
npm install en16931-parser

# JSR (@sunasty/einvoice-parser for Deno / Bun / Node)
npx jsr add @sunasty/einvoice-parser
deno add jsr:@sunasty/einvoice-parser
```

## Programmatic Usage

```ts
import {
  SAMPLE_FACTURX_CII_XML,
  parseEinvoiceXml,
  einvoiceLinesToCsv,
  einvoiceToJson,
} from 'en16931-parser'; // or '@sunasty/einvoice-parser' on JSR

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
cat invoice.xml | npx en16931-parser - --json
```

## Exported API

| Export | Description |
| :--- | :--- |
| `parseEinvoiceXml(rawXml)` | Blocks XXE (`<!DOCTYPE>`, `<!ENTITY>`), parses CII or UBL 2.1, validates totals within `0.02` rounding tolerance, and checks IBAN Mod-97. Returns `{ ok: true, invoice, formattedXml }` or `{ ok: false, errorCode, reason }` where `errorCode` is `'EMPTY_INPUT' \| 'XXE_BLOCKED' \| 'INVALID_XML' \| 'UNSUPPORTED_SCHEMA'`. |
| `pickEmbeddedEinvoiceXmlAttachment(attachments)` | Selects and UTF-8 decodes embedded Factur-X / ZUGFeRD / XRechnung XML files from a PDF attachment `Map` or object. |
| `selectEmbeddedXmlAttachmentCandidate(attachments)` | Selects the preferred XML attachment entry before decoding bytes. |
| `decodeEmbeddedXmlBytes(bytes)` | Decodes UTF-8 bytes and strips a leading UTF-8 BOM. |
| `extractPdfTextSnippet(items, maxLength?)` | Joins PDF.js `getTextContent().items` snippets up to `maxLength` (default `800`). |
| `einvoiceLinesToCsv(invoice, includeBom?)` | Exports line items as RFC 4180 CSV with optional UTF-8 BOM. |
| `einvoiceToJson(invoice)` | Serializes a parsed `ParsedEinvoice` structure to formatted JSON. |
| `normalizeEinvoiceDate(raw)` | Normalizes CII `YYYYMMDD` or ISO `YYYY-MM-DD` dates to `YYYY-MM-DD`. |
| `formatIbanDisplay(rawIban)` | Formats an IBAN in 4-character display groups. |
| `SAMPLE_FACTURX_CII_XML` / `SAMPLE_UBL_XRECHNUNG_XML` | Built-in valid CII and UBL 2.1 sample XML invoices. |

## When to Use `en16931-parser` vs Alternatives

| Option | Runtime & Footprint | EN 16931 Semantic Mapping | Arithmetic + IBAN Check | Official Schematron Rules |
| :--- | :--- | :--- | :--- | :--- |
| **`en16931-parser`** | JS/TS/Deno/Browser, 0 deps | Normalized CII + UBL 2.1 model | Built-in (`0.02` tolerance + Mod-97) | No |
| Generic XML parser (`fast-xml-parser`) | JS/Node | Manual XPath/tag extraction | Manual | No |
| Mustangproject / KoSIT Validator | JVM / server process | Full CII/UBL + PDF/A-3 | Full | Yes |

Use `en16931-parser` in browsers, edge workers, Node.js CLIs, or agent workflows that need instant semantic extraction, XXE blocking, and arithmetic verification without a JVM. Use KoSIT or Mustangproject when legal archival certification against official XSLT/Schematron rulebases is required.

## Scope and Limitations

- **Zero external dependencies or network requests**: Does not fetch remote XML schemas or run official EN 16931 XSLT/Schematron rules.
- **XML-level parser**: Does not decode PDF containers directly; pass extracted PDF `/EmbeddedFiles` attachments (e.g. from `pdfjs-dist`) into `pickEmbeddedEinvoiceXmlAttachment()`.
- **ESM only**: Exposes named ESM exports (`Node >= 18`, Deno, Bun, Web Workers, Browsers).

## Security & Governance

- Zero network calls, telemetry, or lifecycle install scripts.
- Governed by [Sunasty Labs Contributing Guidelines](https://github.com/sunasty-labs/.github/blob/main/CONTRIBUTING.md) and [Security Policy](https://github.com/sunasty-labs/.github/blob/main/SECURITY.md).
- Licensed under the [MIT License](./LICENSE).
