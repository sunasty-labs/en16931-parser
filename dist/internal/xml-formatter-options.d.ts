/**
 * xml-formatter-options.ts — Pure TypeScript XML 1.0 Lexer, Validator,
 * Pretty-Printer, Minifier, Tree Builder, Summary Analyzer, and XPath Query
 * Evaluator for `/xml-formatter` (`/fr/formateur-validateur-xml`).
 *
 * Reuses `src/core/xml-entities.ts` (strict DRY) and runs 100% in Node/Vitest
 * with zero DOM or network dependencies.
 */
export type XmlMode = 'format' | 'minify' | 'validate' | 'tree' | 'xpath';
export type XmlIndent = '2' | '4' | 'tab';
/** Maximum XML document size processed in browser memory (10 MB). */
export declare const XML_MAX_BYTES: number;
export interface XmlFormatOptions {
    readonly indent?: XmlIndent;
    readonly sortAttributes?: boolean;
    readonly stripComments?: boolean;
    readonly wrapAttributes?: boolean;
    readonly preserveDeclaration?: boolean;
}
export interface XmlAttribute {
    readonly name: string;
    readonly value: string;
    readonly quote: '"' | "'";
}
export type XmlErrorCode = 'EMPTY_DOCUMENT' | 'UNCLOSED_COMMENT' | 'UNCLOSED_CDATA' | 'UNCLOSED_PI' | 'UNCLOSED_DOCTYPE' | 'UNCLOSED_TAG' | 'INVALID_TAG_NAME' | 'DUPLICATE_ATTRIBUTE' | 'UNQUOTED_ATTRIBUTE' | 'UNCLOSED_ATTRIBUTE' | 'UNESCAPED_AMPERSAND' | 'MISMATCHED_CLOSING_TAG' | 'UNEXPECTED_CLOSING_TAG' | 'UNCLOSED_ELEMENT' | 'MULTIPLE_ROOT_ELEMENTS' | 'NO_ROOT_ELEMENT';
export interface XmlValidationError {
    readonly code: XmlErrorCode;
    readonly line: number;
    readonly column: number;
    readonly snippet: string;
    readonly reason: string;
}
export type XmlToken = {
    readonly type: 'declaration';
    readonly raw: string;
    readonly offset: number;
} | {
    readonly type: 'pi';
    readonly raw: string;
    readonly offset: number;
} | {
    readonly type: 'comment';
    readonly raw: string;
    readonly offset: number;
} | {
    readonly type: 'cdata';
    readonly raw: string;
    readonly content: string;
    readonly offset: number;
} | {
    readonly type: 'doctype';
    readonly raw: string;
    readonly offset: number;
} | {
    readonly type: 'openTag';
    readonly name: string;
    readonly attributes: readonly XmlAttribute[];
    readonly selfClosing: boolean;
    readonly offset: number;
} | {
    readonly type: 'closeTag';
    readonly name: string;
    readonly offset: number;
} | {
    readonly type: 'text';
    readonly raw: string;
    readonly offset: number;
};
export interface XmlNamespaceEntry {
    readonly prefix: string;
    readonly uri: string;
}
export interface XmlTreeSummary {
    readonly maxDepth: number;
    readonly elementCount: number;
    readonly attributeCount: number;
    readonly textNodeCount: number;
    readonly commentCount: number;
    readonly cdataCount: number;
    readonly namespaces: readonly XmlNamespaceEntry[];
}
export interface XmlTreeNode {
    readonly id: string;
    readonly tag: string;
    readonly xpath: string;
    readonly depth: number;
    readonly attributes: readonly XmlAttribute[];
    readonly text: string;
    readonly cdata: readonly string[];
    readonly children: readonly XmlTreeNode[];
}
export type XmlValidationResult = {
    readonly valid: true;
    readonly rootTag: string;
    readonly summary: XmlTreeSummary;
    readonly root: XmlTreeNode;
} | {
    readonly valid: false;
    readonly error: XmlValidationError;
};
export type XmlFormatResult = {
    readonly ok: true;
    readonly output: string;
    readonly summary: XmlTreeSummary;
} | {
    readonly ok: false;
    readonly error: XmlValidationError;
};
export interface XPathMatchItem {
    readonly xpath: string;
    readonly nodeType: 'element' | 'attribute' | 'scalar';
    readonly label: string;
    readonly value: string;
}
export declare const DEFAULT_SAMPLE_XPATH = "//item[@currency='EUR']/price";
export declare const SAMPLE_XML_DOCUMENT = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<!-- B2B Purchase Order & Electronic Invoice Manifest -->\n<inv:orderCatalog xmlns:inv=\"urn:sunasty:invoice:1.0\" xmlns:xsi=\"http://www.w3.org/2001/XMLSchema-instance\" version=\"2.4\" region=\"EU-WEST\">\n  <inv:header id=\"ORD-2026-0842\" priority=\"high\" status=\"confirmed\" channel=\"edi\">\n    <inv:buyer vat=\"FR84501928374\">Atelier Numerique SAS</inv:buyer>\n    <inv:issuedAt>2026-11-07T09:30:00Z</inv:issuedAt>\n    <inv:notes><![CDATA[Deliver to Gate B <North Dock> & require signature on arrival.]]></inv:notes>\n  </inv:header>\n  <inv:items>\n    <item id=\"SKU-101\" currency=\"EUR\" taxRate=\"0.20\" warehouse=\"PAR-01\">\n      <name>Workstation NVMe Array 4TB</name>\n      <quantity>2</quantity>\n      <price>489.00</price>\n    </item>\n    <item id=\"SKU-204\" currency=\"EUR\" taxRate=\"0.20\" warehouse=\"PAR-01\">\n      <name>Optical Fiber Patch 10GbE &amp; Transceiver</name>\n      <quantity>6</quantity>\n      <price>74.50</price>\n    </item>\n    <item id=\"SKU-309\" currency=\"USD\" taxRate=\"0.00\" warehouse=\"NYC-03\">\n      <name>Hardware Security Key FIPS-140</name>\n      <quantity>10</quantity>\n      <price>55.00</price>\n    </item>\n  </inv:items>\n</inv:orderCatalog>";
/**
 * Converts a 0-based character offset in `raw` into 1-based `{ line, column, snippet }`.
 */
