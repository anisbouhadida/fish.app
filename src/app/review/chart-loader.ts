type ChartModule = typeof import('../shared/finance-chart');
let chartAttempt = 0;

// Share the preload with the chart and keep a successful retry for later visits.
let chart: Promise<ChartModule['FinanceChart']> | undefined;

export function loadChart(retry: boolean) {
  return (chart ??= importChart(retry).catch((error: unknown) => {
    chart = undefined;
    throw error;
  }));
}

export function prepareChart() {
  void loadChart(false).catch(() => undefined);
}

async function importChart(retry: boolean) {
  try {
    return (await import('../shared/finance-chart')).FinanceChart;
  } catch (error) {
    // Chromium caches failed module fetches. On explicit retry only, give the
    // same local build chunk a fresh module URL without reloading the page.
    if (!retry || !(error instanceof TypeError)) throw error;
    const url = /^Failed to fetch dynamically imported module: (\S+)$/.exec(error.message)?.[1];
    const file = url?.split('/').pop();
    if (!file || !/^chunk-[\w-]+\.js$/.test(file)) throw error;
    const chunk = new URL(file, document.baseURI);
    if (chunk.origin !== location.origin || chunk.href !== url) throw error;
    chunk.searchParams.set('retry', String(++chartAttempt));
    const module: ChartModule = await import(/* @vite-ignore */ chunk.href);
    if (!module.FinanceChart) throw error;
    return module.FinanceChart;
  }
}
