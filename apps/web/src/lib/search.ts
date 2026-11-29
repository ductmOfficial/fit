/** Lower case without diacritics, so "day nguc" finds "Đẩy ngực". */
export function normalizeForSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .trim();
}

/** True when every word of `query` appears in one of `fields`. An empty query matches. */
export function matchesQuery(query: string, fields: readonly string[]): boolean {
  const words = normalizeForSearch(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = fields.map(normalizeForSearch).join(" ");
  return words.every((word) => haystack.includes(word));
}
