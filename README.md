# en16931-parser

[![CI](https://github.com/sunasty-labs/en16931-parser/actions/workflows/ci.yml/badge.svg)](https://github.com/sunasty-labs/en16931-parser/actions/workflows/ci.yml)
![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)
![Dependencies: Zero](https://img.shields.io/badge/dependencies-zero-brightgreen.svg)

Zero-dependency TypeScript/ESM parser and arithmetic validator for **Factur-X / ZUGFeRD** (UN/CEFACT CrossIndustryInvoice) and **XRechnung / Peppol** (UBL 2.1 Invoice & CreditNote) electronic invoices.

> **Live zero-upload browser demo**: [sunasty.com/einvoice-viewer/](https://sunasty.com/einvoice-viewer/) (runs 100% locally in your browser with PDF embedded XML extraction).

## Features

- **Dual standard support**: Parses UN/CEFACT CII (`CrossIndustryInvoice`) and OASIS UBL 2.1 (`Invoice` and `CreditNote`) regardless of XML namespace prefixes.
- **XXE protection**: Rejects `<!DOCTYPE>` and `<!ENTITY>` declarations (`XXE_BLOCKED`) before tree traversal.
- **Arithmetic & payment checks**: Verifies `lineTotal + taxTotal` vs `grandTotal` within `0.02` rounding tolerance and validates IBAN Mod-97 checksums.
- **Embedded PDF helper**: Selects and decodes Factur-X / ZUGFeRD / Order-X XML attachments extracted from PDF containers.
- **Exports & CLI**: Built-in JSON (`einvoiceToJson`), RFC 4180 CSV (`einvoiceLinesToCsv` with optional UTF-8 BOM), and standalone CLI.
- **Zero runtime dependencies**: Runs in Node.js 18+, Deno, Bun, Web Workers, and modern browsers.

## Installation

```bash
npm install en16931-parser
```

Or via JSR:

```bash
npx jsr add @sunasty/einvoice-parser
```

## Programmatic Usage

```ts
import {
  SAMPLE_FACTURX_CII_XML,
  parseEinvoiceXml,
  einvoiceLinesToCsv,
} from 'en16931-parser';

const result = parseEinvoiceXml(SAMPLE_FACTURX_CII_XML);
if (!result.ok) {
  throw new Error(`${result.errorCode}: ${result.errorMessage}`);
}

console.log(result.invoice.profileLabel); // "Factur-X / EN 16931"
console.log(result.invoice.totals.grandTotal, result.invoice.currency);
console.log(result.invoice.arithmeticCheck.passed); // true
console.log(einvoiceLinesToCsv(result.invoice));
```

## CLI Usage

```bash
npx en16931-parser invoice.xml
npx en16931-parser invoice.xml --json
npx en16931-parser invoice.xml --csv --bom > lines.csv
cat invoice.xml | npx en16931-parser --stdin --json
```

## Security & Governance

- Zero external network calls or telemetry.
- Governed by [Sunasty Labs Contributing Guidelines](https://github.com/sunasty-labs/.github/blob/main/CONTRIBUTING.md) and [Security Policy](https://github.com/sunasty-labs/.github/blob/main/SECURITY.md).
- Licensed under the [MIT License](./LICENSE).
