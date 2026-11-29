/**
 * einvoice-viewer.ts — Pure TypeScript parser and validator for Factur-X / ZUGFeRD
 * (UN/CEFACT CrossIndustryInvoice) and XRechnung / Peppol (UBL 2.1 Invoice/CreditNote).
 *
 * Pure Node-testable module with zero DOM, network, or `pdfjs-dist` dependencies.
 */
import { toCsv } from './internal/csv.js';
import { isValidIbanMod97 } from './internal/pii-patterns.js';
import { findAllByLocalName, findFirstByLocalName, formatXml, getNodeAttr, getNodeText, inspectXmlDocument, localTagName, } from './internal/xml-inspect.js';
const ARITHMETIC_TOLERANCE = 0.02;
const PREFERRED_ATTACHMENT_NAMES = [
    'factur-x.xml',
    'zugferd-invoice.xml',
    'xrechnung.xml',
];
const EMPTY_NODE = {
    id: '',
    tag: '',
    xpath: '',
    depth: 0,
    attributes: [],
    text: '',
    cdata: [],
    children: [],
};
function findChildOrFallback(node, localName) {
    return node ? (findFirstByLocalName(node, localName, false) ?? EMPTY_NODE) : EMPTY_NODE;
}
function extractCiiDateTime(parent, containerTag) {
    const container = findFirstByLocalName(parent, containerTag, false);
    if (!container)
        return '';
    return normalizeEinvoiceDate(firstText(container, 'DateTimeString') || getNodeText(container));
}
function round2(value) {
    return Math.round((value + Number.EPSILON) * 100) / 100;
}
function parseNumericText(raw, fallback = 0) {
    const normalized = raw.trim().replace(/\s+/g, '').replace(',', '.');
    if (!normalized)
        return fallback;
    const num = Number(normalized);
    return Number.isFinite(num) ? num : fallback;
}
function parseOptionalNumericText(raw) {
    const normalized = raw.trim().replace(/\s+/g, '').replace(',', '.');
    if (!normalized)
        return null;
    const num = Number(normalized);
    return Number.isFinite(num) ? num : null;
}
function findDirectChild(node, targetLocal) {
    const needle = targetLocal.toLowerCase();
    for (const child of node.children) {
        if (localTagName(child.tag).toLowerCase() === needle)
            return child;
    }
    return null;
}
function firstText(node, localName) {
    return getNodeText(findFirstByLocalName(node, localName, false));
}
function directChildText(node, localName) {
    return node ? getNodeText(findDirectChild(node, localName)) : '';
}
/** Normalizes CII `YYYYMMDD` or ISO `YYYY-MM-DD` date strings to `YYYY-MM-DD`. */
export function normalizeEinvoiceDate(raw) {
    const clean = raw.trim();
    if (/^\d{8}$/.test(clean)) {
        return `${clean.slice(0, 4)}-${clean.slice(4, 6)}-${clean.slice(6, 8)}`;
    }
    const isoMatch = clean.match(/^(\d{4}-\d{2}-\d{2})/);
    return isoMatch ? isoMatch[1] : clean;
}
/** Formats an IBAN into 4-character groups for display. */
export function formatIbanDisplay(rawIban) {
    const compact = rawIban.replace(/[\s-]+/g, '').toUpperCase();
    if (!compact)
        return '';
    return compact.replace(/(.{4})(?=.)/g, '$1 ');
}
function buildPaymentInfo(rawIban, bic, paymentReference) {
    const iban = rawIban.replace(/[\s-]+/g, '').toUpperCase();
    return {
        iban,
        ibanFormatted: formatIbanDisplay(iban),
        ibanValid: iban ? isValidIbanMod97(iban) : null,
        bic: bic.trim().toUpperCase(),
        paymentReference: paymentReference.trim(),
    };
}
const formatEn16931Label = (std) => std === 'CII' ? 'Factur-X / EN 16931' : 'EN 16931 (UBL 2.1)';
const PROFILE_RULES = [
    { tokens: ['xrechnung'], label: 'XRechnung' },
    { tokens: ['peppol'], label: 'Peppol BIS Billing 3.0' },
    { tokens: ['extended'], label: 'Factur-X / ZUGFeRD Extended' },
    { tokens: ['comfort', 'en16931'], label: formatEn16931Label },
    { tokens: ['basicwl'], label: 'Factur-X Basic WL' },
    { tokens: ['basic'], label: 'Factur-X Basic' },
    { tokens: ['minimum'], label: 'Factur-X Minimum' },
];
function classifyProfileLabel(guid, standard) {
    const lower = guid.toLowerCase();
    for (const rule of PROFILE_RULES) {
        if (rule.tokens.some((tok) => lower.includes(tok))) {
            return typeof rule.label === 'function' ? rule.label(standard) : rule.label;
        }
    }
    return guid || (standard === 'CII' ? 'UN/CEFACT CII' : 'UBL 2.1');
}
function computeArithmeticCheck(lines, totals) {
    const hasLines = lines.length > 0;
    const linesSum = round2(lines.reduce((acc, item) => acc + item.lineTotal, 0));
    const expectedTaxBasis = round2(linesSum - totals.allowanceTotal + totals.chargeTotal);
    const taxBasisDelta = round2(expectedTaxBasis - totals.taxBasis);
    const linesMatchTaxBasis = !hasLines || Math.abs(taxBasisDelta) <= ARITHMETIC_TOLERANCE;
    const expectedGrandTotal = round2(totals.taxBasis + totals.taxTotal);
    const grandTotalDelta = round2(expectedGrandTotal - totals.grandTotal);
    const taxPlusBasisMatchGrandTotal = Math.abs(grandTotalDelta) <= ARITHMETIC_TOLERANCE;
    return {
        hasLines,
        linesSum,
        expectedTaxBasis,
        taxBasisDelta,
        linesMatchTaxBasis,
        expectedGrandTotal,
        grandTotalDelta,
        taxPlusBasisMatchGrandTotal,
        passed: linesMatchTaxBasis && taxPlusBasisMatchGrandTotal,
    };
}
function extractCiiVatId(partyNode) {
    const taxRegs = findAllByLocalName(partyNode, 'SpecifiedTaxRegistration', false);
    for (const reg of taxRegs) {
        const idNode = findFirstByLocalName(reg, 'ID', false);
        if (getNodeAttr(idNode, 'schemeID').toUpperCase() === 'VA') {
            return getNodeText(idNode);
        }
    }
    return taxRegs.length > 0 ? firstText(taxRegs[0], 'ID') : '';
}
function extractCiiParty(partyNode) {
    const safeParty = partyNode ?? EMPTY_NODE;
    const addr = findChildOrFallback(safeParty, 'PostalTradeAddress');
    return {
        name: firstText(safeParty, 'Name'),
        vatId: extractCiiVatId(safeParty),
        address: {
            street: firstText(addr, 'LineOne'),
            additionalStreet: firstText(addr, 'LineTwo'),
            postalCode: firstText(addr, 'PostcodeCode'),
            city: firstText(addr, 'CityName'),
            country: firstText(addr, 'CountryID'),
        },
    };
}
function extractCiiLine(lineNode, index) {
    const id = firstText(lineNode, 'LineID') || String(index + 1);
    const product = findChildOrFallback(lineNode, 'SpecifiedTradeProduct');
    const delivery = findChildOrFallback(lineNode, 'SpecifiedLineTradeDelivery');
    const qtyNode = findFirstByLocalName(delivery, 'BilledQuantity', false);
    const agreement = findChildOrFallback(lineNode, 'SpecifiedLineTradeAgreement');
    const netPriceNode = findChildOrFallback(agreement, 'NetPriceProductTradePrice');
    const grossPriceNode = findChildOrFallback(agreement, 'GrossPriceProductTradePrice');
    const unitPriceRaw = firstText(netPriceNode, 'ChargeAmount') || firstText(grossPriceNode, 'ChargeAmount');
    const settlement = findChildOrFallback(lineNode, 'SpecifiedLineTradeSettlement');
    return {
        id,
        name: firstText(product, 'Name'),
        qty: parseNumericText(getNodeText(qtyNode), 0),
        unitCode: getNodeAttr(qtyNode, 'unitCode'),
        unitPrice: parseNumericText(unitPriceRaw, 0),
        lineTotal: parseNumericText(firstText(settlement, 'LineTotalAmount'), 0),
        vatRate: parseOptionalNumericText(firstText(settlement, 'RateApplicablePercent')),
    };
}
function extractCiiTotals(settlement) {
    const sum = findChildOrFallback(settlement, 'SpecifiedTradeSettlementHeaderMonetarySummation');
    const lineTotalAmount = parseNumericText(firstText(sum, 'LineTotalAmount'), 0);
    const taxBasisRaw = firstText(sum, 'TaxBasisTotalAmount');
    const taxBasis = taxBasisRaw ? parseNumericText(taxBasisRaw, lineTotalAmount) : lineTotalAmount;
    const taxTotal = parseNumericText(firstText(sum, 'TaxTotalAmount'), 0);
    const grandTotal = parseNumericText(firstText(sum, 'GrandTotalAmount'), 0);
    const duePayableRaw = firstText(sum, 'DuePayableAmount');
    return {
        lineTotalAmount,
        allowanceTotal: parseNumericText(firstText(sum, 'AllowanceTotalAmount'), 0),
        chargeTotal: parseNumericText(firstText(sum, 'ChargeTotalAmount'), 0),
        taxBasis,
        taxTotal,
        grandTotal,
        duePayable: duePayableRaw ? parseNumericText(duePayableRaw, grandTotal) : grandTotal,
    };
}
function parseCiiDocument(root) {
    const docContext = findChildOrFallback(root, 'ExchangedDocumentContext');
    const profileGuid = firstText(docContext, 'ID');
    const exchangedDoc = findChildOrFallback(root, 'ExchangedDocument');
    const typeCode = firstText(exchangedDoc, 'TypeCode') || '380';
    const transaction = findChildOrFallback(root, 'SupplyChainTradeTransaction');
    const agreement = findChildOrFallback(transaction, 'ApplicableHeaderTradeAgreement');
    const settlement = findChildOrFallback(transaction, 'ApplicableHeaderTradeSettlement');
    const paymentMeans = findChildOrFallback(settlement, 'SpecifiedTradeSettlementPaymentMeans');
    const account = findChildOrFallback(paymentMeans, 'PayeePartyCreditorFinancialAccount');
    const bicNode = findChildOrFallback(paymentMeans, 'PayeeSpecifiedCreditorFinancialInstitution');
    const terms = findChildOrFallback(settlement, 'SpecifiedTradePaymentTerms');
    const lines = findAllByLocalName(transaction, 'IncludedSupplyChainTradeLineItem', false).map(extractCiiLine);
    const totals = extractCiiTotals(settlement);
    return {
        standard: 'CII',
        documentKind: typeCode === '381' ? 'CreditNote' : 'Invoice',
        typeCode,
        profileGuid,
        profileLabel: classifyProfileLabel(profileGuid, 'CII'),
        invoiceNumber: directChildText(exchangedDoc, 'ID') || firstText(exchangedDoc, 'ID'),
        issueDate: extractCiiDateTime(exchangedDoc, 'IssueDateTime'),
        dueDate: extractCiiDateTime(terms, 'DueDateDateTime'),
        currency: firstText(settlement, 'InvoiceCurrencyCode'),
        seller: extractCiiParty(findFirstByLocalName(agreement, 'SellerTradeParty', false)),
        buyer: extractCiiParty(findFirstByLocalName(agreement, 'BuyerTradeParty', false)),
        payment: buildPaymentInfo(firstText(account, 'IBANID') || firstText(account, 'ProprietaryID'), firstText(bicNode, 'BICID'), firstText(settlement, 'PaymentReference')),
        lines,
        totals,
        arithmeticCheck: computeArithmeticCheck(lines, totals),
    };
}
function extractUblParty(container) {
    const party = findChildOrFallback(container, 'Party');
    const legalEntity = findChildOrFallback(party, 'PartyLegalEntity');
    const partyName = findChildOrFallback(party, 'PartyName');
    const taxScheme = findChildOrFallback(party, 'PartyTaxScheme');
    const addr = findChildOrFallback(party, 'PostalAddress');
    const countryNode = findChildOrFallback(addr, 'Country');
    return {
        name: firstText(legalEntity, 'RegistrationName') || firstText(partyName, 'Name'),
        vatId: firstText(taxScheme, 'CompanyID'),
        address: {
            street: firstText(addr, 'StreetName'),
            additionalStreet: firstText(addr, 'AdditionalStreetName'),
            postalCode: firstText(addr, 'PostalZone'),
            city: firstText(addr, 'CityName'),
            country: firstText(countryNode, 'IdentificationCode'),
        },
    };
}
function extractUblLine(lineNode, index, isCreditNote) {
    const qtyTag = isCreditNote ? 'CreditedQuantity' : 'InvoicedQuantity';
    const qtyNode = findDirectChild(lineNode, qtyTag);
    const itemNode = findChildOrFallback(lineNode, 'Item');
    const priceNode = findDirectChild(lineNode, 'Price');
    const taxCat = findChildOrFallback(itemNode, 'ClassifiedTaxCategory');
    return {
        id: directChildText(lineNode, 'ID') || String(index + 1),
        name: directChildText(itemNode, 'Name') || firstText(itemNode, 'Description'),
        qty: parseNumericText(getNodeText(qtyNode), 0),
        unitCode: getNodeAttr(qtyNode, 'unitCode'),
        unitPrice: parseNumericText(directChildText(priceNode, 'PriceAmount'), 0),
        lineTotal: parseNumericText(directChildText(lineNode, 'LineExtensionAmount'), 0),
        vatRate: parseOptionalNumericText(firstText(taxCat, 'Percent')),
    };
}
function extractUblTotals(root) {
    const monetary = findChildOrFallback(root, 'LegalMonetaryTotal');
    const taxTotalNode = findChildOrFallback(root, 'TaxTotal');
    const lineTotalAmount = parseNumericText(directChildText(monetary, 'LineExtensionAmount'), 0);
    const taxBasisRaw = directChildText(monetary, 'TaxExclusiveAmount');
    const taxBasis = taxBasisRaw ? parseNumericText(taxBasisRaw, lineTotalAmount) : lineTotalAmount;
    const taxTotal = parseNumericText(directChildText(taxTotalNode, 'TaxAmount'), 0);
    const grandTotal = parseNumericText(directChildText(monetary, 'TaxInclusiveAmount'), 0);
    const duePayableRaw = directChildText(monetary, 'PayableAmount');
    return {
        lineTotalAmount,
        allowanceTotal: parseNumericText(directChildText(monetary, 'AllowanceTotalAmount'), 0),
        chargeTotal: parseNumericText(directChildText(monetary, 'ChargeTotalAmount'), 0),
        taxBasis,
        taxTotal,
        grandTotal,
        duePayable: duePayableRaw ? parseNumericText(duePayableRaw, grandTotal) : grandTotal,
    };
}
function parseUblDocument(root, isCreditNote) {
    const profileGuid = directChildText(root, 'CustomizationID') || directChildText(root, 'ProfileID');
    const typeCode = directChildText(root, isCreditNote ? 'CreditNoteTypeCode' : 'InvoiceTypeCode') ||
        (isCreditNote ? '381' : '380');
    const paymentMeans = findChildOrFallback(root, 'PaymentMeans');
    const account = findChildOrFallback(paymentMeans, 'PayeeFinancialAccount');
    const branch = findChildOrFallback(account, 'FinancialInstitutionBranch');
    const lineTag = isCreditNote ? 'CreditNoteLine' : 'InvoiceLine';
    const lines = findAllByLocalName(root, lineTag, false).map((n, i) => extractUblLine(n, i, isCreditNote));
    const totals = extractUblTotals(root);
    return {
        standard: 'UBL',
        documentKind: isCreditNote ? 'CreditNote' : 'Invoice',
        typeCode,
        profileGuid,
        profileLabel: classifyProfileLabel(profileGuid, 'UBL'),
        invoiceNumber: directChildText(root, 'ID'),
        issueDate: normalizeEinvoiceDate(directChildText(root, 'IssueDate')),
        dueDate: normalizeEinvoiceDate(directChildText(root, 'DueDate') || firstText(paymentMeans, 'PaymentDueDate')),
        currency: directChildText(root, 'DocumentCurrencyCode'),
        seller: extractUblParty(findDirectChild(root, 'AccountingSupplierParty')),
        buyer: extractUblParty(findDirectChild(root, 'AccountingCustomerParty')),
        payment: buildPaymentInfo(directChildText(account, 'ID'), directChildText(branch, 'ID'), directChildText(paymentMeans, 'PaymentID')),
        lines,
        totals,
        arithmeticCheck: computeArithmeticCheck(lines, totals),
    };
}
/**
 * Parses a UN/CEFACT CrossIndustryInvoice (Factur-X / ZUGFeRD) or UBL 2.1
 * Invoice/CreditNote (XRechnung / Peppol) XML document into a structured summary.
 */
