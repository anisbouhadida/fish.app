// Values are stored as integer milligrams, with null for an unknown weight.
export function checkedGoldWeight(milligrams: number): number {
  if (!Number.isSafeInteger(milligrams) || milligrams <= 0) {
    throw new RangeError($localize`Gold weight must be positive and within the supported range.`);
  }
  return milligrams;
}

export function parseGoldWeight(grams: string): number | null {
  const value = grams.trim();
  if (!value) return null;
  const match = /^(\d*)(?:[.,](\d{1,3}))?$/.exec(value);
  if (!match) throw new Error($localize`Use a positive weight with up to three decimal places.`);
  return checkedGoldWeight(Number(match[1] + (match[2] ?? '').padEnd(3, '0')));
}

export function formatGoldWeight(milligrams: number | null | undefined): string {
  if (milligrams == null) return '';
  const digits = checkedGoldWeight(milligrams).toString().padStart(4, '0');
  const fraction = digits.slice(-3).replace(/0+$/, '');
  return digits.slice(0, -3) + (fraction ? '.' + fraction : '');
}

export function displayGoldWeight(milligrams: number | null | undefined): string {
  return milligrams == null ? $localize`Not recorded` : formatGoldWeight(milligrams) + ' g';
}
