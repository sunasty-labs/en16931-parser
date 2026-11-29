/**
 * xml-entities.ts — Pure XML text-entity encode/decode.
 *
 * Shared by any tool that hand-parses or hand-writes small XML text nodes
 * (OOXML property parts, spreadsheet cell values…) without pulling in a full
 * XML/DOM parser. Only the five predefined entities plus numeric character
 * references are handled — these text nodes never carry markup.
 */
const NAMED_XML_ENTITIES = {
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    amp: '&',
};
/**
 * Keeps numeric character references that are zero, UTF-16 surrogates
 * (U+D800..U+DFFF), or above U+10FFFF verbatim instead of throwing or
 * emitting invalid XML / lone surrogate code units.
 */
function codePointOrKeep(raw, code) {
    if (code <= 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) {
        return raw;
    }
    return String.fromCodePoint(code);
}
function resolveXmlEntityMatch(raw, hex, dec, named) {
    if (hex !== undefined)
        return codePointOrKeep(raw, parseInt(hex, 16));
    if (dec !== undefined)
        return codePointOrKeep(raw, parseInt(dec, 10));
    return NAMED_XML_ENTITIES[named];
}
/** Decodes `&amp; &lt; &gt; &quot; &apos;` and numeric char refs in a single pass. */
export function decodeXmlEntities(s) {
    return s.replace(/&(?:#x([0-9a-fA-F]+)|#(\d+)|(lt|gt|quot|apos|amp));/g, (raw, hex, dec, named) => resolveXmlEntityMatch(raw, hex, dec, named));
}
/** Encodes the five characters that are unsafe inside XML text/attributes. */
export function encodeXmlEntities(s) {
    return s
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}
/** Escapes `&`, `<`, and `>` for WebVTT cue text without mangling apostrophes/quotes. */
export function escapeVttCueText(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
