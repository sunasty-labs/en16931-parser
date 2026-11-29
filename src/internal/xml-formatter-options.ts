/**
 * xml-formatter-options.ts — Pure TypeScript XML 1.0 Lexer, Validator,
 * Pretty-Printer, Minifier, Tree Builder, Summary Analyzer, and XPath Query
 * Evaluator for `/xml-formatter` (`/fr/formateur-validateur-xml`).
 *
 * Reuses `src/core/xml-entities.ts` (strict DRY) and runs 100% in Node/Vitest
 * with zero DOM or network dependencies.
 */

import { stepDelimiterDepth } from './collections.js';
import { decodeXmlEntities, encodeXmlEntities } from './xml-entities.js';

export type XmlMode = 'format' | 'minify' | 'validate' | 'tree' | 'xpath';
export type XmlIndent = '2' | '4' | 'tab';

/** Maximum XML document size processed in browser memory (10 MB). */
export const XML_MAX_BYTES = 10 * 1024 * 1024;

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

export type XmlErrorCode =
  | 'EMPTY_DOCUMENT'
  | 'UNCLOSED_COMMENT'
  | 'UNCLOSED_CDATA'
  | 'UNCLOSED_PI'
  | 'UNCLOSED_DOCTYPE'
  | 'UNCLOSED_TAG'
  | 'INVALID_TAG_NAME'
  | 'DUPLICATE_ATTRIBUTE'
  | 'UNQUOTED_ATTRIBUTE'
  | 'UNCLOSED_ATTRIBUTE'
  | 'UNESCAPED_AMPERSAND'
  | 'MISMATCHED_CLOSING_TAG'
  | 'UNEXPECTED_CLOSING_TAG'
  | 'UNCLOSED_ELEMENT'
  | 'MULTIPLE_ROOT_ELEMENTS'
  | 'NO_ROOT_ELEMENT';

export interface XmlValidationError {
  readonly code: XmlErrorCode;
  readonly line: number;
  readonly column: number;
  readonly snippet: string;
  readonly reason: string;
}

export type XmlToken =
  | { readonly type: 'declaration'; readonly raw: string; readonly offset: number }
  | { readonly type: 'pi'; readonly raw: string; readonly offset: number }
  | { readonly type: 'comment'; readonly raw: string; readonly offset: number }
  | { readonly type: 'cdata'; readonly raw: string; readonly content: string; readonly offset: number }
  | { readonly type: 'doctype'; readonly raw: string; readonly offset: number }
  | {
      readonly type: 'openTag';
      readonly name: string;
      readonly attributes: readonly XmlAttribute[];
      readonly selfClosing: boolean;
      readonly offset: number;
    }
  | { readonly type: 'closeTag'; readonly name: string; readonly offset: number }
  | { readonly type: 'text'; readonly raw: string; readonly offset: number };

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

export type XmlValidationResult =
  | {
      readonly valid: true;
      readonly rootTag: string;
      readonly summary: XmlTreeSummary;
      readonly root: XmlTreeNode;
    }
  | { readonly valid: false; readonly error: XmlValidationError };

export type XmlFormatResult =
  | { readonly ok: true; readonly output: string; readonly summary: XmlTreeSummary }
  | { readonly ok: false; readonly error: XmlValidationError };

export interface XPathMatchItem {
  readonly xpath: string;
  readonly nodeType: 'element' | 'attribute' | 'scalar';
  readonly label: string;
  readonly value: string;
}

export const DEFAULT_SAMPLE_XPATH = "//item[@currency='EUR']/price";

export const SAMPLE_XML_DOCUMENT = `<?xml version="1.0" encoding="UTF-8"?>
<!-- B2B Purchase Order & Electronic Invoice Manifest -->
<inv:orderCatalog xmlns:inv="urn:sunasty:invoice:1.0" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" version="2.4" region="EU-WEST">
  <inv:header id="ORD-2026-0842" priority="high" status="confirmed" channel="edi">
    <inv:buyer vat="FR84501928374">Atelier Numerique SAS</inv:buyer>
    <inv:issuedAt>2026-11-07T09:30:00Z</inv:issuedAt>
    <inv:notes><![CDATA[Deliver to Gate B <North Dock> & require signature on arrival.]]></inv:notes>
  </inv:header>
  <inv:items>
    <item id="SKU-101" currency="EUR" taxRate="0.20" warehouse="PAR-01">
      <name>Workstation NVMe Array 4TB</name>
      <quantity>2</quantity>
      <price>489.00</price>
    </item>
    <item id="SKU-204" currency="EUR" taxRate="0.20" warehouse="PAR-01">
      <name>Optical Fiber Patch 10GbE &amp; Transceiver</name>
      <quantity>6</quantity>
      <price>74.50</price>
    </item>
    <item id="SKU-309" currency="USD" taxRate="0.00" warehouse="NYC-03">
      <name>Hardware Security Key FIPS-140</name>
      <quantity>10</quantity>
      <price>55.00</price>
    </item>
  </inv:items>
</inv:orderCatalog>`;

const VALID_NAME_RE = /^[\p{L}_:][\p{L}\p{N}_.:-]*$/u;
const VALID_ENTITY_RE = /^(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);/;
const VALID_MODES = new Set<XmlMode>(['format', 'minify', 'validate', 'tree', 'xpath']);
const VALID_INDENTS = new Set<XmlIndent>(['2', '4', 'tab']);

