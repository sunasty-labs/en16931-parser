/**
 * einvoice-viewer.ts — Pure TypeScript parser and validator for Factur-X / ZUGFeRD
 * (UN/CEFACT CrossIndustryInvoice) and XRechnung / Peppol (UBL 2.1 Invoice/CreditNote).
 *
 * Pure Node-testable module with zero DOM, network, or `pdfjs-dist` dependencies.
 */
export type EinvoiceStandard = 'CII' | 'UBL';
export type EinvoiceDocumentKind = 'Invoice' | 'CreditNote';
export type EinvoiceErrorCode = 'EMPTY_INPUT' | 'XXE_BLOCKED' | 'INVALID_XML' | 'UNSUPPORTED_SCHEMA';
export interface EinvoiceAddress {
    readonly street: string;
    readonly additionalStreet: string;
    readonly postalCode: string;
    readonly city: string;
    readonly country: string;
}
export interface EinvoiceParty {
    readonly name: string;
    readonly vatId: string;
    readonly address: EinvoiceAddress;
}
export interface EinvoicePaymentInfo {
    readonly iban: string;
    readonly ibanFormatted: string;
    readonly ibanValid: boolean | null;
    readonly bic: string;
    readonly paymentReference: string;
}
export interface EinvoiceLineItem {
    readonly id: string;
    readonly name: string;
    readonly qty: number;
    readonly unitCode: string;
    readonly unitPrice: number;
    readonly lineTotal: number;
    readonly vatRate: number | null;
}
export interface EinvoiceTotals {
    readonly lineTotalAmount: number;
    readonly allowanceTotal: number;
    readonly chargeTotal: number;
    readonly taxBasis: number;
    readonly taxTotal: number;
    readonly grandTotal: number;
    readonly duePayable: number;
}
export interface EinvoiceArithmeticCheck {
    readonly hasLines: boolean;
    readonly linesSum: number;
    readonly expectedTaxBasis: number;
    readonly taxBasisDelta: number;
    readonly linesMatchTaxBasis: boolean;
    readonly expectedGrandTotal: number;
    readonly grandTotalDelta: number;
    readonly taxPlusBasisMatchGrandTotal: boolean;
    readonly passed: boolean;
}
export interface ParsedEinvoice {
    readonly standard: EinvoiceStandard;
    readonly documentKind: EinvoiceDocumentKind;
    readonly typeCode: string;
    readonly profileGuid: string;
    readonly profileLabel: string;
    readonly invoiceNumber: string;
    readonly issueDate: string;
    readonly dueDate: string;
    readonly currency: string;
    readonly seller: EinvoiceParty;
    readonly buyer: EinvoiceParty;
    readonly payment: EinvoicePaymentInfo;
    readonly lines: readonly EinvoiceLineItem[];
    readonly totals: EinvoiceTotals;
    readonly arithmeticCheck: EinvoiceArithmeticCheck;
}
export type EinvoiceParseResult = {
    readonly ok: true;
    readonly invoice: ParsedEinvoice;
    readonly formattedXml: string;
} | {
    readonly ok: false;
    readonly errorCode: EinvoiceErrorCode;
    readonly reason: string;
};
export interface PdfAttachmentEntry {
    readonly filename?: string;
    readonly content?: Uint8Array | null;
}
export type PdfAttachmentCollection = ReadonlyMap<string, PdfAttachmentEntry> | Readonly<Record<string, PdfAttachmentEntry>>;
/** Normalizes CII `YYYYMMDD` or ISO `YYYY-MM-DD` date strings to `YYYY-MM-DD`. */
export declare function normalizeEinvoiceDate(raw: string): string;
/** Formats an IBAN into 4-character groups for display. */
export declare function formatIbanDisplay(rawIban: string): string;
/**
 * Parses a UN/CEFACT CrossIndustryInvoice (Factur-X / ZUGFeRD) or UBL 2.1
 * Invoice/CreditNote (XRechnung / Peppol) XML document into a structured summary.
 */
export declare function parseEinvoiceXml(rawXml: string): EinvoiceParseResult;
/** Decodes raw UTF-8 XML bytes (stripping a leading BOM if present). */
export declare function decodeEmbeddedXmlBytes(bytes: Uint8Array): string;
/**
 * Selects the preferred `.xml` attachment descriptor from either a `Map`
 * (`pdfjs-dist` v5+) or a plain object map without decoding content yet.
 */
export declare function selectEmbeddedXmlAttachmentCandidate(attachments: PdfAttachmentCollection | null | undefined): {
    readonly key: string;
    readonly filename: string;
    readonly content: Uint8Array | null;
} | null;
/**
 * Selects and decodes the embedded e-invoice XML attachment from a PDF's
 * attachment map when bytes are inline, preferring Factur-X / ZUGFeRD / XRechnung names.
 */
export declare function pickEmbeddedEinvoiceXmlAttachment(attachments: PdfAttachmentCollection | null | undefined): {
    readonly filename: string;
    readonly xml: string;
} | null;
/**
 * Collects a readable text snippet from PDF page text-content items when a PDF
 * carries no embedded Factur-X / ZUGFeRD XML attachment.
 */
export declare function extractPdfTextSnippet(items: readonly unknown[], maxLength?: number): string;
/** Exports extracted e-invoice line items and metadata as RFC 4180 CSV. */
export declare function einvoiceLinesToCsv(invoice: ParsedEinvoice, includeBom?: boolean): string;
/** Serializes a parsed e-invoice into formatted JSON. */
export declare function einvoiceToJson(invoice: ParsedEinvoice): string;
/** Built-in Factur-X EN 16931 (UN/CEFACT CII) sample payload (urn: URIs only). */
export declare const SAMPLE_FACTURX_CII_XML: string;
/** Built-in UBL 2.1 XRechnung sample payload (urn: URIs only). */
export declare const SAMPLE_UBL_XRECHNUNG_XML: string;