export declare function computeLineColumnSnippet(raw: string, offset: number): {
    readonly line: number;
    readonly column: number;
    readonly snippet: string;
};
/**
 * Finds the first unescaped `&` in an XML text node or attribute value.
 * Returns the relative character offset or `-1` if all `&` belong to valid entities.
 */
export declare function findUnescapedAmpersandOffset(text: string): number;
/**
 * Tokenizes an XML 1.0 document into a flat stream of `XmlToken` items,
 * returning the first lexical error with exact `line` and `column` if malformed.
 */
export declare function tokenizeXml(raw: string): {
    readonly tokens: XmlToken[];
    readonly error?: XmlValidationError;
};
/**
 * Validates XML 1.0 well-formedness, builds the `XmlTreeNode` hierarchy, and
 * computes `XmlTreeSummary` statistics.
 */
export declare function validateXml(raw: string): XmlValidationResult;
/**
 * Builds the `XmlTreeNode` hierarchy and summary for a valid XML document.
 */
export declare function buildXmlTree(raw: string): {
    readonly ok: true;
    readonly root: XmlTreeNode;
    readonly summary: XmlTreeSummary;
} | {
    readonly ok: false;
    readonly error: XmlValidationError;
};
/**
 * Computes structural summary metrics (`maxDepth`, `elementCount`, `attributeCount`,
 * `textNodeCount`, `commentCount`, `cdataCount`, `namespaces`) for a valid XML document,
 * or returns `null` if the XML is malformed.
 */
export declare function computeXmlSummary(raw: string): XmlTreeSummary | null;
/**
 * Pretty-prints an XML document with configurable indentation, attribute sorting,
 * comment stripping, attribute line-wrapping, and declaration preservation.
 */
export declare function formatXml(raw: string, options?: XmlFormatOptions): XmlFormatResult;
/**
 * Minifies an XML document onto a single compact line by removing insignificant
 * inter-tag whitespace (and optionally stripping comments).
 */
export declare function minifyXml(raw: string, options?: Pick<XmlFormatOptions, 'stripComments' | 'preserveDeclaration' | 'sortAttributes'>): XmlFormatResult;
/**
 * Evaluates a lightweight XPath 1.0 expression against an `XmlTreeNode` hierarchy
 * (supporting `/a/b`, `//tag`, predicates `[@attr='val']`, `[1]`, `[price>100]`,
 * attribute axes `/@attr` and `//@attr`, and `count(...)`).
 */
export declare function evaluateSimpleXPath(root: XmlTreeNode, expr: string): readonly XPathMatchItem[];
/**
 * Flattens and filters an `XmlTreeNode` hierarchy by a case-insensitive search query
 * matching tag names, attribute names/values, text content, or CDATA sections.
 */
export declare function filterXmlTreeNodes(root: XmlTreeNode, query: string): readonly XmlTreeNode[];
/**
 * Parses URL query parameters (`?mode=...&indent=...&sortAttrs=...&stripComments=...&wrapAttrs=...`).
 */
export declare function parseXmlUrlParams(search: string): {
    readonly mode: XmlMode | null;
    readonly indent: XmlIndent | null;
    readonly sortAttrs: boolean | null;
    readonly stripComments: boolean | null;
    readonly wrapAttrs: boolean | null;
};
