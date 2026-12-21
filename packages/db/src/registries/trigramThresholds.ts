/**
 * @atlas
 * @kind registry
 * @partOf infrastructure:prisma
 * @uses none
 */

// pg_trgm's cut-offs, set on every connection at startup: `similar` (`%`) matches at or above
// `similarity`, `wordSimilar` (`<%`) at or above `wordSimilarity`. These are Postgres's defaults;
// lower one only after measuring what a real route misses.
export const TRIGRAM_THRESHOLDS = {
  similarity: 0.3,
  wordSimilarity: 0.6,
} as const;