const DEFAULT_FORMAT_OPTIONS: Required<XmlFormatOptions> = {
  indent: '2',
  sortAttributes: false,
  stripComments: false,
  wrapAttributes: false,
  preserveDeclaration: true,
};

/**
 * Converts a 0-based character offset in `raw` into 1-based `{ line, column, snippet }`.
 */
export function computeLineColumnSnippet(
  raw: string,
  offset: number,
): { readonly line: number; readonly column: number; readonly snippet: string } {
  const clamped = Math.max(0, Math.min(raw.length, offset));
  const before = raw.slice(0, clamped);
  const lines = before.split('\n');
  const line = lines.length;
  const lastLine = lines[lines.length - 1]!;
  const column = lastLine.length + 1;
  const allLines = raw.split(/\r?\n/);
  const snippet = allLines[line - 1]!.trim().slice(0, 120);
  return { line, column, snippet };
}

function makeError(
  raw: string,
  offset: number,
  code: XmlErrorCode,
  reason: string,
): XmlValidationError {
  const pos = computeLineColumnSnippet(raw, offset);
  return {
    code,
    line: pos.line,
    column: pos.column,
    snippet: pos.snippet,
    reason,
  };
}

/**
 * Finds the first unescaped `&` in an XML text node or attribute value.
 * Returns the relative character offset or `-1` if all `&` belong to valid entities.
 */
export function findUnescapedAmpersandOffset(text: string): number {
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '&' && !VALID_ENTITY_RE.test(text.slice(i + 1))) {
      return i;
    }
  }
  return -1;
}

function skipWhitespace(str: string, idx: number): number {
  let i = idx;
  while (i < str.length && /\s/.test(str[i]!)) i++;
  return i;
}

function readAttrName(body: string, start: number): { readonly name: string; readonly next: number } {
  let i = start;
  while (i < body.length && !/[\s=/>]/.test(body[i]!)) i++;
  return { name: body.slice(start, i), next: i };
}

function readQuotedAttrValue(
  raw: string,
  body: string,
  quoteIdx: number,
  name: string,
  bodyStartOffset: number,
): { readonly attr?: XmlAttribute; readonly nextCursor: number; readonly error?: XmlValidationError } {
  const quote = body[quoteIdx];
  if (quote !== '"' && quote !== "'") {
    return {
      nextCursor: body.length,
      error: makeError(raw, bodyStartOffset + quoteIdx, 'UNQUOTED_ATTRIBUTE', `Attribute "${name}" value must be enclosed in quotes.`),
    };
  }
  const valStart = quoteIdx + 1;
  const closeQuote = body.indexOf(quote, valStart);
  const rawVal = body.slice(valStart, closeQuote);
  const badAmp = findUnescapedAmpersandOffset(rawVal);
  if (badAmp !== -1) {
    return {
      nextCursor: body.length,
      error: makeError(raw, bodyStartOffset + valStart + badAmp, 'UNESCAPED_AMPERSAND', `Unescaped '&' inside attribute "${name}" (use &amp;).`),
    };
  }
  return {
    attr: { name, value: decodeXmlEntities(rawVal), quote },
    nextCursor: closeQuote + 1,
  };
}

function parseSingleAttribute(
  raw: string,
  body: string,
  cursor: number,
  bodyStartOffset: number,
): { readonly attr?: XmlAttribute; readonly nextCursor: number; readonly error?: XmlValidationError } {
  const nameStart = skipWhitespace(body, cursor);
  const { name, next } = readAttrName(body, nameStart);
  if (!VALID_NAME_RE.test(name)) {
    return {
      nextCursor: body.length,
      error: makeError(raw, bodyStartOffset + nameStart, 'INVALID_TAG_NAME', `Invalid attribute name "${name}".`),
    };
  }
  const eqIdx = skipWhitespace(body, next);
  if (body[eqIdx] !== '=') {
    return {
      nextCursor: body.length,
      error: makeError(raw, bodyStartOffset + nameStart, 'UNQUOTED_ATTRIBUTE', `Attribute "${name}" is missing '="value"'.`),
    };
  }
  const quoteIdx = skipWhitespace(body, eqIdx + 1);
  return readQuotedAttrValue(raw, body, quoteIdx, name, bodyStartOffset);
}

function parseAttributesList(
  raw: string,
  attrRegion: string,
  regionOffset: number,
): { readonly attributes: XmlAttribute[]; readonly error?: XmlValidationError } {
  const attributes: XmlAttribute[] = [];
  const seen = new Set<string>();
  let cursor = skipWhitespace(attrRegion, 0);
  while (cursor < attrRegion.length) {
    const step = parseSingleAttribute(raw, attrRegion, cursor, regionOffset);
    if (step.error) return { attributes, error: step.error };
    const attr = step.attr!;
    if (seen.has(attr.name)) {
      return {
        attributes,
        error: makeError(raw, regionOffset + cursor, 'DUPLICATE_ATTRIBUTE', `Duplicate attribute "${attr.name}".`),
      };
    }
    seen.add(attr.name);
    attributes.push(attr);
    cursor = skipWhitespace(attrRegion, step.nextCursor);
  }
  return { attributes };
}

function isQuoteChar(ch: string): boolean {
  return ch === '"' || ch === "'";
}

