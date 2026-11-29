/**
 * xml-inspect.ts — Namespace-agnostic XML tree inspection & XXE safety helpers.
 *
 * Wraps `validateXml` / `buildXmlTree` / `formatXml` from `xml-formatter-options.ts`
 * so XML-based tools (`saml-decoder`, `einvoice-viewer`, `bank-statement-converter`)
 * share BOM stripping, `<!DOCTYPE`/`<!ENTITY` detection, and local-name traversal
 * without duplicating lexers or failing on namespace prefixes.
 */
import { formatXml, type XmlFormatResult, type XmlTreeNode, type XmlTreeSummary, type XmlValidationError } from './xml-formatter-options.js';
export { formatXml, type XmlFormatResult, type XmlTreeNode, type XmlTreeSummary, type XmlValidationError };
export type XmlInspectResult = {
    readonly ok: true;
    readonly root: XmlTreeNode;
    readonly summary: XmlTreeSummary;
    readonly cleanedXml: string;
    readonly hasDoctypeOrEntity: boolean;
} | {
    readonly ok: false;
    readonly reason: string;
    readonly error?: XmlValidationError;
    readonly hasDoctypeOrEntity: boolean;
};
/** Strips a leading UTF-8 BOM (`\uFEFF`) if present and trims outer whitespace. */
export declare function stripXmlBom(raw: string): string;
/** Detects `<!DOCTYPE` or `<!ENTITY` declarations outside normal elements. */
export declare function containsXmlDoctypeOrEntity(xml: string): boolean;
/** Returns the local element/attribute name without any XML namespace prefix. */
export declare function localTagName(tagOrAttr: string): string;
/** Parses sanitized XML into an `XmlTreeNode` tree, flagging DOCTYPE/ENTITY declarations. */
export declare function inspectXmlDocument(raw: string): XmlInspectResult;
/** Finds all descendant (and optionally self) nodes matching a case-insensitive local tag name. */
export declare function findAllByLocalName(node: XmlTreeNode, targetLocalName: string, includeSelf?: boolean): XmlTreeNode[];
/** Finds the first node in depth-first order matching a case-insensitive local tag name. */
export declare function findFirstByLocalName(node: XmlTreeNode, targetLocalName: string, includeSelf?: boolean): XmlTreeNode | null;
/** Returns trimmed element text (joining CDATA blocks when element text is empty). */
export declare function getNodeText(node: XmlTreeNode | null | undefined): string;
/** Returns a direct attribute value matching by exact name or local name (case-insensitive). */
export declare function getNodeAttr(node: XmlTreeNode | null | undefined, attrLocalName: string): string;