export function parseEinvoiceXml(rawXml) {
    if (!rawXml.trim()) {
        return {
            ok: false,
            errorCode: 'EMPTY_INPUT',
            reason: 'Paste or upload an e-invoice XML document or Factur-X PDF.',
        };
    }
    const inspected = inspectXmlDocument(rawXml);
    if (!inspected.ok) {
        return {
            ok: false,
            errorCode: inspected.hasDoctypeOrEntity ? 'XXE_BLOCKED' : 'INVALID_XML',
            reason: inspected.reason,
        };
    }
    const rootName = localTagName(inspected.root.tag).toLowerCase();
    let invoice = null;
    if (rootName === 'crossindustryinvoice') {
        invoice = parseCiiDocument(inspected.root);
    }
    else if (rootName === 'invoice' || rootName === 'creditnote') {
        invoice = parseUblDocument(inspected.root, rootName === 'creditnote');
    }
    if (!invoice) {
        return {
            ok: false,
            errorCode: 'UNSUPPORTED_SCHEMA',
            reason: `Unsupported XML root "${inspected.root.tag}". Expected CrossIndustryInvoice (Factur-X/ZUGFeRD) or UBL Invoice/CreditNote.`,
        };
    }
    const formatted = formatXml(inspected.cleanedXml, { indent: '2', preserveDeclaration: true });
    /* v8 ignore next -- @preserve formatXml validates the same XML just accepted by inspectXmlDocument */
    const formattedXml = formatted.ok ? formatted.output : inspected.cleanedXml;
    return {
        ok: true,
        invoice,
        formattedXml,
    };
}
/** Decodes raw UTF-8 XML bytes (stripping a leading BOM if present). */
export function decodeEmbeddedXmlBytes(bytes) {
    return new TextDecoder('utf-8').decode(bytes).replace(/^\uFEFF/, '');
}
/**
 * Selects the preferred `.xml` attachment descriptor from either a `Map`
 * (`pdfjs-dist` v5+) or a plain object map without decoding content yet.
 */