function advanceQuoteState(
  ch: string,
  idx: number,
  quote: string | null,
  quoteOffset: number,
): { readonly quote: string | null; readonly quoteOffset: number } {
  if (quote) {
    return { quote: ch === quote ? null : quote, quoteOffset };
  }
  if (isQuoteChar(ch)) {
    return { quote: ch, quoteOffset: idx };
  }
  return { quote: null, quoteOffset };
}

function isUnquotedBracket(ch: string, quote: string | null): boolean {
  return quote === null && (ch === '>' || ch === '<');
}

function scanTagBoundary(
  raw: string,
  start: number,
): { readonly endBracket: number; readonly unclosedQuoteOffset: number | null } {
  let quote: string | null = null;
  let quoteOffset = -1;
  for (let i = start + 1; i < raw.length; i++) {
    const ch = raw[i]!;
    if (isUnquotedBracket(ch, quote)) {
      return { endBracket: ch === '>' ? i : -1, unclosedQuoteOffset: null };
    }
    const nextState = advanceQuoteState(ch, i, quote, quoteOffset);
    quote = nextState.quote;
    quoteOffset = nextState.quoteOffset;
  }
  return {
    endBracket: -1,
    unclosedQuoteOffset: quote ? quoteOffset : null,
  };
}

function parseCloseTagContent(
  raw: string,
  inner: string,
  start: number,
  endBracket: number,
): { readonly token?: XmlToken; readonly nextIndex: number; readonly error?: XmlValidationError } {
  const closeName = inner.slice(1).trim();
  if (!VALID_NAME_RE.test(closeName)) {
    return {
      nextIndex: raw.length,
      error: makeError(raw, start, 'INVALID_TAG_NAME', `Invalid closing tag name "</${closeName}>".`),
    };
  }
  return {
    token: { type: 'closeTag', name: closeName, offset: start },
    nextIndex: endBracket + 1,
  };
}

function parseOpenTagContent(
  raw: string,
  inner: string,
  start: number,
  endBracket: number,
): { readonly token?: XmlToken; readonly nextIndex: number; readonly error?: XmlValidationError } {
  const selfClosing = inner.endsWith('/');
  const core = selfClosing ? inner.slice(0, -1) : inner;
  const trimmedCore = core.trimStart();
  const leadSpaces = core.length - trimmedCore.length;
  const nameMatch = /^[^\s/>]+/.exec(trimmedCore)!;
  const tagName = nameMatch[0];
  if (!VALID_NAME_RE.test(tagName)) {
    return {
      nextIndex: raw.length,
      error: makeError(raw, start + 1 + leadSpaces, 'INVALID_TAG_NAME', `Invalid element tag name "<${tagName}>".`),
    };
  }
  const attrRegionOffset = start + 1 + leadSpaces + tagName.length;
  const attrRegion = core.slice(leadSpaces + tagName.length);
  const parsedAttrs = parseAttributesList(raw, attrRegion, attrRegionOffset);
  if (parsedAttrs.error) {
    return { nextIndex: raw.length, error: parsedAttrs.error };
  }
  return {
    token: {
      type: 'openTag',
      name: tagName,
      attributes: parsedAttrs.attributes,
      selfClosing,
      offset: start,
    },
    nextIndex: endBracket + 1,
  };
}

function parseOpenOrCloseTagToken(
  raw: string,
  start: number,
): { readonly token?: XmlToken; readonly nextIndex: number; readonly error?: XmlValidationError } {
  const scan = scanTagBoundary(raw, start);
  if (scan.unclosedQuoteOffset !== null) {
    return {
      nextIndex: raw.length,
      error: makeError(raw, scan.unclosedQuoteOffset, 'UNCLOSED_ATTRIBUTE', 'Unclosed attribute quote inside tag.'),
    };
  }
  if (scan.endBracket === -1) {
    return {
      nextIndex: raw.length,
      error: makeError(raw, start, 'UNCLOSED_TAG', 'Unclosed tag bracket "<" (missing ">").'),
    };
  }
  const inner = raw.slice(start + 1, scan.endBracket);
  if (inner.startsWith('/')) {
    return parseCloseTagContent(raw, inner, start, scan.endBracket);
  }
  return parseOpenTagContent(raw, inner, start, scan.endBracket);
}

interface DelimitedMarkupSpec {
  readonly prefix: string;
  readonly closeSeq: string;
  readonly errorCode: XmlErrorCode;
  readonly errorMsg: string;
}

const DELIMITED_SPECS: readonly DelimitedMarkupSpec[] = [
  { prefix: '<!--', closeSeq: '-->', errorCode: 'UNCLOSED_COMMENT', errorMsg: 'Unclosed XML comment (missing "-->").' },
  { prefix: '<![CDATA[', closeSeq: ']]>', errorCode: 'UNCLOSED_CDATA', errorMsg: 'Unclosed CDATA section (missing "]]>").' },
  { prefix: '<!DOCTYPE', closeSeq: '>', errorCode: 'UNCLOSED_DOCTYPE', errorMsg: 'Unclosed DOCTYPE declaration.' },
  { prefix: '<?', closeSeq: '?>', errorCode: 'UNCLOSED_PI', errorMsg: 'Unclosed processing instruction (missing "?>").' },
];

