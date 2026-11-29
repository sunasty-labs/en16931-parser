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
export declare const SAMPLE_FACTURX_CII_XML = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<rsm:CrossIndustryInvoice xmlns:rsm=\"urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100\" xmlns:ram=\"urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100\" xmlns:udt=\"urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100\">\n  <rsm:ExchangedDocumentContext>\n    <ram:GuidelineSpecifiedDocumentContextParameter>\n      <ram:ID>urn:cen.eu:en16931:2017</ram:ID>\n    </ram:GuidelineSpecifiedDocumentContextParameter>\n  </rsm:ExchangedDocumentContext>\n  <rsm:ExchangedDocument>\n    <ram:ID>FX-2026-0142</ram:ID>\n    <ram:TypeCode>380</ram:TypeCode>\n    <ram:IssueDateTime>\n      <udt:DateTimeString format=\"102\">20260315</udt:DateTimeString>\n    </ram:IssueDateTime>\n  </rsm:ExchangedDocument>\n  <rsm:SupplyChainTradeTransaction>\n    <ram:IncludedSupplyChainTradeLineItem>\n      <ram:AssociatedDocumentLineDocument>\n        <ram:LineID>1</ram:LineID>\n      </ram:AssociatedDocumentLineDocument>\n      <ram:SpecifiedTradeProduct>\n        <ram:Name>Accounting Audit Advisory (Hours)</ram:Name>\n      </ram:SpecifiedTradeProduct>\n      <ram:SpecifiedLineTradeAgreement>\n        <ram:NetPriceProductTradePrice>\n          <ram:ChargeAmount>180.00</ram:ChargeAmount>\n        </ram:NetPriceProductTradePrice>\n      </ram:SpecifiedLineTradeAgreement>\n      <ram:SpecifiedLineTradeDelivery>\n        <ram:BilledQuantity unitCode=\"HUR\">8</ram:BilledQuantity>\n      </ram:SpecifiedLineTradeDelivery>\n      <ram:SpecifiedLineTradeSettlement>\n        <ram:ApplicableTradeTax>\n          <ram:TypeCode>VAT</ram:TypeCode>\n          <ram:CategoryCode>S</ram:CategoryCode>\n          <ram:RateApplicablePercent>20.00</ram:RateApplicablePercent>\n        </ram:ApplicableTradeTax>\n        <ram:SpecifiedTradeSettlementLineMonetarySummation>\n          <ram:LineTotalAmount>1440.00</ram:LineTotalAmount>\n        </ram:SpecifiedTradeSettlementLineMonetarySummation>\n      </ram:SpecifiedLineTradeSettlement>\n    </ram:IncludedSupplyChainTradeLineItem>\n    <ram:IncludedSupplyChainTradeLineItem>\n      <ram:AssociatedDocumentLineDocument>\n        <ram:LineID>2</ram:LineID>\n      </ram:AssociatedDocumentLineDocument>\n      <ram:SpecifiedTradeProduct>\n        <ram:Name>Annual Compliance Archive License</ram:Name>\n      </ram:SpecifiedTradeProduct>\n      <ram:SpecifiedLineTradeAgreement>\n        <ram:NetPriceProductTradePrice>\n          <ram:ChargeAmount>360.00</ram:ChargeAmount>\n        </ram:NetPriceProductTradePrice>\n      </ram:SpecifiedLineTradeAgreement>\n      <ram:SpecifiedLineTradeDelivery>\n        <ram:BilledQuantity unitCode=\"C62\">1</ram:BilledQuantity>\n      </ram:SpecifiedLineTradeDelivery>\n      <ram:SpecifiedLineTradeSettlement>\n        <ram:ApplicableTradeTax>\n          <ram:TypeCode>VAT</ram:TypeCode>\n          <ram:CategoryCode>S</ram:CategoryCode>\n          <ram:RateApplicablePercent>20.00</ram:RateApplicablePercent>\n        </ram:ApplicableTradeTax>\n        <ram:SpecifiedTradeSettlementLineMonetarySummation>\n          <ram:LineTotalAmount>360.00</ram:LineTotalAmount>\n        </ram:SpecifiedTradeSettlementLineMonetarySummation>\n      </ram:SpecifiedLineTradeSettlement>\n    </ram:IncludedSupplyChainTradeLineItem>\n    <ram:ApplicableHeaderTradeAgreement>\n      <ram:SellerTradeParty>\n        <ram:Name>Atelier Fiscal Lyon SAS</ram:Name>\n        <ram:PostalTradeAddress>\n          <ram:PostcodeCode>69002</ram:PostcodeCode>\n          <ram:LineOne>18 Rue de la Republique</ram:LineOne>\n          <ram:CityName>Lyon</ram:CityName>\n          <ram:CountryID>FR</ram:CountryID>\n        </ram:PostalTradeAddress>\n        <ram:SpecifiedTaxRegistration>\n          <ram:ID schemeID=\"VA\">FR40303265045</ram:ID>\n        </ram:SpecifiedTaxRegistration>\n      </ram:SellerTradeParty>\n      <ram:BuyerTradeParty>\n        <ram:Name>Nordic Logistics GmbH</ram:Name>\n        <ram:PostalTradeAddress>\n          <ram:PostcodeCode>20457</ram:PostcodeCode>\n          <ram:LineOne>Am Sandtorkai 72</ram:LineOne>\n          <ram:CityName>Hamburg</ram:CityName>\n          <ram:CountryID>DE</ram:CountryID>\n        </ram:PostalTradeAddress>\n        <ram:SpecifiedTaxRegistration>\n          <ram:ID schemeID=\"VA\">DE123456789</ram:ID>\n        </ram:SpecifiedTaxRegistration>\n      </ram:BuyerTradeParty>\n    </ram:ApplicableHeaderTradeAgreement>\n    <ram:ApplicableHeaderTradeSettlement>\n      <ram:PaymentReference>FX-2026-0142</ram:PaymentReference>\n      <ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>\n      <ram:SpecifiedTradeSettlementPaymentMeans>\n        <ram:TypeCode>58</ram:TypeCode>\n        <ram:PayeePartyCreditorFinancialAccount>\n          <ram:IBANID>FR7630006000011234567890189</ram:IBANID>\n        </ram:PayeePartyCreditorFinancialAccount>\n        <ram:PayeeSpecifiedCreditorFinancialInstitution>\n          <ram:BICID>AGRIFRPP</ram:BICID>\n        </ram:PayeeSpecifiedCreditorFinancialInstitution>\n      </ram:SpecifiedTradeSettlementPaymentMeans>\n      <ram:SpecifiedTradePaymentTerms>\n        <ram:DueDateDateTime>\n          <udt:DateTimeString format=\"102\">20260414</udt:DateTimeString>\n        </ram:DueDateDateTime>\n      </ram:SpecifiedTradePaymentTerms>\n      <ram:SpecifiedTradeSettlementHeaderMonetarySummation>\n        <ram:LineTotalAmount>1800.00</ram:LineTotalAmount>\n        <ram:TaxBasisTotalAmount>1800.00</ram:TaxBasisTotalAmount>\n        <ram:TaxTotalAmount currencyID=\"EUR\">360.00</ram:TaxTotalAmount>\n        <ram:GrandTotalAmount>2160.00</ram:GrandTotalAmount>\n        <ram:DuePayableAmount>2160.00</ram:DuePayableAmount>\n      </ram:SpecifiedTradeSettlementHeaderMonetarySummation>\n    </ram:ApplicableHeaderTradeSettlement>\n  </rsm:SupplyChainTradeTransaction>\n</rsm:CrossIndustryInvoice>";
/** Built-in UBL 2.1 XRechnung sample payload (urn: URIs only). */
export declare const SAMPLE_UBL_XRECHNUNG_XML = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<ubl:Invoice xmlns:ubl=\"urn:oasis:names:specification:ubl:schema:xsd:Invoice-2\" xmlns:cac=\"urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2\" xmlns:cbc=\"urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2\">\n  <cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0</cbc:CustomizationID>\n  <cbc:ProfileID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</cbc:ProfileID>\n  <cbc:ID>XR-2026-8804</cbc:ID>\n  <cbc:IssueDate>2026-03-20</cbc:IssueDate>\n  <cbc:DueDate>2026-04-19</cbc:DueDate>\n  <cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>\n  <cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>\n  <cac:AccountingSupplierParty>\n    <cac:Party>\n      <cac:PostalAddress>\n        <cbc:StreetName>Friedrichstrasse 114</cbc:StreetName>\n        <cbc:CityName>Berlin</cbc:CityName>\n        <cbc:PostalZone>10117</cbc:PostalZone>\n        <cac:Country>\n          <cbc:IdentificationCode>DE</cbc:IdentificationCode>\n        </cac:Country>\n      </cac:PostalAddress>\n      <cac:PartyTaxScheme>\n        <cbc:CompanyID>DE298765432</cbc:CompanyID>\n      </cac:PartyTaxScheme>\n      <cac:PartyLegalEntity>\n        <cbc:RegistrationName>RheinWerk Software GmbH</cbc:RegistrationName>\n      </cac:PartyLegalEntity>\n    </cac:Party>\n  </cac:AccountingSupplierParty>\n  <cac:AccountingCustomerParty>\n    <cac:Party>\n      <cac:PostalAddress>\n        <cbc:StreetName>Bahnhofplatz 4</cbc:StreetName>\n        <cbc:CityName>Munich</cbc:CityName>\n        <cbc:PostalZone>80335</cbc:PostalZone>\n        <cac:Country>\n          <cbc:IdentificationCode>DE</cbc:IdentificationCode>\n        </cac:Country>\n      </cac:PostalAddress>\n      <cac:PartyTaxScheme>\n        <cbc:CompanyID>DE198765431</cbc:CompanyID>\n      </cac:PartyTaxScheme>\n      <cac:PartyLegalEntity>\n        <cbc:RegistrationName>Bavaria Cloud AG</cbc:RegistrationName>\n      </cac:PartyLegalEntity>\n    </cac:Party>\n  </cac:AccountingCustomerParty>\n  <cac:PaymentMeans>\n    <cbc:PaymentID>XR-2026-8804</cbc:PaymentID>\n    <cac:PayeeFinancialAccount>\n      <cbc:ID>DE89370400440532013000</cbc:ID>\n      <cac:FinancialInstitutionBranch>\n        <cbc:ID>COBADEFFXXX</cbc:ID>\n      </cac:FinancialInstitutionBranch>\n    </cac:PayeeFinancialAccount>\n  </cac:PaymentMeans>\n  <cac:TaxTotal>\n    <cbc:TaxAmount currencyID=\"EUR\">228.00</cbc:TaxAmount>\n  </cac:TaxTotal>\n  <cac:LegalMonetaryTotal>\n    <cbc:LineExtensionAmount currencyID=\"EUR\">1200.00</cbc:LineExtensionAmount>\n    <cbc:TaxExclusiveAmount currencyID=\"EUR\">1200.00</cbc:TaxExclusiveAmount>\n    <cbc:TaxInclusiveAmount currencyID=\"EUR\">1428.00</cbc:TaxInclusiveAmount>\n    <cbc:PayableAmount currencyID=\"EUR\">1428.00</cbc:PayableAmount>\n  </cac:LegalMonetaryTotal>\n  <cac:InvoiceLine>\n    <cbc:ID>10</cbc:ID>\n    <cbc:InvoicedQuantity unitCode=\"MON\">3</cbc:InvoicedQuantity>\n    <cbc:LineExtensionAmount currencyID=\"EUR\">900.00</cbc:LineExtensionAmount>\n    <cac:Item>\n      <cbc:Name>Managed Hosting Cluster</cbc:Name>\n      <cac:ClassifiedTaxCategory>\n        <cbc:Percent>19</cbc:Percent>\n      </cac:ClassifiedTaxCategory>\n    </cac:Item>\n    <cac:Price>\n      <cbc:PriceAmount currencyID=\"EUR\">300.00</cbc:PriceAmount>\n    </cac:Price>\n  </cac:InvoiceLine>\n  <cac:InvoiceLine>\n    <cbc:ID>20</cbc:ID>\n    <cbc:InvoicedQuantity unitCode=\"HUR\">2</cbc:InvoicedQuantity>\n    <cbc:LineExtensionAmount currencyID=\"EUR\">300.00</cbc:LineExtensionAmount>\n    <cac:Item>\n      <cbc:Name>Security Onboarding Workshop</cbc:Name>\n      <cac:ClassifiedTaxCategory>\n        <cbc:Percent>19</cbc:Percent>\n      </cac:ClassifiedTaxCategory>\n    </cac:Item>\n    <cac:Price>\n      <cbc:PriceAmount currencyID=\"EUR\">150.00</cbc:PriceAmount>\n    </cac:Price>\n  </cac:InvoiceLine>\n</ubl:Invoice>";
