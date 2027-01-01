import { currencyChoices, type Currency } from './money';
import { PRIMARY_OUTLET, type UrlTree } from '@angular/router';
import { currentMonth, validMonth } from '../budget/budget-model';

export function section(url: UrlTree) {
  return url.root.children[PRIMARY_OUTLET]?.segments[0]?.path ?? '';
}

export function loadingPage(url: UrlTree, visible: readonly Currency[] = ['EUR', 'DZD']) {
  const params = url.queryParamMap;
  const view = params.get('view');
  const month = params.get('month');
  const choice = params.get('currency');
  const requested = choice === 'EUR' || choice === 'DZD' ? choice : null;
  const context = {
    month: validMonth(month) ? month : currentMonth(),
    currency: requested ?? visible[0],
    choices: currencyChoices(visible, requested),
  };
  const path = section(url);
  const legacySavings = path === 'budget' && (view === 'savings' || view === 'emergency');
  switch (legacySavings ? 'savings' : path) {
    case 'profile':
    case 'settings':
      return { ...context, title: $localize`Account`, kind: path } as const;
    case 'review':
      if (params.get('saved'))
        return { ...context, title: $localize`Saved review`, kind: 'receipt' } as const;
      if (view === 'balances')
        return { ...context, title: $localize`Balances`, kind: 'balances' } as const;
      if (view === 'history')
        return { ...context, title: $localize`History`, kind: 'history' } as const;
      return { ...context, title: $localize`Net worth`, kind: 'worth' } as const;
    case 'budget':
      return {
        ...context,
        title: $localize`Monthly budget`,
        kind: view === 'actuals' ? 'actuals' : 'plan',
      } as const;
    case 'savings':
      return {
        ...context,
        title: $localize`Savings`,
        kind: view === 'emergency' ? 'emergency' : 'savings',
      } as const;
    default:
      return { ...context, title: $localize`Overview`, kind: 'overview' } as const;
  }
}

export type LoadingPage = ReturnType<typeof loadingPage>;