function buildSpecialToken(prefix: string, slice: string, offset: number): XmlToken {
  if (prefix === '<!--') return { type: 'comment', raw: slice, offset };
  if (prefix === '<![CDATA[') {
    return { type: 'cdata', raw: slice, content: slice.slice(9, -3), offset };
  }
  if (prefix === '<!DOCTYPE') return { type: 'doctype', raw: slice, offset };
  const isDecl = /^<\?xml(?:\s|\?)/i.test(slice);
  return { type: isDecl ? 'declaration' : 'pi', raw: slice, offset };
}

function parseSpecialMarkupToken(
  raw: string,
  start: number,
): { readonly token?: XmlToken; readonly nextIndex: number; readonly error?: XmlValidationError } | null {
  const spec = DELIMITED_SPECS.find((s) => raw.startsWith(s.prefix, start));
  if (!spec) return null;
  const closeIdx = raw.indexOf(spec.closeSeq, start + spec.prefix.length);
  if (closeIdx === -1) {
    return {
      nextIndex: raw.length,
      error: makeError(raw, start, spec.errorCode, spec.errorMsg),
    };
  }
  const end = closeIdx + spec.closeSeq.length;
  return {
    token: buildSpecialToken(spec.prefix, raw.slice(start, end), start),
    nextIndex: end,
  };
}

function makeTextTokenOrError(
  raw: string,
  start: number,
  end: number,
): { readonly token?: XmlToken; readonly error?: XmlValidationError } {
  const textChunk = raw.slice(start, end);
  const badAmp = findUnescapedAmpersandOffset(textChunk);
  if (badAmp !== -1) {
    return {
      error: makeError(raw, start + badAmp, 'UNESCAPED_AMPERSAND', "Unescaped '&' in text node (use &amp;)."),
    };
  }
  return { token: { type: 'text', raw: textChunk, offset: start } };
}

function nextLexTokenStep(
  raw: string,
  i: number,
): { readonly token?: XmlToken; readonly nextIndex: number; readonly error?: XmlValidationError } {
  const ltIdx = raw.indexOf('<', i);
  if (ltIdx === -1) {
    const step = makeTextTokenOrError(raw, i, raw.length);
    return { token: step.token, nextIndex: raw.length, error: step.error };
  }
  if (ltIdx > i) {
    const step = makeTextTokenOrError(raw, i, ltIdx);
    return { token: step.token, nextIndex: ltIdx, error: step.error };
  }
  return parseSpecialMarkupToken(raw, i) ?? parseOpenOrCloseTagToken(raw, i);
}

/**
 * Tokenizes an XML 1.0 document into a flat stream of `XmlToken` items,
 * returning the first lexical error with exact `line` and `column` if malformed.
 */
export function tokenizeXml(
  raw: string,
): { readonly tokens: XmlToken[]; readonly error?: XmlValidationError } {
  const tokens: XmlToken[] = [];
  if (!raw.trim()) {
    return { tokens, error: makeError(raw, 0, 'EMPTY_DOCUMENT', 'XML document is empty.') };
  }

  let i = 0;
  while (i < raw.length) {
    const step = nextLexTokenStep(raw, i);
    if (step.error) return { tokens, error: step.error };
    tokens.push(step.token!);
    i = step.nextIndex;
  }

  return { tokens };
}

interface MutableNodeFrame {
  id: string;
  tag: string;
  xpath: string;
  depth: number;
  offset: number;
  attributes: readonly XmlAttribute[];
  textParts: string[];
  cdata: string[];
  children: XmlTreeNode[];
  childTagCounts: Map<string, number>;
}

function createMutableFrame(
  id: string,
  tag: string,
  xpath: string,
  depth: number,
  offset: number,
  attributes: readonly XmlAttribute[],
): MutableNodeFrame {
  return {
    id,
    tag,
    xpath,
    depth,
    offset,
    attributes,
    textParts: [],
    cdata: [],
    children: [],
    childTagCounts: new Map(),
  };
}

function freezeFrame(frame: MutableNodeFrame): XmlTreeNode {
  return {
    id: frame.id,
    tag: frame.tag,
    xpath: frame.xpath,
    depth: frame.depth,
    attributes: frame.attributes,
    text: frame.textParts.join(' ').trim(),
    cdata: frame.cdata,
    children: frame.children,
  };
}

function collectNamespaces(
  attrs: readonly XmlAttribute[],
  nsMap: Map<string, string>,
): void {
  for (const attr of attrs) {
    if (attr.name === 'xmlns') {
      nsMap.set('(default)', attr.value);
    } else if (attr.name.startsWith('xmlns:')) {
      nsMap.set(attr.name.slice(6), attr.value);
    }
  }
}

interface TreeAccumulatorState {
  stack: MutableNodeFrame[];
  rootNode: XmlTreeNode | null;
  nodeSeq: number;
  maxDepth: number;
  elementCount: number;
  attributeCount: number;
  textNodeCount: number;
  commentCount: number;
  cdataCount: number;
  nsMap: Map<string, string>;
}

function buildChildXPath(parent: MutableNodeFrame | undefined, tagName: string): string {
  if (!parent) return `/${tagName}`;
  const nextIdx = (parent.childTagCounts.get(tagName) ?? 0) + 1;
  parent.childTagCounts.set(tagName, nextIdx);
  return `${parent.xpath}/${tagName}[${nextIdx}]`;
}

function attachCompletedNode(
  parent: MutableNodeFrame | undefined,
  frozen: XmlTreeNode,
  state: TreeAccumulatorState,
): void {
  if (parent) parent.children.push(frozen);
  else state.rootNode = frozen;
}

