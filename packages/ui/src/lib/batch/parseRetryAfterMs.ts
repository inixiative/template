/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui, primitive:batch
 * @uses none
 */

// why: matches apiRateLimit's 1-second window when a 429 omits or sends an unparseable Retry-After
const DEFAULT_RETRY_AFTER_MS = 1_000;
// why: setTimeout overflows signed 32-bit delays (> 2^31 - 1 ms) to 1ms and fires immediately
const MAX_SET_TIMEOUT_MS = 2_147_483_647;

export const parseRetryAfterMs = (header: string | null): number => {
  if (!header) return DEFAULT_RETRY_AFTER_MS;
  const trimmed = header.trim();
  if (!trimmed || /^[+-]/.test(trimmed)) return DEFAULT_RETRY_AFTER_MS;

  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const ms = Math.round(Number(trimmed) * 1_000);
    return Number.isFinite(ms) && ms <= MAX_SET_TIMEOUT_MS ? ms : DEFAULT_RETRY_AFTER_MS;
  }

  const targetMs = Date.parse(trimmed);
  if (Number.isNaN(targetMs)) return DEFAULT_RETRY_AFTER_MS;
  const delayMs = Math.max(0, targetMs - Date.now());
  return delayMs <= MAX_SET_TIMEOUT_MS ? delayMs : DEFAULT_RETRY_AFTER_MS;
};
