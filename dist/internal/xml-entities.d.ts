/**
 * xml-entities.ts — Pure XML text-entity encode/decode.
 *
 * Shared by any tool that hand-parses or hand-writes small XML text nodes
 * (OOXML property parts, spreadsheet cell values…) without pulling in a full
 * XML/DOM parser. Only the five predefined entities plus numeric character
 * references are handled — these text nodes never carry markup.
 */
/** Decodes `&amp; &lt; &gt; &quot; &apos;` and numeric char refs in a single pass. */
export declare function decodeXmlEntities(s: string): string;
/** Encodes the five characters that are unsafe inside XML text/attributes. */
export declare function encodeXmlEntities(s: string): string;
/** Escapes `&`, `<`, and `>` for WebVTT cue text without mangling apostrophes/quotes. */
export declare function escapeVttCueText(s: string): string;
