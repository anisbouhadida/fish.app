import type { Category } from './holding-category';
import type { Currency } from './money';

export interface NamedHolding {
  holding_id: string;
  name: string;
  category: Category;
  currency: Currency;
}

export function holdingReferences(
  rows: readonly (Omit<NamedHolding, 'category'> & { category?: Category })[],
) {
  const references = new Map<string, string>();
  const groups = new Map<string, Set<string>>();
  for (const { holding_id, name, category, currency } of rows) {
    const key = [currency, category, name.normalize().trim().replace(/\s+/gu, ' ')].join(' · ');
    const ids = groups.get(key) ?? new Set<string>();
    ids.add(holding_id);
    groups.set(key, ids);
  }
  for (const ids of groups.values()) {
    if (ids.size < 2) continue;
    const prefixes = new Set(Array.from(ids, (id) => id.slice(0, 8)));
    for (const id of ids) {
      const reference = prefixes.size === ids.size ? id.slice(0, 8) : id;
      references.set(id, reference);
    }
  }
  return references;
}