function handleOpenTagInTree(
  raw: string,
  tok: Extract<XmlToken, { type: 'openTag' }>,
  state: TreeAccumulatorState,
): XmlValidationError | null {
  if (state.rootNode !== null && state.stack.length === 0) {
    return makeError(raw, tok.offset, 'MULTIPLE_ROOT_ELEMENTS', `Multiple root elements detected ("<${tok.name}>" after "<${state.rootNode.tag}>").`);
  }
  state.nodeSeq += 1;
  state.elementCount += 1;
  state.attributeCount += tok.attributes.length;
  collectNamespaces(tok.attributes, state.nsMap);

  const depth = state.stack.length + 1;
  state.maxDepth = Math.max(state.maxDepth, depth);
  const parent = state.stack[state.stack.length - 1];
  const xpath = buildChildXPath(parent, tok.name);
  const frame = createMutableFrame(`node-${state.nodeSeq}`, tok.name, xpath, depth, tok.offset, tok.attributes);

  if (tok.selfClosing) {
    attachCompletedNode(parent, freezeFrame(frame), state);
  } else {
    state.stack.push(frame);
  }
  return null;
}

function handleCloseTagInTree(
  raw: string,
  tok: Extract<XmlToken, { type: 'closeTag' }>,
  state: TreeAccumulatorState,
): XmlValidationError | null {
  const top = state.stack[state.stack.length - 1];
  if (!top) {
    return makeError(raw, tok.offset, 'UNEXPECTED_CLOSING_TAG', `Unexpected closing tag "</${tok.name}>" with no matching opening tag.`);
  }
  if (top.tag !== tok.name) {
    return makeError(raw, tok.offset, 'MISMATCHED_CLOSING_TAG', `Mismatched closing tag "</${tok.name}>": expected "</${top.tag}>".`);
  }
  state.stack.pop();
  attachCompletedNode(state.stack[state.stack.length - 1], freezeFrame(top), state);
  return null;
}

function appendTextToFrame(rawText: string, top: MutableNodeFrame, state: TreeAccumulatorState): void {
  const trimmed = decodeXmlEntities(rawText.trim());
  if (trimmed) {
    top.textParts.push(trimmed);
    state.textNodeCount += 1;
  }
}

function applyNonElementTokenToTree(
  tok: Exclude<XmlToken, { type: 'openTag' | 'closeTag' }>,
  state: TreeAccumulatorState,
): void {
  if (tok.type === 'comment') {
    state.commentCount += 1;
    return;
  }
  const top = state.stack[state.stack.length - 1];
  if (!top) return;
  if (tok.type === 'cdata') {
    state.cdataCount += 1;
    top.cdata.push(tok.content);
  } else {
    appendTextToFrame(tok.raw, top, state);
  }
}

function dispatchTreeToken(
  raw: string,
  tok: XmlToken,
  state: TreeAccumulatorState,
): XmlValidationError | null {
  if (tok.type === 'openTag') return handleOpenTagInTree(raw, tok, state);
  if (tok.type === 'closeTag') return handleCloseTagInTree(raw, tok, state);
  applyNonElementTokenToTree(tok, state);
  return null;
}

/**
 * Validates XML 1.0 well-formedness, builds the `XmlTreeNode` hierarchy, and
 * computes `XmlTreeSummary` statistics.
 */
export function validateXml(raw: string): XmlValidationResult {
  const lexed = tokenizeXml(raw);
  if (lexed.error) return { valid: false, error: lexed.error };

  const state: TreeAccumulatorState = {
    stack: [],
    rootNode: null,
    nodeSeq: 0,
    maxDepth: 0,
    elementCount: 0,
    attributeCount: 0,
    textNodeCount: 0,
    commentCount: 0,
    cdataCount: 0,
    nsMap: new Map(),
  };

  for (const tok of lexed.tokens) {
    const err = dispatchTreeToken(raw, tok, state);
    if (err) return { valid: false, error: err };
  }

  if (state.stack.length > 0) {
    const unclosed = state.stack[state.stack.length - 1]!;
    return {
      valid: false,
      error: makeError(raw, unclosed.offset, 'UNCLOSED_ELEMENT', `Unclosed element "<${unclosed.tag}>" at end of document.`),
    };
  }
  if (!state.rootNode) {
    return {
      valid: false,
      error: makeError(raw, 0, 'NO_ROOT_ELEMENT', 'XML document contains no root element.'),
    };
  }

  return {
    valid: true,
    rootTag: state.rootNode.tag,
    root: state.rootNode,
    summary: {
      maxDepth: state.maxDepth,
      elementCount: state.elementCount,
      attributeCount: state.attributeCount,
      textNodeCount: state.textNodeCount,
      commentCount: state.commentCount,
      cdataCount: state.cdataCount,
      namespaces: Array.from(state.nsMap.entries()).map(([prefix, uri]) => ({ prefix, uri })),
    },
  };
}

/**
 * Builds the `XmlTreeNode` hierarchy and summary for a valid XML document.
 */
export function buildXmlTree(
  raw: string,
):
  | { readonly ok: true; readonly root: XmlTreeNode; readonly summary: XmlTreeSummary }
  | { readonly ok: false; readonly error: XmlValidationError } {
  const res = validateXml(raw);
  if (!res.valid) return { ok: false, error: res.error };
  return { ok: true, root: res.root, summary: res.summary };
}