export function selectEmbeddedXmlAttachmentCandidate(attachments) {
    if (!attachments)
        return null;
    const pairs = attachments instanceof Map ? Array.from(attachments.entries()) : Object.entries(attachments);
    const xmlEntries = pairs
        .map(([key, item]) => ({
        key,
        filename: (item.filename || key).trim(),
        content: item.content ?? null,
    }))
        .filter((entry) => entry.filename.toLowerCase().endsWith('.xml'));
    if (xmlEntries.length === 0)
        return null;
    return (xmlEntries.find((entry) => PREFERRED_ATTACHMENT_NAMES.includes(entry.filename.toLowerCase())) ??
        xmlEntries[0]);
}
/**
 * Selects and decodes the embedded e-invoice XML attachment from a PDF's
 * attachment map when bytes are inline, preferring Factur-X / ZUGFeRD / XRechnung names.
 */
export function pickEmbeddedEinvoiceXmlAttachment(attachments) {
    const picked = selectEmbeddedXmlAttachmentCandidate(attachments);
    if (!picked || !picked.content)
        return null;
    return { filename: picked.filename, xml: decodeEmbeddedXmlBytes(picked.content) };
}
/**
 * Collects a readable text snippet from PDF page text-content items when a PDF
 * carries no embedded Factur-X / ZUGFeRD XML attachment.
 */
