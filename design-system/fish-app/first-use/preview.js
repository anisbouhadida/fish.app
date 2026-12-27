// Design study only. All scenarios are fixed examples, with no storage or connection to Fish.app.
const $ = (selector) => document.querySelector(selector);
const scenario = $('#scenario');
const screenChoice = $('#screen');
const main = $('main');
const pages = {
  overview: 'Overview',
  worth: 'Net worth',
  balances: 'Balances',
  history: 'History',
  plan: 'Plan',
  actuals: 'Actuals',
  savings: 'Savings',
  emergency: 'Emergency fund',
  receipt: 'Saved review',
  boot: 'Workspace',
};
const budgets = ['plan', 'actuals', 'savings', 'emergency'];
const button = (title, action, cls = '') =>
  `<button class="${cls}" data-action="${action}">${title}</button>`;
const link = (title, page, cls = '') => `<a class="${cls}" href="#${page}">${title}</a>`;
const row = (left, right, cls = '') => `<div class="row ${cls}">${left}${right}</div>`;
const line = (title, value) =>
  `<div class="line"><span>${title}</span><strong>${value}</strong></div>`;
const dash = (text = 'Not available') =>
  `<span aria-hidden="true">—</span><span class="sr">${text}</span>`;
const amount = (value, unit = 'EUR', size = '') =>
  `<div class="amount ${size}">${unit ? '<small>' + unit + '</small> ' : ''}${value ?? dash()}</div>`;
const fact = (name, value) => `<dl><dt>${name}</dt><dd>${value ?? dash()}</dd></dl>`;
const facts = (...pairs) =>
  '<div class="facts">' + pairs.map((x) => fact(...x)).join('') + '</div>';
const detail = (label, content) => `<details><summary>${label}</summary>${content}</details>`;
const track = (p, purple = false) =>
  p == null
    ? '<div class="track absent" aria-hidden="true"></div>'
    : `<div class="track ${purple ? 'purple' : ''}" aria-hidden="true"><i style="width:${p}%"></i></div>`;
const field = (label, value = '', placeholder = 'Optional') =>
  `<label>${label}<input readonly inputmode="decimal" value="${value}" placeholder="${placeholder}"></label>`;
const table = (heads, rows, empty, cls = '') =>
  `<table class="table ${cls}"><thead><tr>${heads.map((h) => `<th scope="col" class="${cls && ['Assets', 'Liabilities'].includes(h) ? 'wide' : ''}">${h}</th>`).join('')}</tr></thead><tbody>${rows.length ? rows.map((cells) => '<tr>' + cells.map((value, i) => (i === 0 ? `<th scope="row">${value}</th>` : `<td class="${cls && [1, 2].includes(i) ? 'wide' : ''}" data-label="${heads[i]}">${value}</td>`)).join('') + '</tr>').join('') : `<tr><td class="blank" colspan="${heads.length}">${empty}</td></tr>`}</tbody></table>`;
let currency = 'EUR',
  month = '2026-12',
  page,
  state,
  when,
  year;
function sample() {
  const december = month === '2026-12';
  const partial = mode === 'partial';
  const error = mode === 'failed' || mode.endsWith('-error');
  const loading = mode === 'loading' || mode.endsWith('-loading');
  const blocked = error || loading;
  const full = blocked || ['full', 'next', 'chart'].includes(mode);
  const balance = !['empty', 'plan'].includes(mode);
  const scope = mode.split('-')[0];
  const pendingPlan =
    blocked &&
    (page === 'overview'
      ? !['worth', 'savings'].includes(scope)
      : ['plan', 'actuals'].includes(page));
  const plan = (partial || full || mode === 'plan') && december && !pendingPlan;
  return {
    plan,
    balance,
    error,
    loading,
    blocked,
    full,
    partial,
    pendingPlan,
    scope,
    position: balance && currency === 'EUR',
    illustrated: mode === 'empty',
    complete: plan && full,
    reported: plan && partial,
    entry: december && (full || partial),
    yearly: year === '2026' && (full || partial),
    canCopy: month === '2027-01' && (full || partial || mode === 'plan'),
  };
}
const selectCurrency = () =>
  `<div class="choices" role="group" aria-label="Net worth currency">${['EUR', 'DZD'].map((c) => `<button data-action="${c}" aria-pressed="${c === currency}">${c}</button>`).join('')}</div>`;