/**
 * Computes structural summary metrics (`maxDepth`, `elementCount`, `attributeCount`,
 * `textNodeCount`, `commentCount`, `cdataCount`, `namespaces`) for a valid XML document,
 * or returns `null` if the XML is malformed.
 */
export function computeXmlSummary(raw: string): XmlTreeSummary | null {
  const res = validateXml(raw);
  return res.valid ? res.summary : null;
}

const XML_INDENT_UNITS: Record<XmlIndent, string> = {
  tab: '\t',
  '4': '    ',
  '2': '  ',
};

function resolveIndentUnit(indent: XmlIndent): string {
  return XML_INDENT_UNITS[indent];
}

function serializeAttributes(
  attrs: readonly XmlAttribute[],
  sortAttributes: boolean,
  wrapAttributes: boolean,
  indentPrefix: string,
  indentUnit: string,
): string {
  if (attrs.length === 0) return '';
  const list = sortAttributes
    ? [...attrs].sort((a, b) => a.name.localeCompare(b.name))
    : attrs;
  const formatted = list.map((a) => `${a.name}="${encodeXmlEntities(a.value)}"`);
  if (wrapAttributes && formatted.length > 3) {
    const sep = `\n${indentPrefix}${indentUnit}`;
    return sep + formatted.join(sep);
  }
  return ' ' + formatted.join(' ');
}

function isSingleLineTextToken(tok: XmlToken | undefined): tok is Extract<XmlToken, { type: 'text' }> {
  if (!tok || tok.type !== 'text') return false;
  return tok.raw.trim().length > 0 && !tok.raw.includes('\n');
}

function isInlineTextElement(tokens: readonly XmlToken[], idx: number): boolean {
  const close = tokens[idx + 2];
  if (close?.type !== 'closeTag') return false;
  return isSingleLineTextToken(tokens[idx + 1]);
}

interface FormatTokenRenderContext {
  readonly tokens: readonly XmlToken[];
  readonly unit: string;
  readonly opts: Required<XmlFormatOptions>;
}

function renderOpenTagFormatted(
  tok: Extract<XmlToken, { type: 'openTag' }>,
  i: number,
  depth: number,
  ctx: FormatTokenRenderContext,
  lines: string[],
): { readonly nextIndex: number; readonly nextDepth: number } {
  const pad = ctx.unit.repeat(depth);
  const attrStr = serializeAttributes(
    tok.attributes,
    ctx.opts.sortAttributes,
    ctx.opts.wrapAttributes,
    pad,
    ctx.unit,
  );
  if (tok.selfClosing) {
    lines.push(`${pad}<${tok.name}${attrStr}/>`);
    return { nextIndex: i + 1, nextDepth: depth };
  }
  if (isInlineTextElement(ctx.tokens, i)) {
    const textTok = ctx.tokens[i + 1] as Extract<XmlToken, { type: 'text' }>;
    lines.push(`${pad}<${tok.name}${attrStr}>${textTok.raw.trim()}</${tok.name}>`);
    return { nextIndex: i + 3, nextDepth: depth };
  }
  lines.push(`${pad}<${tok.name}${attrStr}>`);
  return { nextIndex: i + 1, nextDepth: depth + 1 };
}

function formatLeafTokenLine(
  tok: Exclude<XmlToken, { type: 'openTag' | 'closeTag' }>,
  pad: string,
  opts: Required<XmlFormatOptions>,
): string | null {
  if (tok.type === 'declaration') {
    return opts.preserveDeclaration ? tok.raw.trim() : null;
  }
  if (tok.type === 'comment') {
    return opts.stripComments ? null : `${pad}${tok.raw.trim()}`;
  }
  const trimmed = tok.raw.trim();
  return trimmed ? `${pad}${trimmed}` : null;
}

function renderNonOpenTagFormatted(
  tok: Exclude<XmlToken, { type: 'openTag' }>,
  i: number,
  depth: number,
  ctx: FormatTokenRenderContext,
  lines: string[],
): { readonly nextIndex: number; readonly nextDepth: number } {
  if (tok.type === 'closeTag') {
    const nextDepth = Math.max(0, depth - 1);
    lines.push(`${ctx.unit.repeat(nextDepth)}</${tok.name}>`);
    return { nextIndex: i + 1, nextDepth };
  }
  const line = formatLeafTokenLine(tok, ctx.unit.repeat(depth), ctx.opts);
  if (line !== null) lines.push(line);
  return { nextIndex: i + 1, nextDepth: depth };
}

/**
 * Pretty-prints an XML document with configurable indentation, attribute sorting,
 * comment stripping, attribute line-wrapping, and declaration preservation.
 */
export function formatXml(raw: string, options?: XmlFormatOptions): XmlFormatResult {
  const validation = validateXml(raw);
  if (!validation.valid) return { ok: false, error: validation.error };

  const resolvedOpts: Required<XmlFormatOptions> = { ...DEFAULT_FORMAT_OPTIONS, ...options };
  const { tokens } = tokenizeXml(raw);
  const ctx: FormatTokenRenderContext = {
    tokens,
    unit: resolveIndentUnit(resolvedOpts.indent),
    opts: resolvedOpts,
  };

  const lines: string[] = [];
  let depth = 0;
  let i = 0;
  while (i < tokens.length) {
    const tok = tokens[i]!;
    const step =
      tok.type === 'openTag'
        ? renderOpenTagFormatted(tok, i, depth, ctx, lines)
        : renderNonOpenTagFormatted(tok, i, depth, ctx, lines);
    i = step.nextIndex;
    depth = step.nextDepth;
  }

  return {
    ok: true,
    output: lines.join('\n'),
    summary: validation.summary,
  };
}

