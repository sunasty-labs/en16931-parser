/**
 * xml-inspect.ts — Namespace-agnostic XML tree inspection & XXE safety helpers.
 *
 * Wraps `validateXml` / `buildXmlTree` / `formatXml` from `xml-formatter-options.ts`
 * so XML-based tools (`saml-decoder`, `einvoice-viewer`, `bank-statement-converter`)
 * share BOM stripping, `<!DOCTYPE`/`<!ENTITY` detection, and local-name traversal
 * without duplicating lexers or failing on namespace prefixes.
 */

import {
  buildXmlTree,
  formatXml,
  type XmlFormatResult,
  type XmlTreeNode,
  type XmlTreeSummary,
  type XmlValidationError,
} from './xml-formatter-options.js';

export { formatXml, type XmlFormatResult, type XmlTreeNode, type XmlTreeSummary, type XmlValidationError };

export type XmlInspectResult =
  | {
      readonly ok: true;
      readonly root: XmlTreeNode;
      readonly summary: XmlTreeSummary;
      readonly cleanedXml: string;
      readonly hasDoctypeOrEntity: boolean;
    }
  | {
      readonly ok: false;
      readonly reason: string;
      readonly error?: XmlValidationError;
      readonly hasDoctypeOrEntity: boolean;
    };

/** Strips a leading UTF-8 BOM (`\uFEFF`) if present and trims outer whitespace. */
export function stripXmlBom(raw: string): string {
  const withoutBom = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
  return withoutBom.trim();
}

/** Detects `<!DOCTYPE` or `<!ENTITY` declarations outside normal elements. */
export function containsXmlDoctypeOrEntity(xml: string): boolean {
  return /<!(?:DOCTYPE|ENTITY)\b/i.test(xml);
}

/** Returns the local element/attribute name without any XML namespace prefix. */
export function localTagName(tagOrAttr: string): string {
  const idx = tagOrAttr.indexOf(':');
  return idx >= 0 ? tagOrAttr.slice(idx + 1) : tagOrAttr;
}

/** Parses sanitized XML into an `XmlTreeNode` tree, flagging DOCTYPE/ENTITY declarations. */
export function inspectXmlDocument(raw: string): XmlInspectResult {
  const cleaned = stripXmlBom(raw);
  const hasDoctypeOrEntity = containsXmlDoctypeOrEntity(cleaned);
  if (hasDoctypeOrEntity) {
    return {
      ok: false,
      reason: 'XML DOCTYPE/ENTITY declarations are disabled for offline XXE safety.',
      hasDoctypeOrEntity: true,
    };
  }
  const tree = buildXmlTree(cleaned);
  if (!tree.ok) {
    return {
      ok: false,
      reason: tree.error.reason,
      error: tree.error,
      hasDoctypeOrEntity: false,
    };
  }
  return {
    ok: true,
    root: tree.root,
    summary: tree.summary,
    cleanedXml: cleaned,
    hasDoctypeOrEntity: false,
  };
}

/** Finds all descendant (and optionally self) nodes matching a case-insensitive local tag name. */
export function findAllByLocalName(
  node: XmlTreeNode,
  targetLocalName: string,
  includeSelf = true,
): XmlTreeNode[] {
  const needle = targetLocalName.toLowerCase();
  const out: XmlTreeNode[] = [];
  const visit = (cur: XmlTreeNode, check: boolean): void => {
    if (check && localTagName(cur.tag).toLowerCase() === needle) {
      out.push(cur);
    }
    for (const child of cur.children) {
      visit(child, true);
    }
  };
  visit(node, includeSelf);
  return out;
}

/** Finds the first node in depth-first order matching a case-insensitive local tag name. */
export function findFirstByLocalName(
  node: XmlTreeNode,
  targetLocalName: string,
  includeSelf = true,
): XmlTreeNode | null {
  const needle = targetLocalName.toLowerCase();
  if (includeSelf && localTagName(node.tag).toLowerCase() === needle) {
    return node;
  }
  for (const child of node.children) {
    const found = findFirstByLocalName(child, needle, true);
    if (found) return found;
  }
  return null;
}

/** Returns trimmed element text (joining CDATA blocks when element text is empty). */
export function getNodeText(node: XmlTreeNode | null | undefined): string {
  if (!node) return '';
  const direct = node.text.trim();
  if (direct.length > 0) return direct;
  if (node.cdata.length > 0) return node.cdata.join('').trim();
  return '';
}

/** Returns a direct attribute value matching by exact name or local name (case-insensitive). */
export function getNodeAttr(node: XmlTreeNode | null | undefined, attrLocalName: string): string {
  if (!node) return '';
  const needle = attrLocalName.toLowerCase();
  for (const attr of node.attributes) {
    if (localTagName(attr.name).toLowerCase() === needle) {
      return attr.value;
    }
  }
  return '';
}