// The offline review uses a rolling list of sample months in the same language as its captions.
const monthFormat = new Intl.DateTimeFormat('en-GB', {
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
function selectMonth() {
  const choices = {};
  const date = new Date(month + '-01T12:00:00Z');
  date.setUTCMonth(date.getUTCMonth() - 12);
  for (let i = 0; i < 25; i++) {
    if (date.getUTCFullYear() > 0 && date.getUTCFullYear() <= 9999) {
      choices[date.toISOString().slice(0, 7)] = monthFormat.format(date);
    }
    date.setUTCMonth(date.getUTCMonth() + 1);
  }
  return `<label class="month">${page === 'overview' ? 'Budget month' : 'Month'}<select id="month">${options(choices, month)}</select></label>`;
}

// All product illustrations go through this table. Section content provides the meaning.
const variants = {
  dive: { empty: 'still', loading: 'dive', failed: 'turn' },
  turn: { empty: 'still', loading: 'turn', failed: 'dive' },
};
const names = { dive: 'A · Dive', turn: 'B · Turn' };
let series = 'turn';

const artwork = {
  still: 'silk-still.webp',
  dive: 'silk-dive.webp',
  turn: 'silk-turn.webp',
};
// A broken stroke and two beads of ink follow the curve of the fins, behind the drawing.
const course =
  'M469 318 C604 276 663 126 475 46 C327 -17 102 46 71 190 C47 302 212 374 385 339 Q432 330 469 318 Z';
const wake = `<svg class="wake" viewBox="0 0 660 440" focusable="false" aria-hidden="true">
   <path d="${course}" pathLength="100" stroke-width="4.5" stroke-dasharray="10 90" />
   <path d="${course}" pathLength="100" stroke-width="9" stroke-dasharray="0 11.5 0.4 88.1" />
   <path d="${course}" pathLength="100" stroke-width="6" stroke-dasharray="0 13.3 0.1 86.6" />
 </svg>`;
function spot(mode, style = series) {
  const pose = variants[style][mode];
  return `<span aria-hidden="true" data-state="${mode}" class="spot ${pose}"><img src="${artwork[pose]}" width="660" height="440" alt="">${mode === 'loading' && pose === 'turn' ? wake : ''}</span>`;
}
function illustration(mode, title, note = '', action = '') {
  return `<div class="lead answer">${spot(mode)}<div><strong class="${mode === 'failed' ? 'error' : ''}">${title}</strong>${note ? '<p>' + note + '</p>' : ''}${action}</div></div>`;
}
const arrow =
  '<svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 12h15m-6-7 7 7-7 7"/></svg>';
const play =
  '<svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" fill="currentColor"><path d="M3 1 15 8 3 15z"/></svg>';
const samples = {
  overview: ['No balances or budget yet', 'the budget'],
  worth: ['No balances yet', 'balances'],
  balances: ['No assets or debts yet', 'balances'],
  history: ['No balance history yet', 'balance history'],
  plan: ['No allocations yet', 'the plan'],
  actuals: ['No spending categories', 'spending'],
  savings: ['No place to record savings yet', 'savings'],
  emergency: ['No expenses planned', 'the emergency fund'],
};
const options = (items, current) =>
  Object.entries(items)
    .map(
      ([k, title]) => `<option value="${k}" ${k === current ? 'selected' : ''}>${title}</option>`,
    )
    .join('');
const screenOptions = Object.fromEntries(Object.keys(samples).map((k) => [k, pages[k]]));
let plate = 'overview';
function pairStudy() {
  const cell = (style, mode) =>
    `<button data-series="${style}" data-mode="${mode}" aria-label="Open ${names[style]}, ${mode === 'failed' ? 'error' : 'loading'} in Overview" class="swatch"><span class="print">${spot(mode, style)}</span></button>`;
  const band = (mode, title, copy) => `<div class="pair-band ${mode}">
     <div class="row-note"><h2>${title}</h2><p>${copy}</p></div>
     ${cell('dive', mode)}${cell('turn', mode)}
  </div>`;
  const edition = (style) =>
    `<a class="edition" data-edition="${style}" href="#art">${names[style]} to load ${arrow}</a>`;
  return `<div class="folio duet">
    <div class="row signature">
      <span class="brand"><img src="../../../public/fish.svg" alt="" width="36" height="26">Fish.app</span>
      <button data-action="reference">Sign-in artwork</button>
      <a href="#art" class="close-board">All states ${arrow}</a>
    </div>
    <div class="row folio-title">
      <h1>Silk</h1>
      <button class="primary" data-action="duet">${play} Play both</button>
    </div>
    <div class="pair-labels">${edition('dive')}${edition('turn')}</div>
    ${band('loading', 'Loading', 'Loading the budget…')}
    ${band('failed', 'Error', 'Couldn’t load the budget.')}
    <div class="row folio-foot"><p>Choose a drawing to try it in Overview.</p><a href="#art">See the empty state ${arrow}</a></div>
  </div>`;
}

const theater = $('#duet');
let swapTimer, endTimer;
function stopPair() {
  clearTimeout(swapTimer);
  clearTimeout(endTimer);
}
function playBoth() {
  stopPair();
  const step = (pose) => {
    const message =
      pose === 'failed'
        ? 'Couldn’t load the budget.'
        : pose === 'loading'
          ? 'Loading the budget…'
          : 'Left to allocate';
    $('#pair-status').textContent = message;
    const stage = $('#takes');
    stage.innerHTML = Object.keys(names)
      .map(
        (style) => `<section>
      <h3>${names[style]} to load</h3>
      <div class="take-art">${pose === 'full' ? amount('1,400.00', 'EUR', 'medium') : spot(pose, style)}</div>
      <strong class="${pose === 'failed' ? 'error' : ''}">${message}</strong><p>December 2026</p>
    </section>`,
      )
      .join('');
    if (pose === 'loading')
      stage
        .querySelectorAll('.spot')
        .forEach((fish, i) => transitionArt('failed', fish, Object.keys(names)[i]));
    if (pose === 'full') stage.classList.add('resolved');
    else stage.classList.remove('resolved');
  };
  step('failed');
  if (!theater.open) theater.showModal();
  swapTimer = setTimeout(() => step('loading'), 1500);
  endTimer = setTimeout(() => step('full'), 3800);
}
theater.onclose = () => {
  stopPair();
  $('#takes').replaceChildren();
};
$('#replay').onclick = playBoth;
const editionOptions = () => options(names, series);

function gallery() {
  const [empty, resource] = samples[plate];
  const sample = (mode, label, caption) =>
    `<button type="button" class="study" data-mode="${mode}">
      <span class="print">${spot(mode)}</span>
      <span class="caption"><span>${label} ${arrow}</span><small>${caption}</small></span>
    </button>`;
  return `<div class="folio">
    <div class="row signature">
      <span class="brand"><img src="../../../public/fish.svg" alt="" width="36" height="26">Fish.app</span>
      <a href="#motion">Compare</a>
      <a href="#${lastView || plate}" class="close-board">${lastView ? 'Back to preview' : 'Open preview'} ${arrow}</a>
    </div>
    <div class="row folio-title">
      <h1>Silk</h1>
      <div class="board-controls"><select aria-label="Loading illustration" id="style-choice">${editionOptions()}</select><select aria-label="Preview in" id="plate">${options(screenOptions, plate)}</select></div>
    </div>
    <div class="plates">
      ${sample('empty', 'Empty', empty)}
      ${sample('loading', 'Loading', 'Loading ' + resource + '…')}
      ${sample('failed', 'Error', 'Couldn’t load ' + resource + '.')}
    </div>
    <div class="row folio-foot">
      <p>Select a drawing to open ${pages[plate]} in that state.</p>
      <button class="primary" data-action="play">${play} Play retry</button>
    </div>
    </div>`;
}
function requestMessage(resource, scope = '') {
  return illustration(
    state.loading ? 'loading' : 'failed',
    state.loading ? 'Loading ' + resource + '…' : 'Couldn’t load ' + resource + '.',
    scope,
    state.error ? button('Try again', 'retry', 'secondary') : '',
  );
}
function pendingValue() {
  return state.loading
    ? '<span class="pending" aria-hidden="true"></span><span class="sr">Loading</span>'
    : dash('Unavailable');
}

const answer = (label, value, caption, unit = 'EUR') =>
  `<div class="answer"><strong>${label}</strong>${amount(value, unit)}<p>${caption}</p></div>`;
function worthAnswer() {
  if (state.position)
    return answer(
      'As of 27 Dec 2026',
      state.full ? '5,000.00' : '750.00',
      state.full ? '<b>+EUR 200.00</b> since last update' : 'First balance saved',
    );

  return answer('Current net worth', null, 'No balances in ' + currency + '.', currency);
}
function planAnswer() {
  if (state.pendingPlan)
    return illustration(
      state.loading ? 'loading' : 'failed',
      state.loading ? 'Loading the budget…' : 'Couldn’t load the budget.',
      when,
    );
  if (state.plan) return answer('Left to allocate', '1,400.00', 'EUR 1,400.00 allocated');

  return answer('Left to allocate', null, 'No plan for ' + when + '.', '');
}
function outcome(title, action, value, percent, reason, purple, unavailable = false) {
  return `<section>${row('<h2>' + title + '</h2>', action)}
    ${row(amount(unavailable ? pendingValue() : value, value == null ? '' : 'EUR', 'medium'), percent == null ? '' : `<strong class="percent">${percent}%</strong>`)}
    ${track(percent, purple)}<p>${reason}</p></section>`;
}
function firstVisit() {
  return `<div class="welcome">
    ${spot('empty')}
    <section>
      ${row('<h2>Net worth</h2>', selectCurrency())}
      <div><h3>No balances yet</h3><p>Add what you own or owe to see your net worth.</p></div>
      <div class="actions">${link('Add balance', 'balances', 'primary')}${link('View breakdown', 'worth')}</div>
    </section>
    <section>
      ${row('<h2>Monthly budget</h2>', selectMonth())}
      <div><h3>No plan yet</h3><p>Enter your expected or received pay to plan the month.</p></div>
      ${row(link('Start plan', 'plan', 'primary'), button('Last month', 'last'))}
    </section>
    </div>
    <div class="period first-month"><h2>${when}</h2>
      ${link('View actuals', 'actuals') + link('View savings', 'savings')}
    </div>`;
}
function overview() {
  const { position, plan, reported, complete, entry, full, loading, pendingPlan, scope } = state;
  if (state.illustrated) return firstVisit();
  const worthBlocked = scope === 'worth';
  const savingsBlocked = scope === 'savings';
  const netActions =
    worthBlocked && !loading
      ? button('Retry net worth', 'retry', 'primary')
      : position || worthBlocked
        ? link('View breakdown', 'worth', 'primary')
        : link('Add balance', 'balances', 'primary') + link('View breakdown', 'worth');
  const worthBody = worthBlocked
    ? illustration(
        loading ? 'loading' : 'failed',
        loading ? 'Loading net worth…' : 'Couldn’t load net worth.',
        currency,
      )
    : worthAnswer();
  const payLabel = plan ? (complete ? 'Received pay' : 'Expected pay') : 'Pay';
  const report = pendingPlan
    ? loading
      ? 'Spending budget'
      : 'Plan unavailable'
    : reported
      ? '1 of 3 categories reported'
      : complete
        ? 'Spending budget · EUR 1,000.00'
        : plan
          ? '0 of 3 categories reported'
          : 'No spending plan';
  const net = entry && full ? '320.00' : null;
  const savings =
    entry && !full
      ? 'EUR 8.00 interest only · Target EUR 400.00'
      : plan
        ? entry
          ? 'Savings target · EUR 400.00'
          : 'No entries · Target EUR 400.00'
        : entry
          ? loading
            ? 'Savings target ' + pendingValue()
            : 'Savings target unavailable'
          : 'No savings entries this month';
  const amountDue = plan ? 'EUR 2,800.00' : pendingPlan ? pendingValue() : null;
  return `<div class="split answers">
    <section>${row('<h2>Net worth</h2>', selectCurrency())}${worthBody}<div class="row"><div class="actions">${netActions}</div></div></section>
    <section>${row('<h2>Monthly budget</h2>', selectMonth())}${planAnswer()}
    ${row(pendingPlan && !loading ? button('Retry budget', 'retry', 'primary') : link(plan || pendingPlan ? 'Open plan' : 'Start plan', 'plan', 'primary'), button('Last month', 'last'))}</section>
  </div>
  <div class="period"><h2>${when}</h2>${fact(payLabel, amountDue)}${fact('Available after reserve', amountDue)}</div>
  <div class="split outcomes">
    ${outcome(reported ? 'Spent (partial)' : 'Spent', link('View actuals', 'actuals'), reported ? '0.00' : complete ? '950.00' : null, complete ? 95 : null, report, false, pendingPlan)}
    ${savingsBlocked ? '<section>' + row('<h2>Net savings</h2>', link('View savings', 'savings')) + requestMessage('savings', when) + '</section>' : outcome('Net savings', link('View savings', 'savings'), net, complete ? 80 : null, savings, true)}
  </div>`;
}
function plot() {
  if (!state.position) return state.illustrated ? `<div class="plot">${spot('empty')}</div>` : '';
  if (scenario.value === 'chart')
    return '<div class="plot chart-note"><p class="error">The chart is unavailable.</p><p>View history for the exact balances.</p></div>';
  const full = state.full;
  return `<figure class="plot">
    <svg viewBox="0 0 560 180" role="img" aria-label="${full ? 'EUR 4,800 on 15 December and EUR 5,000 on 27 December' : 'EUR 750 on 27 December'}">
    ${(full ? [5100, 5000, 4900, 4800, 4700] : [950, 850, 750, 650, 550]).map((v, i) => `<path stroke="#bdbac0" stroke-dasharray="4 3" d="M52 ${i * 32 + 12}H550"/><text fill="#54545c" x="44" text-anchor="end" y="${i * 32 + 17}" font-size="15">${v}</text>`).join('')}
    ${full ? '<path fill="#16181a10" d="M64 108L530 44V140H64Z"/><path fill="none" stroke="#16181a" stroke-width="3" d="M64 108L530 44"/><circle cx="64" cy="108" r="5"/><circle cx="530" cy="44" r="5"/><text x="52" y="168">15 Dec</text><text x="550" text-anchor="end" y="168">27 Dec</text>' : '<circle cx="300" cy="76" r="6"/><text x="300" y="168" text-anchor="middle">27 Dec</text>'}
    </svg></figure>`;
}
function indicator(label, value, reason) {
  return `<section class="indicator"><strong class="amount medium">${value ?? dash()}</strong><div><b>${label}</b><p>${reason}</p></div>
    <button aria-label="About ${label}" data-action="${label}"><span aria-hidden="true">i</span></button></section>`;
}
function worth() {
  const { position, full } = state;
  const group = (label, money, body) =>
    `<section>${row('<h2>' + label + '</h2>', amount(position ? money : null, currency, 'medium'))}${body}</section>`;
  return `<div class="trend">${worthAnswer()}${plot()}
    <div class="actions">${link('Manage balances', 'balances', 'primary')}${link('View history', 'history')}</div></div>
    <div class="split indicators">
    ${indicator('Solvency', position ? (full ? '92.59%' : '100%') : null, 'Share of assets left after debts')}
    ${indicator('Liquidity', position && full ? '13.5×' : null, position && !full ? 'No debt due within a year' : 'Cash coverage of debt due within a year')}</div>
    <div class="split details">
    ${group('Assets', full ? '5,400.00' : '750.00', position ? line('Liquid assets', full ? 'EUR 5,400.00' : 'EUR 750.00') : '<p class="plain">No assets recorded</p>')}
    ${group('Liabilities', full ? '400.00' : '0.00', position && full ? line('Current liabilities', 'EUR 400.00') : '<p class="plain">' + (position ? 'No outstanding liabilities' : 'No liabilities recorded') + '</p>')}
    </div>`;
}
function ledger() {
  const { full, position } = state;
  const group = (debt, exists) => `<section class="block">
    ${row('<h2>' + (debt ? 'Liabilities' : 'Assets') + ' <small>' + (exists ? 1 : 0) + '</small></h2>', button(debt ? '+ Add liability' : '+ Add asset', debt ? 'liability' : 'asset', 'secondary'))}
    ${table(
      [
        debt ? 'Liability' : 'Asset',
        'Type & institution',
        'Valuation date',
        'Balance (' + currency + ')',
        'Actions',
      ],
      exists
        ? [
            [
              debt ? 'Loan' : 'Wallet',
              debt ? 'Current liability' : 'Cash',
              '27 Dec 2026',
              debt ? '400.00' : full ? '5,400.00' : '750.00',
              `<div class="actions end">${button('Update', 'update')}${link('History', 'history')}${button('Close', 'close')}</div>`,
            ],
          ]
        : [],
      debt
        ? 'No liabilities recorded'
        : state.illustrated
          ? illustration('empty', 'No assets yet', 'Start with a balance you know.')
          : 'No assets recorded',
    )}
  </section>`;
  return (
    group(false, position) +
    group(true, position && full) +
    detail('Closed holdings · 0', '<p>No closed holdings in ' + currency + '.</p>')
  );
}
function historyPage() {
  const { full, position } = state;
  const data = full
    ? [
        ['27 Dec 2026', '5,400.00', '400.00', '5,000.00', '+200.00'],
        ['15 Dec 2026', '5,200.00', '400.00', '4,800.00', dash('No earlier date')],
      ]
    : [['27 Dec 2026', '750.00', '0.00', '750.00', dash('No earlier date')]];
  return table(
    ['Date', 'Assets', 'Liabilities', 'Net worth', 'Change'],
    position ? data : [],
    !state.illustrated
      ? 'No balances in ' + currency + '.'
      : illustration(
          'empty',
          'No balances in ' + currency + '.',
          'Your first balance starts the history.',
        ),
    'history',
  );
}
const categories = [
  ['Rent', '700.00', '700.00'],
  ['Food', '250.00', '250.00'],
  ['Transport', '50.00', '0.00'],
];
function planPage() {
  const { plan, reported, complete, canCopy } = state;
  const lines = plan ? [...categories, ['Savings', '400.00']] : [];
  return `<div class="workspace"><section class="block">
    ${row('<h2>Pay · EUR</h2>', canCopy ? button('Copy last month', 'copy', 'secondary') : '')}
    <div class="fields">${field('Expected pay', plan ? '2800.00' : '')}${field('Received pay', complete ? '2800.00' : '')}</div>
    ${row(detail('Pay and tax details', '<p>Currency · EUR</p><p>Annual tax reserve · ' + dash() + '</p>'), detail('Targets · 50/30/20', '<p>Needs 50% · Wants 30% · Savings and extra debt 20%</p>'))}
    <div class="block">
      ${row('<h2>Allocations · EUR</h2>', button('Add allocation', 'allocation'))}
      ${table(
        ['Category', 'Type', 'Planned amount'],
        lines.map(([cat, val], i) => [
          cat +
            ((complete && i < 3) || (reported && i === 2)
              ? '<br><small>Locked · Reported</small>'
              : ''),
          i === 3 ? 'Savings and investments' : 'Living expenses and essentials',
          'EUR ' + val,
        ]),
        illustration('empty', 'No allocations yet', 'Add a category to plan your pay.'),
      )}
    </div></section>
    <aside class="block"><h2>Left to allocate</h2>${amount(plan ? '1,400.00' : null)}
      ${line(complete ? 'Received pay' : 'Expected pay', plan ? 'EUR 2,800.00' : dash())}
      ${line('Monthly tax reserve', 'EUR 0.00')}
      ${line('Available after reserve', plan ? 'EUR 2,800.00' : dash())}
      ${line('Planned allocations', plan ? 'EUR 1,400.00' : 'EUR 0.00')}
      ${button('Save plan', 'saveplan', 'primary')}
    </aside></div>`;
}
function actuals() {
  const { plan, complete, reported } = state;
  const count = complete ? 3 : reported ? 1 : 0;
  const rows = plan
    ? categories.map(([category, val, actual], i) => {
        const saved = complete || (reported && i === 2);
        return [
          category,
          'EUR ' + val,
          `<input aria-label="Actual spend for ${category}" inputmode="decimal" readonly value="${saved ? actual : ''}" placeholder="Unreported">`,
          saved ? (i === 2 ? 'EUR 50.00 under plan' : 'On plan') : 'Not reported',
        ];
      })
    : [];
  const bars = rows
    .map(
      (
        [name],
        i,
      ) => `<div class="line"><span>${name}<br><small>${complete || (reported && i === 2) ? 'EUR ' + categories[i][2] : 'Not reported'}</small></span><div style="width:60%" aria-hidden="true">
    <span class="bar" style="background:#54545c;width:${[100, 35.71, 7.14][i]}%;height:9px"></span>
    <span class="bar" style="width:${complete ? [100, 35.71, 0][i] : 0}%;height:9px;margin-top:4px"></span></div></div>`,
    )
    .join('');
  return `<section class="block">${row('<h2>Report spending' + (plan ? ' · EUR' : '') + '</h2>', plan ? '<strong>' + count + ' of 3 reported</strong>' : '')}
    ${plan ? facts(['Planned for reported categories', count ? (complete ? 'EUR 1,000.00' : 'EUR 50.00') : null], ['Actual', count ? (complete ? 'EUR 950.00' : 'EUR 0.00') : null], ['Difference', count ? 'EUR 50.00 under plan' : null]) : ''}
    ${table(['Category', 'Planned', 'Actual', 'Difference'], rows, illustration('empty', 'No spending categories', 'Add expenses to your plan first.', link('Plan this month', 'plan', 'primary')))}
    ${plan ? row('<p>Leave unknown amounts blank. Enter 0 for no spending.</p>', button('Save actuals', 'saveactuals', 'primary')) : ''}
    ${detail('Spending comparison chart', plan ? '<p>Planned · ink &nbsp; Actual · violet</p>' + bars : '<p>Add a spending category to see the comparison.</p>')}
    </section>${report(false)}`;
}
function report(detailed) {
  const { entry, full, plan } = state;
  const money = entry && (full ? 'EUR 320.00' : 'EUR 8.00');
  const label = entry ? 'Interest only' : 'No entries this month';
  return `<section class="block">
    ${row('<h2>Savings · ' + when + '</h2>', detailed ? '' : link('View savings', 'savings'))}
    ${row('<h3>Net savings</h3>', amount(entry && full ? '320.00' : null, entry || plan ? 'EUR' : '', 'medium'))}
    ${row('<p>' + (entry && full ? 'December contribution · ' + money : label) + '</p>', plan ? '<p>Planned · EUR 400.00' + (entry && full ? ' · EUR 80.00 below plan' : '') + '</p>' : '')}
    ${facts(['Contributions', entry ? (full ? money : 'EUR 0.00') : null], ['Withdrawals', entry ? 'EUR 0.00' : null], ['Interest', entry ? (full ? 'EUR 0.00' : money) : null])}

  </section>`;
}
function breakdowns() {
  const { entry, full, yearly } = state;
  const detailRow = (active) =>
    active
      ? line('Wallet · ' + (full ? 'Contribution' : 'Interest'), full ? 'EUR 320.00' : 'EUR 8.00')
      : '<p>No entries for this period.</p>';
  return (
    detail(when + ' breakdown', detailRow(entry)) +
    detail(year + ' breakdown', detailRow(yearly)) +
    detail(year + ' entries', detailRow(yearly))
  );
}
function savings() {
  const allowed = state.balance && month >= '2026-12';
  const date = new Date(month + '-01T12:00:00Z');
  date.setUTCMonth(date.getUTCMonth() + 1, 0);
  const monthEnd = date.toLocaleDateString('en-GB', { dateStyle: 'medium', timeZone: 'UTC' });
  return (
    (state.blocked && state.scope !== 'destination'
      ? '<section class="block"><h2>Savings · ' +
        when +
        '</h2>' +
        requestMessage('savings') +
        facts(
          ...['Contributions', 'Withdrawals', 'Interest'].map((label) => [label, pendingValue()]),
        ) +
        '</section>'
      : report(true)) +
    `<section class="block">
    <h2>Record savings activity</h2>
    ${
      state.scope === 'destination'
        ? requestMessage('savings destinations', when)
        : allowed
          ? '<div class="fields">' +
            fact('Destination', 'Wallet · EUR') +
            fact('Activity', 'Contribution') +
            fact('Amount', null) +
            fact('Purpose', null) +
            '</div>' +
            row(
              '<p>Savings entries leave balances unchanged.</p>',
              button('Save entry', 'saveentry', 'primary'),
            )
          : (state.blocked
              ? '<p>No account available on ' + monthEnd + '.</p>'
              : illustration(
                  'empty',
                  'Where do you save?',
                  'Add an account or holding you had on ' + monthEnd + '.',
                  link('Manage balances', 'balances', 'primary'),
                )) +
            detail(
              'Which holdings qualify?',
              '<p>Bank accounts, investments, cash and gold qualify.</p>',
            )
    }
    </section>
    ${state.blocked && state.scope !== 'destination' ? '' : breakdowns()}`
  );
}
function fund() {
  const { plan, complete, balance, full } = state;
  const ready = complete;
  const reserve = full && month >= '2026-12' ? 'EUR 5,000.00' : plan ? 'EUR 0.00' : null;
  const status = ready ? '5 of 6 months covered' : 'Select expenses to see coverage.';
  return `<section class="block">
    <h2>Emergency fund${plan ? ' · EUR' : ''}</h2>
    ${
      plan
        ? row(
            '<div class="need"><b>Still needed</b>' + amount(ready ? '1,000.00' : null) + '</div>',
            ready ? button('Plan savings', 'allocate', 'primary') : '',
          ) +
          '<strong>' +
          status +
          '</strong>' +
          track(ready ? 83.33 : null, true)
        : illustration(
            'empty',
            'No expenses planned',
            'Add the bills you’d keep paying if your income stopped.',
            link('Plan this month', 'plan', 'primary'),
          )
    }
    ${facts(['Monthly expenses', ready ? 'EUR 1,000.00' : null], [plan || full ? '6-month target' : 'Target', ready ? 'EUR 6,000.00' : null], ['Accessible reserve' + (!plan && full ? ' · EUR' : ''), reserve])}
    ${detail('How it’s calculated', '<p>Target = selected monthly expenses × target months. Coverage = accessible reserve ÷ monthly expenses.</p>')}
    </section><div class="split details"><section><h2>Expenses to maintain</h2>
    ${plan ? '<div class="fields">' + fact('Target months', '6') + fact('Expense baseline', 'Selected plan') + '</div>' + categories.map(([name, v]) => line(name + (ready ? ' · Included' : ''), 'EUR ' + v)).join('') : '<p class="plain">No spending plan for ' + when + '.</p>'}</section>
    <section><h2>Accessible portions</h2>
    ${balance && month >= '2026-12' ? line('Wallet · EUR', full ? 'EUR 5,000.00 reserved' : 'No amount reserved') : '<p class="plain">Bank accounts and cash only</p>'}
    ${link('Manage balances', 'balances')}</section></div>`;
}

function waitingForData() {
  // Each branch stands in for a single pending or failed read. Independent totals remain available.
  const unit = currency,
    value = pendingValue();
  const metrics = (...labels) => facts(...labels.map((label) => [label, value]));
  const pendingRows = (label) => '<div class="plain">' + label + value + '</div>';
  const unavailable = state.loading ? value : 'Unavailable';
  switch (page) {
    case 'worth':
      return `<div class="trend">
        <div class="answer"><strong>Current net worth</strong>${amount(value, unit)}<p class="${state.error ? 'error' : ''}">${state.loading ? 'Loading balances…' : 'Couldn’t load balances.'}</p></div>
        <div class="plot">${spot(state.loading ? 'loading' : 'failed')}</div>
        <div class="actions">${state.error ? button('Try again', 'retry', 'primary') : link('Manage balances', 'balances', 'primary')}${link('View history', 'history')}</div></div>
        <div class="split indicators">${indicator('Solvency', value, 'Share of assets left after debts')}${indicator('Liquidity', value, 'Cash coverage of debt due within a year')}</div>
        <div class="split details">${['Assets', 'Liabilities'].map((k) => '<section>' + row('<h2>' + k + '</h2>', amount(value, unit, 'medium')) + '</section>').join('')}</div>`;
    case 'history':
      return table(
        ['Date', 'Assets', 'Liabilities', 'Net worth', 'Change'],
        [],
        requestMessage('balance history', unit),
        'history',
      );
    case 'balances':
      return (
        ['Assets', 'Liabilities']
          .map(
            (heading, i) => `<section class="block"><h2>${heading}</h2>
      ${table([i ? 'Liability' : 'Asset', 'Type & institution', 'Valuation date', 'Balance (' + unit + ')', 'Actions'], [], i ? unavailable : requestMessage('balances', unit))}</section>`,
          )
          .join('') + detail('Closed holdings', unavailable)
      );
    case 'plan':
      return `<div class="workspace"><section class="block"><h2>Pay</h2>
      ${requestMessage('the plan', when)}
      <div class="block"><h2>Allocations</h2>
      ${table(['Category', 'Type', 'Planned amount'], [], unavailable)}</div></section>
      <aside class="block"><h2>Left to allocate</h2>${amount(value, '')}
      ${['Pay', 'Monthly tax reserve', 'Available after reserve', 'Planned allocations'].map((label) => line(label, value)).join('')}</aside></div>`;
    case 'actuals':
      return `<section class="block"><h2>Report spending</h2>
        ${metrics('Planned for reported categories', 'Actual', 'Difference')}
        ${table(['Category', 'Planned', 'Actual', 'Difference'], [], requestMessage('spending', when))}
        ${detail('Spending comparison chart', unavailable)}</section>${report(false)}`;
    case 'emergency':
      return `<section class="block"><h2>Emergency fund</h2>
      ${requestMessage('the emergency fund', when)}${track(null)}
      ${metrics('Monthly expenses', 'Target', 'Accessible reserve')}
      ${detail('How it’s calculated', '<p>Target = selected monthly expenses × target months.</p>')}</section>
      <div class="split details"><section><h2>Expenses to maintain</h2>${pendingRows('Monthly expenses')}</section>
      <section><h2>Accessible portions</h2>${pendingRows('Reserved')}</section></div>`;
  }
}

// A receipt can be found or unavailable. Only the workspace itself can be starting.
function receipt() {
  return state.blocked
    ? requestMessage('the saved review', '27 Dec 2026') + link('Back to history', 'history')
    : `<section class="block"><h2>27 Dec 2026</h2>${facts(['Assets', 'EUR 5,400.00'], ['Liabilities', 'EUR 400.00'], ['Net worth', 'EUR 5,000.00'])}${link('Back to history', 'history')}</section>`;
}
function boot() {
  return (
    '<section class="boot"><h1><img src="../../../public/fish.svg" width="44" height="33" alt=""> Fish.app</h1>' +
    requestMessage('your workspace') +
    '</section>'
  );
}
const modes = {
  empty: 'Empty',
  loading: 'Loading',
  failed: 'Error',
  full: 'Complete month',
  one: 'One balance',
  plan: 'Plan only',
  partial: 'Partial month',
  next: 'New month',
};
const special = {
  overview: {
    'worth-loading': 'Loading net worth',
    'worth-error': 'Net worth error',
    'savings-loading': 'Loading savings',
    'savings-error': 'Savings error',
  },
  savings: {
    'destination-loading': 'Loading destinations',
    'destination-error': 'Destination error',
  },
  worth: { chart: 'Chart error' },
};
function scenarios(view) {
  if (view === 'boot') return { loading: 'Loading', failed: 'Error' };
  if (view === 'receipt') return { loading: 'Loading', failed: 'Error', full: 'Saved' };
  return { ...modes, ...special[view] };
}
let retryTimer,
  lastView,
  demo = false;
let mode = 'empty';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
function cancelDemo() {
  clearTimeout(retryTimer);
  demo = false;
}
function setMode(value) {
  mode = value;
  currency = 'EUR';
  month = value === 'next' ? '2027-01' : '2026-12';
}
function setUpScreen() {
  const choices = scenarios(page);
  if (!Object.hasOwn(choices, mode)) mode = Object.keys(choices)[0];
  screenChoice.value = page;
  scenario.innerHTML = options(choices, mode);
}
function transitionArt(oldMode, current = main.querySelector('.spot'), style = series) {
  if (!current || !oldMode || oldMode === current.dataset.state || reduceMotion.matches) return;
  const previous = document.createElement('img');
  previous.alt = '';
  previous.src = artwork[variants[style][oldMode]];
  previous.className = 'outgoing';
  current.append(previous);
  const easing = getComputedStyle(current).getPropertyValue('--tide');
  const part = previous.animate(
    [{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(82% 0 18% 0)' }],
    { duration: 180, easing, fill: 'forwards' },
  );
  part.onfinish = () => previous.remove();
  current.firstElementChild.animate(
    [{ clipPath: 'inset(82% 0 18% 0)' }, { clipPath: 'inset(0 0 0 0)' }],
    { duration: 220, delay: 80, easing, fill: 'backwards' },
  );
}
function render(focus, animate = false) {
  const oldMode = animate ? main.querySelector('.spot')?.dataset.state : undefined;
  page = location.hash.slice(1) || 'motion';
  if (theater.open) theater.close();
  $('#edition').innerHTML = editionOptions();
  document.body.classList.toggle('startup', page === 'boot');
  const isBoard = page === 'art' || page === 'motion';
  document.body.classList.toggle('board', isBoard);
  if (isBoard) {
    document.title = 'Silk · Fish.app';
    main.innerHTML = page === 'art' ? gallery() : pairStudy();
    $('#status').textContent =
      page === 'art'
        ? 'Silk · ' + names[series] + ' to load'
        : 'Silk · Compare loading and error states';
    if (focus) ($(focus) || main).focus({ preventScroll: true });
    return;
  }
  if (!Object.hasOwn(pages, page)) page = 'overview';
  lastView = page;
  if (Object.hasOwn(samples, page)) plate = page;
  setUpScreen();
  year = month.slice(0, 4);
  when = new Date(month + '-01T12:00:00Z').toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  state = sample();
  const budget = budgets.includes(page);
  const section = budget ? 'plan' : page === 'overview' ? 'overview' : 'worth';
  document.title = pages[page] + ' · Fish.app design preview';
  document
    .querySelectorAll('.mast nav a')
    .forEach((a) =>
      a.hash === '#' + section
        ? a.setAttribute('aria-current', 'page')
        : a.removeAttribute('aria-current'),
    );
  const back = ['balances', 'history'].includes(page)
    ? row(
        link('← Net worth', 'worth'),
        page === 'history'
          ? link('Manage balances', 'balances')
          : link('Net worth history', 'history'),
      )
    : '';
  const title = row(
    '<h1>' + (budget ? 'Monthly budget' : pages[page]) + '</h1>',
    budget ? selectMonth() : ['overview', 'receipt'].includes(page) ? '' : selectCurrency(),
    budget ? '' : 'title',
  );
  const nav = budget
    ? '<nav class="views" aria-label="Budget">' +
      budgets
        .map((k) => `<a href="#${k}" ${page === k ? 'aria-current="page"' : ''}>${pages[k]}</a>`)
        .join('') +
      '</nav>'
    : '';
  const content = {
    overview,
    worth,
    balances: ledger,
    history: historyPage,
    plan: planPage,
    actuals,
    savings,
    emergency: fund,
    receipt,
  };
  main.innerHTML =
    page === 'boot'
      ? boot()
      : back +
        title +
        nav +
        (state.blocked && !['overview', 'receipt', 'savings'].includes(page)
          ? waitingForData()
          : content[page]());
  transitionArt(oldMode);
  $('#finish').hidden = !state.loading && !demo;
  $('#finish').textContent = demo ? 'Stop replay' : 'Show result';
  $('#status').textContent =
    pages[page] +
    ' · ' +
    scenario.selectedOptions[0].textContent +
    ' · ' +
    (budget ? when : currency);
  if (focus) ($(focus) || main).focus({ preventScroll: true });
}
function finish() {
  cancelDemo();
  mode = 'full';
  if (page === 'boot') {
    location.hash = 'overview';
    return;
  }
  const wasInside =
    main.contains(document.activeElement) || document.activeElement === $('#finish');
  const mainArea =
    page === 'overview'
      ? state.scope === 'worth'
        ? '.answers section'
        : state.scope === 'savings'
          ? '.outcomes section+section'
          : '.answers section+section'
      : page === 'savings' && state.scope === 'destination'
        ? 'section+section'
        : null;
  render();
  const ready = mainArea ? main.querySelector(mainArea) : main;
  if (wasInside) {
    ready.tabIndex = -1;
    ready.focus({ preventScroll: true });
  }
  if (!reduceMotion.matches) {
    ready.classList.add('resolved');
    ready.addEventListener('animationend', () => ready.classList.remove('resolved'), {
      once: true,
    });
  }
}
function retry() {
  clearTimeout(retryTimer);
  mode = mode.replace('-error', '-loading');
  if (mode === 'failed') mode = 'loading';
  const restore = main.contains(document.activeElement) ? 'main' : null;
  render(restore, true);
  // Only a synthetic response uses a timer. Real rendering follows request completion.
  retryTimer = setTimeout(finish, 1500);
}
$('#finish').onclick = () => {
  if (!demo) {
    finish();
    return;
  }
  cancelDemo();
  render('#scenario');
};
function navigate(view) {
  if (location.hash === '#' + view) render('main');
  else location.hash = view;
}
$('#edition').onchange = (e) => {
  series = e.target.value;
  cancelDemo();
  render('#edition');
};
scenario.onchange = () => {
  cancelDemo();
  setMode(scenario.value);
  render(null, true);
};
screenChoice.onchange = () => {
  cancelDemo();
  navigate(screenChoice.value);
};
screenChoice.innerHTML = options(pages, 'overview');
$('#reset').onclick = () => {
  cancelDemo();
  setMode('empty');
  navigate('overview');
};
function changePeriod() {
  cancelDemo();
  if (state.blocked) mode = 'full';
}
main.onchange = (e) => {
  if (e.target.id === 'style-choice') {
    series = e.target.value;
    render('#style-choice');
    return;
  }
  if (e.target.id === 'plate') {
    plate = e.target.value;
    lastView = undefined;
    render('#plate');
    return;
  }
  if (e.target.id === 'month') {
    if (e.target.validity.valid && /^\d{4}-\d{2}$/.test(e.target.value)) {
      month = e.target.value;
      changePeriod();
    }
    render('#month');
  }
};
const notes = {
  Solvency: ['Solvency', 'Net worth divided by total assets. You need a positive asset balance.'],
  Liquidity: ['Liquidity', 'Cash and bank balances divided by debt due within a year.'],
  asset: [
    'Add asset',
    'In Fish.app this opens the inline asset form. Choose One balance in the preview to see the first saved amount.',
  ],
  liability: [
    'Add liability',
    'The existing inline liability editor opens here. Choose Complete month to preview an outstanding debt.',
  ],
  allocation: [
    'Add allocation',
    'The first row opens for editing here. Choose Plan only to see a saved plan without reports.',
  ],
  copy: [
    'Copy last month',
    'Copy categories and currency into an editable draft. Pay, tax reserve and actuals stay blank.',
  ],
  allocate: [
    'Plan savings',
    'Opens an editable savings allocation in Plan. No contribution is recorded.',
  ],
};
// Restart a completed study on intent. Waiting screens always settle in under five seconds.
function replayWake(e) {
  if (page !== 'motion' && page !== 'art') return;
  const target = e.target.closest('button');
  if (
    !target?.querySelector('[data-state="loading"]') ||
    target.contains(e.relatedTarget) ||
    reduceMotion.matches
  )
    return;
  const water = page === 'motion' ? main.querySelector('.pair-band.loading') : target;
  for (const movement of water.getAnimations({ subtree: true })) {
    if (movement.playState === 'finished') movement.play();
  }
}
main.onpointerover = replayWake;
main.onfocusin = replayWake;
main.onclick = (e) => {
  const control = e.target.closest('button');
  const key = control?.dataset.action;
  if (key === 'duet') {
    playBoth();
    return;
  }
  const selected = e.target.closest('[data-edition]')?.dataset.edition;
  if (selected) {
    series = selected;
    return;
  }
  if (control?.dataset.series) {
    series = control.dataset.series;
    plate = 'overview';
  }
  if (control?.dataset.mode || key === 'play') {
    cancelDemo();
    demo = key === 'play';
    setMode(demo ? 'failed' : control.dataset.mode);
    navigate(plate);
    return;
  }
  if (key === 'reference') {
    $('#reference').showModal();
    return;
  }
  if (!key) return;
  if (demo && key !== 'retry') cancelDemo();
  if (['EUR', 'DZD'].includes(key)) {
    if (page !== 'overview' || state.scope === 'worth') changePeriod();
    currency = key;
    render('[data-action="' + key + '"]');
    return;
  }
  if (key === 'last') {
    changePeriod();
    const date = new Date(month + '-01T12:00:00Z');
    date.setUTCMonth(date.getUTCMonth() - 1);
    if (date.getUTCFullYear() >= 1) month = date.toISOString().slice(0, 7);
    render('[data-action="last"]');
    return;
  }
  if (key === 'retry') {
    retry();
    return;
  }
  const [heading, body] = notes[key] || [
    'Layout preview',
    'Editing is outside this preview. Use the scenario selector to compare sample states.',
  ];
  $('#explanation').textContent = heading;
  $('#explain p').textContent = body;
  $('#explain').showModal();
};
$('.skip').onclick = (e) => {
  e.preventDefault();
  main.focus();
};
window.onhashchange = () => {
  const startDemo = page === 'art' && demo;
  if (!startDemo) cancelDemo();
  render('main');
  window.scrollTo(0, 0);
  if (startDemo) {
    main
      .querySelector('[data-state="failed"]')
      ?.parentElement?.scrollIntoView({ block: 'nearest' });
    retryTimer = setTimeout(retry, 1500);
  }
};
render();