function renderMinifiedOpenTag(
  tok: Extract<XmlToken, { type: 'openTag' }>,
  opts: Required<XmlFormatOptions>,
): string {
  const attrStr = serializeAttributes(tok.attributes, opts.sortAttributes, false, '', '');
  return tok.selfClosing ? `<${tok.name}${attrStr}/>` : `<${tok.name}${attrStr}>`;
}

function renderMinifiedToken(tok: XmlToken, opts: Required<XmlFormatOptions>): string {
  if (tok.type === 'openTag') return renderMinifiedOpenTag(tok, opts);
  if (tok.type === 'closeTag') return `</${tok.name}>`;
  return formatLeafTokenLine(tok, '', opts) ?? '';
}

/**
 * Minifies an XML document onto a single compact line by removing insignificant
 * inter-tag whitespace (and optionally stripping comments).
 */
export function minifyXml(
  raw: string,
  options?: Pick<XmlFormatOptions, 'stripComments' | 'preserveDeclaration' | 'sortAttributes'>,
): XmlFormatResult {
  const validation = validateXml(raw);
  if (!validation.valid) return { ok: false, error: validation.error };

  const resolvedOpts: Required<XmlFormatOptions> = { ...DEFAULT_FORMAT_OPTIONS, ...options };
  const { tokens } = tokenizeXml(raw);
  const chunks = tokens
    .map((tok) => renderMinifiedToken(tok, resolvedOpts))
    .filter((s) => s.length > 0);

  return {
    ok: true,
    output: chunks.join(''),
    summary: validation.summary,
  };
}

function localTagName(tag: string): string {
  const colon = tag.indexOf(':');
  return colon === -1 ? tag : tag.slice(colon + 1);
}

function matchesTagName(nodeTag: string, stepTag: string): boolean {
  if (stepTag === '*' || nodeTag === stepTag) return true;
  return localTagName(nodeTag) === stepTag;
}

function collectDescendantsAndSelf(node: XmlTreeNode): XmlTreeNode[] {
  const out: XmlTreeNode[] = [node];
  for (const child of node.children) {
    out.push(...collectDescendantsAndSelf(child));
  }
  return out;
}

function evaluateChildNumericComparison(
  node: XmlTreeNode,
  childTag: string,
  op: string,
  rhs: number,
): boolean {
  const child = node.children.find((c) => matchesTagName(c.tag, childTag));
  if (!child) return false;
  const lhs = Number(child.text);
  if (op === '>') return lhs > rhs;
  if (op === '<') return lhs < rhs;
  return lhs === rhs;
}

function matchesPredicate(node: XmlTreeNode, pred: string, positionOneBased: number): boolean {
  const trimmed = pred.trim();
  if (/^\d+$/.test(trimmed)) {
    return positionOneBased === Number(trimmed);
  }
  const attrEq = /^@([\p{L}\p{N}_.:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')$/u.exec(trimmed);
  if (attrEq) {
    const expected = attrEq[2] ?? attrEq[3]!;
    return node.attributes.some((a) => a.name === attrEq[1] && a.value === expected);
  }
  const attrExists = /^@([\p{L}\p{N}_.:-]+)$/u.exec(trimmed);
  if (attrExists) {
    return node.attributes.some((a) => a.name === attrExists[1]);
  }
  const childCmp = /^([\p{L}\p{N}_.:-]+)\s*(>|<|=)\s*([0-9.]+)$/u.exec(trimmed);
  if (childCmp) {
    return evaluateChildNumericComparison(node, childCmp[1]!, childCmp[2]!, Number(childCmp[3]));
  }
  return false;
}

function parseStepSegment(rawStep: string): { readonly tag: string; readonly predicate: string | null } {
  const bracketIdx = rawStep.indexOf('[');
  if (bracketIdx === -1 || !rawStep.endsWith(']')) {
    return { tag: rawStep, predicate: null };
  }
  return {
    tag: rawStep.slice(0, bracketIdx),
    predicate: rawStep.slice(bracketIdx + 1, -1),
  };
}

function nextQuoteState(ch: string, quote: string | null): string | null {
  if (quote) return ch === quote ? null : quote;
  return ch === '"' || ch === "'" ? ch : null;
}

function splitXPathSteps(body: string): string[] {
  const steps: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let start = 0;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i]!;
    const wasQuoted = quote !== null;
    quote = nextQuoteState(ch, quote);
    if (wasQuoted || quote !== null) continue;
    depth = stepDelimiterDepth(depth, ch, '[', ']');
    if (ch === '/' && depth === 0) {
      if (i > start) steps.push(body.slice(start, i));
      start = i + 1;
    }
  }
  if (start < body.length) steps.push(body.slice(start));
  return steps;
}

function applySingleXPathStep(
  current: readonly XmlTreeNode[],
  rawStep: string,
  useCurrentDirectly: boolean,
): XmlTreeNode[] {
  const { tag, predicate } = parseStepSegment(rawStep);
  const candidates = useCurrentDirectly ? current : current.flatMap((n) => n.children);
  const tagMatched = candidates.filter((n) => matchesTagName(n.tag, tag));
  if (!predicate) return tagMatched;
  return tagMatched.filter((n, idx) => matchesPredicate(n, predicate, idx + 1));
}

