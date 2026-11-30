import { Pipe, PipeTransform } from '@angular/core';

// Named entities seen in the Food.com data, plus common typographic ones.
const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  deg: '°',
  hellip: '…',
  mdash: '—',
  ndash: '–',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  frac12: '½',
  frac14: '¼',
  frac34: '¾',
  copy: '©',
  reg: '®',
  trade: '™',
  eacute: 'é',
  egrave: 'è',
  ecirc: 'ê',
  aacute: 'á',
  agrave: 'à',
  iacute: 'í',
  oacute: 'ó',
  uacute: 'ú',
  ntilde: 'ñ',
  ccedil: 'ç',
  uuml: 'ü',
  ouml: 'ö',
  auml: 'ä',
};

const ENTITY = /&(#\d+|#x[0-9a-f]+|[a-z][a-z0-9]*);/gi;

// Turns "weren&#039;t" into "weren't" and "&lt;br/&gt;" into a line break.
// The result is plain text: it is shown with {{ }} interpolation (never innerHTML),
// so decoded "<script>" would just be displayed as text, not run.
// Each entity is decoded once, so "&amp;lt;" correctly becomes "&lt;", not "<".
export function decodeEntities(text: string): string {
  const decoded = text.replace(ENTITY, (match, code: string) => {
    if (code[0] === '#') {
      const isHex = code[1] === 'x' || code[1] === 'X';
      const point = parseInt(code.slice(isHex ? 2 : 1), isHex ? 16 : 10);
      return Number.isFinite(point) && point > 0 && point <= 0x10ffff
        ? String.fromCodePoint(point)
        : match;
    }
    return NAMED_ENTITIES[code.toLowerCase()] ?? match;
  });
  // Food.com comments use <br/> for new lines; show them with white-space: pre-line.
  return decoded.replace(/<br\s*\/?>/gi, '\n');
}

@Pipe({ name: 'decodeEntities' })
export class DecodeEntitiesPipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    return value ? decodeEntities(value) : '';
  }
}
