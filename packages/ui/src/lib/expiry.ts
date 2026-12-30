/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
export const HOUR_MS = 3_600_000;
export const DAY_MS = 86_400_000;

export type ExpiryInput = string | { relativeMs: number } | null;

export type ExpiryPreset<TValue extends string = string> = {
  value: TValue;
  label: string;
  relativeMs: number | null;
};

export const expiryPresetToInput = <TValue extends string>(
  presets: readonly ExpiryPreset<TValue>[],
  value: TValue,
): ExpiryInput => {
  const preset = presets.find((entry) => entry.value === value);
  if (!preset || preset.relativeMs === null) return null;
  return { relativeMs: preset.relativeMs };
};

export const formatRelativeExpiry = (relativeMs: number): string => {
  if (relativeMs % DAY_MS === 0) {
    const days = relativeMs / DAY_MS;
    return days === 1 ? '1 day' : `${days} days`;
  }
  if (relativeMs % HOUR_MS === 0) {
    const hours = relativeMs / HOUR_MS;
    return hours === 1 ? '1 hour' : `${hours} hours`;
  }
  const minutes = Math.max(1, Math.round(relativeMs / 60_000));
  return minutes === 1 ? '1 minute' : `${minutes} minutes`;
};