function evaluatePathNodes(root: XmlTreeNode, pathExpr: string): XmlTreeNode[] {
  const trimmed = pathExpr.trim();
  const isDescendantStart = trimmed.startsWith('//');
  const body = isDescendantStart ? trimmed.slice(2) : trimmed.replace(/^\/+/, '');
  const rawSteps = splitXPathSteps(body);
  if (rawSteps.length === 0) return [root];

  let current: XmlTreeNode[] = isDescendantStart
    ? collectDescendantsAndSelf(root)
    : [root];

  rawSteps.forEach((rawStep, stepIdx) => {
    const { tag } = parseStepSegment(rawStep);
    const useCurrent = stepIdx === 0 && (isDescendantStart || matchesTagName(root.tag, tag));
    current = applySingleXPathStep(current, rawStep, useCurrent);
  });

  return current;
}

function extractAttributeMatches(nodes: readonly XmlTreeNode[], attrTarget: string): XPathMatchItem[] {
  const out: XPathMatchItem[] = [];
  for (const n of nodes) {
    for (const a of n.attributes) {
      if (attrTarget === '*' || a.name === attrTarget) {
        out.push({
          xpath: `${n.xpath}/@${a.name}`,
          nodeType: 'attribute',
          label: `@${a.name}`,
          value: a.value,
        });
      }
    }
  }
  return out;
}

function formatElementNodeMatchValue(node: XmlTreeNode): string {
  if (node.text) return node.text;
  if (node.cdata.length > 0) return node.cdata.join(' ');
  return `(${node.children.length} children)`;
}

/**
 * Evaluates a lightweight XPath 1.0 expression against an `XmlTreeNode` hierarchy
 * (supporting `/a/b`, `//tag`, predicates `[@attr='val']`, `[1]`, `[price>100]`,
 * attribute axes `/@attr` and `//@attr`, and `count(...)`).
 */
export function evaluateSimpleXPath(root: XmlTreeNode, expr: string): readonly XPathMatchItem[] {
  const trimmed = expr.trim();
  if (!trimmed) return [];

  const countMatch = /^count\((.+)\)$/i.exec(trimmed);
  if (countMatch) {
    const innerNodes = evaluatePathNodes(root, countMatch[1]!);
    return [{ xpath: trimmed, nodeType: 'scalar', label: 'count()', value: String(innerNodes.length) }];
  }

  if (trimmed.startsWith('//@')) {
    return extractAttributeMatches(collectDescendantsAndSelf(root), trimmed.slice(3).trim());
  }

  const attrSlashIdx = trimmed.lastIndexOf('/@');
  if (attrSlashIdx !== -1) {
    const elementPath = trimmed.slice(0, attrSlashIdx) || '/';
    const attrName = trimmed.slice(attrSlashIdx + 2).trim();
    return extractAttributeMatches(evaluatePathNodes(root, elementPath), attrName);
  }

  return evaluatePathNodes(root, trimmed).map((n) => ({
    xpath: n.xpath,
    nodeType: 'element',
    label: `<${n.tag}>`,
    value: formatElementNodeMatchValue(n),
  }));
}

/**
 * Flattens and filters an `XmlTreeNode` hierarchy by a case-insensitive search query
 * matching tag names, attribute names/values, text content, or CDATA sections.
 */
export function filterXmlTreeNodes(root: XmlTreeNode, query: string): readonly XmlTreeNode[] {
  const all = collectDescendantsAndSelf(root);
  const needle = query.trim().toLowerCase();
  if (!needle) return all;
  return all.filter((n) => {
    if (n.tag.toLowerCase().includes(needle) || n.text.toLowerCase().includes(needle)) {
      return true;
    }
    if (n.cdata.some((c) => c.toLowerCase().includes(needle))) {
      return true;
    }
    return n.attributes.some(
      (a) => a.name.toLowerCase().includes(needle) || a.value.toLowerCase().includes(needle),
    );
  });
}

function parseBooleanQuery(val: string | null): boolean | null {
  if (val === 'true' || val === '1') return true;
  if (val === 'false' || val === '0') return false;
  return null;
}

/**
 * Parses URL query parameters (`?mode=...&indent=...&sortAttrs=...&stripComments=...&wrapAttrs=...`).
 */
export function parseXmlUrlParams(search: string): {
  readonly mode: XmlMode | null;
  readonly indent: XmlIndent | null;
  readonly sortAttrs: boolean | null;
  readonly stripComments: boolean | null;
  readonly wrapAttrs: boolean | null;
} {
  const params = new URLSearchParams(search);
  const rawMode = params.get('mode') as XmlMode | null;
  const rawIndent = params.get('indent') as XmlIndent | null;
  return {
    mode: rawMode && VALID_MODES.has(rawMode) ? rawMode : null,
    indent: rawIndent && VALID_INDENTS.has(rawIndent) ? rawIndent : null,
    sortAttrs: parseBooleanQuery(params.get('sortAttrs')),
    stripComments: parseBooleanQuery(params.get('stripComments')),
    wrapAttrs: parseBooleanQuery(params.get('wrapAttrs')),
  };
}
