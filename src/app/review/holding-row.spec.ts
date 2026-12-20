import { createHolding, reviewItem } from './holding-form';

describe('holding inputs', () => {
  it('allows zero cash and requires bank details only for accounts', () => {
    const row = createHolding('cash', '2026-01-01');
    row.form.patchValue({ name: 'Pocket', amount: '0' });
    expect(row.form.valid).toBe(true);
    expect(reviewItem(row).amount).toBe(0);
    row.form.controls.category.setValue('bank');
    expect(row.form.valid).toBe(false);
    row.form.patchValue({ institution: 'Bank', accountType: 'Checking' });
    expect(row.form.valid).toBe(true);
  });
  it('checks the debt portion against the outstanding amount', () => {
    const row = createHolding('long_term_debt', '2026-01-01');
    row.form.patchValue({ name: 'Loan', amount: '20', due: '21' });
    expect(row.form.invalid).toBe(true);
    row.form.patchValue({ due: '0' });
    expect(row.form.valid).toBe(true);
    row.form.patchValue({ amount: '-10' });
    expect(row.form.invalid).toBe(true);
  });
});
