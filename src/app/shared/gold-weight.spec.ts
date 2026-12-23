import {
  checkedGoldWeight,
  displayGoldWeight,
  formatGoldWeight,
  parseGoldWeight,
} from './gold-weight';
import { createHolding, reviewItem } from '../review/holding-form';

describe('gold weight', () => {
  it('round trips exact grams and milligrams with either decimal separator', () => {
    expect(parseGoldWeight('31,103')).toBe(31103);
    expect(parseGoldWeight('31.103')).toBe(31103);
    expect(parseGoldWeight('20')).toBe(20000);
    expect(parseGoldWeight('0.001')).toBe(1);
    expect(parseGoldWeight(',5')).toBe(500);
    expect(parseGoldWeight(' 25.10 ')).toBe(25100);
    expect(formatGoldWeight(31103)).toBe('31.103');
    expect(formatGoldWeight(20000)).toBe('20');
    expect(displayGoldWeight(25100)).toBe('25.1 g');
    expect(parseGoldWeight(formatGoldWeight(Number.MAX_SAFE_INTEGER))).toBe(
      Number.MAX_SAFE_INTEGER,
    );
  });
  it('keeps an unknown weight distinct from zero', () => {
    expect(parseGoldWeight('')).toBeNull();
    expect(parseGoldWeight('  ')).toBeNull();
    expect(formatGoldWeight(null)).toBe('');
    expect(displayGoldWeight(null)).toBe('Not recorded');
    for (const weight of ['0', '0.000', '-1', '31.1031', '1e3', '1,000.5', '9007199254740.992']) {
      expect(() => parseGoldWeight(weight)).toThrow();
    }
    expect(() => checkedGoldWeight(1.5)).toThrow();
  });
  it('requires the gold total even with weight, allows explicit zero and omits hidden weight for other categories', () => {
    const row = createHolding('gold', '2026-01-01');
    row.form.patchValue({ name: 'Gold', weightGrams: '31,103' });
    expect(row.form.invalid).toBe(true);
    row.form.controls.amount.setValue('0');
    expect(row.form.valid).toBe(true);
    expect(reviewItem(row)).toMatchObject({ amount: 0, weight_mg: 31103 });
    row.form.controls.weightGrams.setValue('31.1031');
    expect(row.form.invalid).toBe(true);
    row.form.controls.category.setValue('cash');
    expect(row.form.valid).toBe(true);
    expect(reviewItem(row)).not.toHaveProperty('weight_mg');
    row.form.controls.category.setValue('gold');
    row.form.controls.weightGrams.setValue('');
    expect(row.form.valid).toBe(true);
    expect(reviewItem(row)).toMatchObject({ amount: 0, weight_mg: null });
  });
});