export function extractPdfTextSnippet(items, maxLength = 420) {
    const parts = [];
    for (const item of items) {
        if (item && typeof item === 'object' && 'str' in item) {
            const str = String(item.str ?? '').trim();
            if (str)
                parts.push(str);
        }
    }
    const joined = parts.join(' ').replace(/\s+/g, ' ').trim();
    if (joined.length <= maxLength)
        return joined;
    return `${joined.slice(0, Math.max(0, maxLength - 3)).trim()}...`;
}
/** Exports extracted e-invoice line items and metadata as RFC 4180 CSV. */
export function einvoiceLinesToCsv(invoice, includeBom = false) {
    const header = [
        'invoice_number',
        'issue_date',
        'currency',
        'line_id',
        'item_name',
        'quantity',
        'unit_code',
        'unit_price',
        'vat_rate_percent',
        'line_total',
    ];
    const rows = invoice.lines.map((line) => [
        invoice.invoiceNumber,
        invoice.issueDate,
        invoice.currency,
        line.id,
        line.name,
        line.qty,
        line.unitCode,
        line.unitPrice.toFixed(2),
        line.vatRate === null ? '' : String(line.vatRate),
        line.lineTotal.toFixed(2),
    ]);
    const csv = toCsv([header, ...rows]);
    return includeBom ? `\uFEFF${csv}` : csv;
}
/** Serializes a parsed e-invoice into formatted JSON. */
export function einvoiceToJson(invoice) {
    return JSON.stringify(invoice, null, 2);
}
/** Built-in Factur-X EN 16931 (UN/CEFACT CII) sample payload (urn: URIs only). */
export const SAMPLE_FACTURX_CII_XML = `<?xml version="1.0" encoding="UTF-8"?>
<rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100" xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100" xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100">
  <rsm:ExchangedDocumentContext>
    <ram:GuidelineSpecifiedDocumentContextParameter>
      <ram:ID>urn:cen.eu:en16931:2017</ram:ID>
    </ram:GuidelineSpecifiedDocumentContextParameter>
  </rsm:ExchangedDocumentContext>
  <rsm:ExchangedDocument>
    <ram:ID>FX-2026-0142</ram:ID>
    <ram:TypeCode>380</ram:TypeCode>
    <ram:IssueDateTime>
      <udt:DateTimeString format="102">20260315</udt:DateTimeString>
    </ram:IssueDateTime>
  </rsm:ExchangedDocument>
  <rsm:SupplyChainTradeTransaction>
    <ram:IncludedSupplyChainTradeLineItem>
      <ram:AssociatedDocumentLineDocument>
        <ram:LineID>1</ram:LineID>
      </ram:AssociatedDocumentLineDocument>
      <ram:SpecifiedTradeProduct>
        <ram:Name>Accounting Audit Advisory (Hours)</ram:Name>
      </ram:SpecifiedTradeProduct>
      <ram:SpecifiedLineTradeAgreement>
        <ram:NetPriceProductTradePrice>
          <ram:ChargeAmount>180.00</ram:ChargeAmount>
        </ram:NetPriceProductTradePrice>
      </ram:SpecifiedLineTradeAgreement>
      <ram:SpecifiedLineTradeDelivery>
        <ram:BilledQuantity unitCode="HUR">8</ram:BilledQuantity>
      </ram:SpecifiedLineTradeDelivery>
      <ram:SpecifiedLineTradeSettlement>
        <ram:ApplicableTradeTax>
          <ram:TypeCode>VAT</ram:TypeCode>
          <ram:CategoryCode>S</ram:CategoryCode>
          <ram:RateApplicablePercent>20.00</ram:RateApplicablePercent>
        </ram:ApplicableTradeTax>
        <ram:SpecifiedTradeSettlementLineMonetarySummation>
          <ram:LineTotalAmount>1440.00</ram:LineTotalAmount>
        </ram:SpecifiedTradeSettlementLineMonetarySummation>
      </ram:SpecifiedLineTradeSettlement>
    </ram:IncludedSupplyChainTradeLineItem>
    <ram:IncludedSupplyChainTradeLineItem>
      <ram:AssociatedDocumentLineDocument>
        <ram:LineID>2</ram:LineID>
      </ram:AssociatedDocumentLineDocument>
      <ram:SpecifiedTradeProduct>
        <ram:Name>Annual Compliance Archive License</ram:Name>
      </ram:SpecifiedTradeProduct>
      <ram:SpecifiedLineTradeAgreement>
        <ram:NetPriceProductTradePrice>
          <ram:ChargeAmount>360.00</ram:ChargeAmount>
        </ram:NetPriceProductTradePrice>
      </ram:SpecifiedLineTradeAgreement>
      <ram:SpecifiedLineTradeDelivery>
        <ram:BilledQuantity unitCode="C62">1</ram:BilledQuantity>
      </ram:SpecifiedLineTradeDelivery>
      <ram:SpecifiedLineTradeSettlement>
        <ram:ApplicableTradeTax>
          <ram:TypeCode>VAT</ram:TypeCode>
          <ram:CategoryCode>S</ram:CategoryCode>
          <ram:RateApplicablePercent>20.00</ram:RateApplicablePercent>
        </ram:ApplicableTradeTax>
        <ram:SpecifiedTradeSettlementLineMonetarySummation>
          <ram:LineTotalAmount>360.00</ram:LineTotalAmount>
        </ram:SpecifiedTradeSettlementLineMonetarySummation>
      </ram:SpecifiedLineTradeSettlement>
    </ram:IncludedSupplyChainTradeLineItem>
    <ram:ApplicableHeaderTradeAgreement>
      <ram:SellerTradeParty>
        <ram:Name>Atelier Fiscal Lyon SAS</ram:Name>
        <ram:PostalTradeAddress>
          <ram:PostcodeCode>69002</ram:PostcodeCode>
          <ram:LineOne>18 Rue de la Republique</ram:LineOne>
          <ram:CityName>Lyon</ram:CityName>
          <ram:CountryID>FR</ram:CountryID>
        </ram:PostalTradeAddress>
        <ram:SpecifiedTaxRegistration>
          <ram:ID schemeID="VA">FR40303265045</ram:ID>
        </ram:SpecifiedTaxRegistration>
      </ram:SellerTradeParty>
      <ram:BuyerTradeParty>
        <ram:Name>Nordic Logistics GmbH</ram:Name>
        <ram:PostalTradeAddress>
          <ram:PostcodeCode>20457</ram:PostcodeCode>
          <ram:LineOne>Am Sandtorkai 72</ram:LineOne>
          <ram:CityName>Hamburg</ram:CityName>
          <ram:CountryID>DE</ram:CountryID>
        </ram:PostalTradeAddress>
        <ram:SpecifiedTaxRegistration>
          <ram:ID schemeID="VA">DE123456789</ram:ID>
        </ram:SpecifiedTaxRegistration>
      </ram:BuyerTradeParty>
    </ram:ApplicableHeaderTradeAgreement>
    <ram:ApplicableHeaderTradeSettlement>
      <ram:PaymentReference>FX-2026-0142</ram:PaymentReference>
      <ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>
      <ram:SpecifiedTradeSettlementPaymentMeans>
        <ram:TypeCode>58</ram:TypeCode>
        <ram:PayeePartyCreditorFinancialAccount>
          <ram:IBANID>FR7630006000011234567890189</ram:IBANID>
        </ram:PayeePartyCreditorFinancialAccount>
        <ram:PayeeSpecifiedCreditorFinancialInstitution>
          <ram:BICID>AGRIFRPP</ram:BICID>
        </ram:PayeeSpecifiedCreditorFinancialInstitution>
      </ram:SpecifiedTradeSettlementPaymentMeans>
      <ram:SpecifiedTradePaymentTerms>
        <ram:DueDateDateTime>
          <udt:DateTimeString format="102">20260414</udt:DateTimeString>
        </ram:DueDateDateTime>
      </ram:SpecifiedTradePaymentTerms>
      <ram:SpecifiedTradeSettlementHeaderMonetarySummation>
        <ram:LineTotalAmount>1800.00</ram:LineTotalAmount>
        <ram:TaxBasisTotalAmount>1800.00</ram:TaxBasisTotalAmount>
        <ram:TaxTotalAmount currencyID="EUR">360.00</ram:TaxTotalAmount>
        <ram:GrandTotalAmount>2160.00</ram:GrandTotalAmount>
        <ram:DuePayableAmount>2160.00</ram:DuePayableAmount>
      </ram:SpecifiedTradeSettlementHeaderMonetarySummation>
    </ram:ApplicableHeaderTradeSettlement>
  </rsm:SupplyChainTradeTransaction>
</rsm:CrossIndustryInvoice>`;
/** Built-in UBL 2.1 XRechnung sample payload (urn: URIs only). */
export const SAMPLE_UBL_XRECHNUNG_XML = `<?xml version="1.0" encoding="UTF-8"?>
<ubl:Invoice xmlns:ubl="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0</cbc:CustomizationID>
  <cbc:ProfileID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</cbc:ProfileID>
  <cbc:ID>XR-2026-8804</cbc:ID>
  <cbc:IssueDate>2026-03-20</cbc:IssueDate>
  <cbc:DueDate>2026-04-19</cbc:DueDate>
  <cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>
  <cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>
  <cac:AccountingSupplierParty>
    <cac:Party>
      <cac:PostalAddress>
        <cbc:StreetName>Friedrichstrasse 114</cbc:StreetName>
        <cbc:CityName>Berlin</cbc:CityName>
        <cbc:PostalZone>10117</cbc:PostalZone>
        <cac:Country>
          <cbc:IdentificationCode>DE</cbc:IdentificationCode>
        </cac:Country>
      </cac:PostalAddress>
      <cac:PartyTaxScheme>
        <cbc:CompanyID>DE298765432</cbc:CompanyID>
      </cac:PartyTaxScheme>
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>RheinWerk Software GmbH</cbc:RegistrationName>
      </cac:PartyLegalEntity>
    </cac:Party>
  </cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty>
    <cac:Party>
      <cac:PostalAddress>
        <cbc:StreetName>Bahnhofplatz 4</cbc:StreetName>
        <cbc:CityName>Munich</cbc:CityName>
        <cbc:PostalZone>80335</cbc:PostalZone>
        <cac:Country>
          <cbc:IdentificationCode>DE</cbc:IdentificationCode>
        </cac:Country>
      </cac:PostalAddress>
      <cac:PartyTaxScheme>
        <cbc:CompanyID>DE198765431</cbc:CompanyID>
      </cac:PartyTaxScheme>
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>Bavaria Cloud AG</cbc:RegistrationName>
      </cac:PartyLegalEntity>
    </cac:Party>
  </cac:AccountingCustomerParty>
  <cac:PaymentMeans>
    <cbc:PaymentID>XR-2026-8804</cbc:PaymentID>
    <cac:PayeeFinancialAccount>
      <cbc:ID>DE89370400440532013000</cbc:ID>
      <cac:FinancialInstitutionBranch>
        <cbc:ID>COBADEFFXXX</cbc:ID>
      </cac:FinancialInstitutionBranch>
    </cac:PayeeFinancialAccount>
  </cac:PaymentMeans>
  <cac:TaxTotal>
    <cbc:TaxAmount currencyID="EUR">228.00</cbc:TaxAmount>
  </cac:TaxTotal>
  <cac:LegalMonetaryTotal>
    <cbc:LineExtensionAmount currencyID="EUR">1200.00</cbc:LineExtensionAmount>
    <cbc:TaxExclusiveAmount currencyID="EUR">1200.00</cbc:TaxExclusiveAmount>
    <cbc:TaxInclusiveAmount currencyID="EUR">1428.00</cbc:TaxInclusiveAmount>
    <cbc:PayableAmount currencyID="EUR">1428.00</cbc:PayableAmount>
  </cac:LegalMonetaryTotal>
  <cac:InvoiceLine>
    <cbc:ID>10</cbc:ID>
    <cbc:InvoicedQuantity unitCode="MON">3</cbc:InvoicedQuantity>
    <cbc:LineExtensionAmount currencyID="EUR">900.00</cbc:LineExtensionAmount>
    <cac:Item>
      <cbc:Name>Managed Hosting Cluster</cbc:Name>
      <cac:ClassifiedTaxCategory>
        <cbc:Percent>19</cbc:Percent>
      </cac:ClassifiedTaxCategory>
    </cac:Item>
    <cac:Price>
      <cbc:PriceAmount currencyID="EUR">300.00</cbc:PriceAmount>
    </cac:Price>
  </cac:InvoiceLine>
  <cac:InvoiceLine>
    <cbc:ID>20</cbc:ID>
    <cbc:InvoicedQuantity unitCode="HUR">2</cbc:InvoicedQuantity>
    <cbc:LineExtensionAmount currencyID="EUR">300.00</cbc:LineExtensionAmount>
    <cac:Item>
      <cbc:Name>Security Onboarding Workshop</cbc:Name>
      <cac:ClassifiedTaxCategory>
        <cbc:Percent>19</cbc:Percent>
      </cac:ClassifiedTaxCategory>
    </cac:Item>
    <cac:Price>
      <cbc:PriceAmount currencyID="EUR">150.00</cbc:PriceAmount>
    </cac:Price>
  </cac:InvoiceLine>
</ubl:Invoice>`;
