const ZHENYA_REGEX = /(^|[^\p{L}\p{N}_])(женя|жень|жен[её]к)(?=$|[^\p{L}\p{N}_])/giu;

export function countZhenyaMentions(text: string): number {
  return Array.from(text.matchAll(ZHENYA_REGEX)).length;
}
