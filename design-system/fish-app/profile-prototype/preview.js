// Offline prototype. All edits live only as long as this page.
const $ = (s) => document.querySelector(s);
const url = new URL(location.href);
const choices = ['A', 'B', 'C', 'D'];
const comparing = url.searchParams.has('variant');
let variant = choices.includes(url.searchParams.get('variant'))
  ? url.searchParams.get('variant')
  : 'D';
const hasMenu = () => variant === 'B' || variant === 'D';
let view = [
  'profile',
  'settings',
  'display',
  'security',
  'overview',
  'worth',
  'budget',
  'savings',
].includes(url.searchParams.get('view'))
  ? url.searchParams.get('view')
  : 'profile';
const account = {
  name: 'Sam Benali',
  picture: 0,
  email: 'sam.benali@example.com',
  main: 'EUR',
  used: ['EUR', 'DZD'],
  theme: 'light',
  lang: 'en',
  format: 'fr',
};
const t = (en, fr) => (account.lang === 'fr' ? fr : en);
const safe = (s) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const nameText = () => safe(account.name);
const currencies = () => ({
  EUR: 'Euro',
  DZD: t('Algerian dinar', 'Dinar algérien'),
  GBP: t('British pound', 'Livre sterling'),
  USD: t('US dollar', 'Dollar américain'),
});
const codes = () => [
  account.main,
  ...Object.keys(currencies()).filter((c) => c !== account.main && account.used.includes(c)),
];
const num = (n) =>
  (n / 100).toLocaleString(account.format === 'fr' ? 'fr-FR' : 'en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const paths = {
  user: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-1a7 6 0 0 1 7-6h2a7 6 0 0 1 7 6v1',
  gear: 'M10 3h4l.6 2.4 2 1.2 2.4-.7 2 3.4-1.8 1.7v2l1.8 1.7-2 3.4-2.4-.7-2 1.2L14 21h-4l-.6-2.4-2-1.2-2.4.7-2-3.4L4.8 13v-2L3 9.3l2-3.4 2.4.7 2-1.2ZM15.3 12a3.3 3.3 0 1 1-6.6 0 3.3 3.3 0 0 1 6.6 0Z',
  camera: 'M3 7h4l2-3h6l2 3h4v13H3ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
  pen: 'm4 16 12-12a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L8 20l-5 1ZM14 6l4 4',
  tick: 'm4 12 5 5L20 6',
  lock: 'M5 10h14v11H5Zm3 0V7a4 4 0 1 1 8 0v3m-4 4v3',
  next: 'm9 5 7 7-7 7',
  prev: 'm15 5-7 7 7 7',
  down: 'm6 9 6 6 6-6',
  x: 'M5 5l14 14M5 19 19 5',
  out: 'M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  moon: 'M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z',
  system: 'M3 4h18v13H3ZM8 21h8m-4-4v4',
  money: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM16 8a5 5 0 1 0 0 8M7 11h7m-7 2h6',
};
const icon = (key) =>
  `<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24"><path d="${paths[key]}"/></svg>`;
const btn = (act, html, cls = '', attrs = '') =>
  `<button type="button" data-act="${act}" class="${cls}" ${attrs}>${html}</button>`;
const go = (key, label, cls = '') =>
  btn('to-' + key, label, cls, view === key ? 'aria-current="page"' : '');
const picture = (kind = account.picture, cls = '') =>
  `<span class="portrait ${cls} p${kind}" aria-hidden="true">${
    kind === 2
      ? safe(
          account.name
            .split(/\s+/)
            .slice(0, 2)
            .map((x) => Array.from(x)[0])
            .join('')
            .toUpperCase(),
        )
      : '<img src="portraits.webp" alt="">'
  } </span>`;
const workspace = () => ({
  overview: t('Overview', 'Aperçu'),
  worth: t('Net worth', 'Patrimoine'),
  budget: 'Budget',
  savings: t('Savings', 'Épargne'),
});
const profile = () => t('Profile', 'Profil');
const settings = () => t('Settings', 'Réglages');
const logout = () => t('Sign out', 'Déconnexion');
const section = () => (['profile', 'security'].includes(view) ? 'profile' : 'settings');
const accountTitle = () => t('Account', 'Compte');
const display = () => t('Appearance', 'Apparence');
const security = () => t('Security', 'Sécurité');
function header() {
  const inAccount = !(view in workspace());
  const photo = picture(undefined, 'mini');
  const first = '<span class="first">' + safe(account.name.split(' ')[0]) + '</span>';
  const trigger = hasMenu()
    ? btn(
        'menu',
        photo + first + icon('down'),
        'trigger',
        'aria-expanded="false" aria-controls="dropdown" aria-label="' +
          t('Account menu', 'Menu du compte') +
          '"',
      ) +
      `<div id="dropdown" inert><div class="who"><strong>${nameText()}</strong><p>${account.email}</p></div>
 ${go('profile', icon('user') + profile())}${go('settings', icon('gear') + settings())}${btn('logout', icon('out') + logout())}</div>`
    : btn(
        'to-profile',
        photo + (variant === 'A' ? first : ''),
        'trigger',
        'aria-label="' + profile() + ' · ' + nameText() + '"',
      ) +
      (variant === 'C'
        ? btn('to-settings', icon('gear'), 'square', 'aria-label="' + settings() + '"')
        : '') +
      '<span class="divider"></span>' +
      btn('logout', logout(), 'logout');
  $('.bar').innerHTML =
    `<span class="brand"><img src="../../../public/fish.svg" alt="">Fish.app</span>
 <nav aria-label="${t('Main', 'Navigation principale')}">${Object.entries(workspace())
   .map(([key, label]) => go(key, label))
   .join('')}</nav>
 <div class="account ${inAccount ? 'current' : ''}">${trigger}</div>`;
}
const edit = () => btn('name', icon('pen') + t('Edit name', 'Modifier le nom'), 'quiet');
const change = () =>
  btn('portrait', icon('camera') + t('Change portrait', 'Changer de portrait'), 'quiet');
const password = () => btn('password', t('Change password', 'Modifier le mot de passe'), 'quiet');
const member = () => t('Member since', 'Membre depuis');
const date = () => t('12 June 2026', '12 juin 2026');
const mainLabel = () => t('Main currency', 'Devise principale');
const passLabel = () => t('Password', 'Mot de passe');
const row = (key, value, action = '') =>
  `<div class="row"><div><span class="meta">${key}</span><strong>${value}</strong></div>${action}</div>`;
const email = () =>
  row(
    t('Sign-in email', 'Adresse de connexion'),
    account.email,
    '<span class="verified">' + icon('tick') + t('Verified', 'Vérifiée') + '</span>',
  );
const passRow = () =>
  row(
    passLabel(),
    '<span aria-hidden="true" class="dots">••••••••</span><span class="sr">' +
      t('Set', 'Défini') +
      '</span>',
    password(),
  );
function tabbedAccount() {
  return `<div class="title"><h1 tabindex="-1">${accountTitle()}</h1>
 <nav class="segments" aria-label="${accountTitle()}">${go('profile', icon('user') + profile())}${go('settings', icon('gear') + settings())}</nav></div>
 ${
   view === 'profile'
     ? `<section class="spread reveal">
 <figure>${picture(undefined, 'print')}<figcaption>${change()}</figcaption></figure>
 <div class="details"><div class="between"><h2 class="name">${nameText()}</h2>${edit()}</div>
 ${email()}${row(member(), date())}${passRow()}</div></section>`
     : '<div class="reveal">' + moneyBlock() + appearanceBlock() + '</div>'
 }`;
}
const pictures = () => ['Ink', t('Pearl', 'Perle'), t('Initials', 'Initiales')];
function gallery() {
  return `<div class="gallery" role="group" aria-label="${t('Portrait choices', 'Choix du portrait')}">${pictures()
    .map((label, i) =>
      btn(
        'pic-' + i,
        picture(i) + '<span>' + label + icon('tick') + '</span>',
        '',
        'aria-pressed="' + (account.picture === i) + '"',
      ),
    )
    .join('')}</div>`;
}
function variantB() {
  const items = {
    profile: ['user', profile()],
    security: ['lock', security()],
    settings: ['money', t('Currencies', 'Devises')],
    display: ['sun', display()],
  };
  const content = {
    profile: () =>
      `<div class="between"><h2>${t('Profile picture', 'Portrait')}</h2></div>${gallery()}${row(t('Display name', 'Nom affiché'), nameText(), edit())}${row(member(), date())}`,
    security: () => '<h2>' + security() + '</h2>' + email() + passRow(),
    settings: () => moneyBlock(),
    display: () => appearanceBlock(),
  };
  return `<div class="title"><h1 tabindex="-1">${accountTitle()}</h1></div><div class="split">
 <div><div class="identity">${picture(undefined, 'small')}<div><strong>${nameText()}</strong><p>${account.email}</p></div></div>
 <nav class="rail" aria-label="${accountTitle()}">${Object.entries(items)
   .map(([key, [symbol, label]]) => go(key, icon(symbol) + label))
   .join('')}</nav></div>
 <section class="reveal">${content[view]()}</section></div>`;
}
function variantC() {
  return `<div class="title"><h1 tabindex="-1">${t('Profile & settings', 'Profil et réglages')}</h1></div>
 <div class="reveal"><div class="strip"><div class="identity">${picture(undefined, 'small')}<div><h2>${nameText()}</h2><p>${account.email}</p><small>${member()} ${date()}</small></div></div>
 <div class="edits">${edit()}${change()}${password()}</div></div>${moneyBlock()}${appearanceBlock()}</div>`;
}
const options = (obj, value) =>
  Object.entries(obj)
    .map(
      ([key, label]) =>
        `<option value="${key}" ${key === value ? 'selected' : ''}>${label}</option>`,
    )
    .join('');
const field = (id, label, values, value) =>
  `<select aria-label="${label}" id="${id}">${options(values, value)}</select>`;
const setting = (title, hint, control) =>
  `<div class="setting"><div><h3>${title}</h3><p>${hint}</p></div>${control}</div>`;
function moneyBlock() {
  const main = field(
    'mainCurrency',
    mainLabel(),
    Object.fromEntries(
      Object.entries(currencies()).map(([code, label]) => [code, code + ' · ' + label]),
    ),
    account.main,
  );
  return `<section class="block" id="money"><h2 tabindex="-1">${t('Currencies', 'Devises')}</h2><div>
 ${setting(mainLabel(), t('Used for pay and new monthly budgets. Existing plans keep their currency.', 'Pour le salaire et les nouveaux budgets. Les anciens plans gardent leur devise.'), main)}
 ${setting(t('Currencies shown', 'Devises affichées'), t('Net worth and Savings show a separate total for each currency.', 'Patrimoine et Épargne affichent un total par devise.'), btn('currencies', codes().join(' · ') + icon('next'), 'outline'))}
 </div></section>`;
}
function appearanceBlock() {
  const themes = {
    light: t('Light', 'Clair'),
    dark: t('Dark', 'Sombre'),
    system: t('System', 'Système'),
  };
  const theme = `<div class="segments" role="group" aria-label="${t('Theme', 'Thème')}">${Object.entries(
    themes,
  )
    .map(([k, v]) =>
      btn(
        'theme-' + k,
        icon({ light: 'sun', dark: 'moon', system: 'system' }[k]) + v,
        '',
        'aria-pressed="' + (account.theme === k) + '"',
      ),
    )
    .join('')}</div>`;
  const lang = t('Language', 'Langue'),
    format = t('Number format', 'Format des nombres');
  return `<section class="block"><h2>${display()}</h2><div>
 ${setting(t('Theme', 'Thème'), t('System follows your device.', 'Système suit votre appareil.'), theme)}
 ${setting(lang, t('Preview the interface in English or French.', 'Prévisualisez l’interface en anglais ou en français.'), field('language', lang, { en: 'English', fr: 'Français' }, account.lang))}
 ${setting(format, t('Example', 'Exemple') + ' · ' + account.main + ' ' + num(1234567), field('format', format, { fr: '12 345,67', en: '12,345.67' }, account.format))}
 </div></section>`;
}
let shown = 'EUR';
function workspacePreview() {
  const blocks = view === 'overview' ? ['worth', 'budget', 'savings'] : [view];
  const samples = {
    worth: { EUR: 2470000, DZD: 32000000, GBP: 236000, USD: 415000 },
    savings: { EUR: 40000, DZD: 750000, GBP: 10500, USD: 13000 },
  };
  const selector = (label) =>
    `<div class="segments" role="group" aria-label="${label}">${codes()
      .map((c) => btn('show-' + c, c, '', 'aria-pressed="' + (shown === c) + '"'))
      .join('')}</div>`;
  return `<div class="title"><h1 tabindex="-1">${workspace()[view]}</h1>${variant === 'D' ? '' : go('settings', icon('gear') + settings(), 'quiet')}</div>
 <div class="samples reveal">${blocks
   .map(
     (
       key,
     ) => `<section><div class="between"><h2>${key === 'budget' ? t('New monthly budget', 'Nouveau budget mensuel') : key === 'savings' ? t('Net savings', 'Épargne nette') : t('Current net worth', 'Patrimoine actuel')}</h2>${key === 'budget' ? '' : selector(workspace()[key])}</div>
 <p>${key === 'budget' ? t('Expected pay · January 2027', 'Salaire prévu · janvier 2027') : t('December 2026', 'Décembre 2026')}</p>
 <strong class="amount"><small>${key === 'budget' ? account.main : shown}</small> ${key === 'budget' ? '—' : num(samples[key][shown])}</strong></section>`,
   )
   .join('')}</div>
 <p class="foot">${t('Sample data for this preview', 'Données fictives pour cet aperçu')}</p>`;
}
const dialog = $('dialog');
let noticeTimer;
function notice(text) {
  clearTimeout(noticeTimer);
  $('.notice').textContent = text;
  noticeTimer = setTimeout(() => ($('.notice').textContent = ''), 2300);
}
function render(focus, move = false) {
  document.documentElement.lang = account.lang;
  document.documentElement.dataset.theme = account.theme;
  document.body.className = variant;
  $('.skip').textContent = t('Skip to content', 'Aller au contenu');
  if (variant !== 'B' && !(view in workspace())) view = section();
  if (comparing) url.searchParams.set('variant', variant);
  url.searchParams.set('view', view);
  if (location.protocol !== 'file:') history.replaceState({}, '', url);
  else {
    try {
      history.replaceState({}, '', url);
    } catch {}
  }
  header();
  $('.viewport').classList.toggle('navigating', move);
  $('#main').innerHTML =
    view in workspace()
      ? workspacePreview()
      : { A: tabbedAccount, B: variantB, C: variantC, D: tabbedAccount }[variant]();
  document.title = $('h1').textContent + ' · Fish.app · Prototype ' + variant;
  const caption = {
    A: t('Direct', 'Accès direct'),
    B: 'Menu',
    C: t('All in one', 'Tout en un'),
    D: t('Combined', 'Combiné'),
  }[variant];
  $('.switcher').hidden = !comparing;
  if (comparing)
    $('.switcher').innerHTML =
      btn(
        'prev',
        icon('prev'),
        '',
        'aria-label="' + t('Previous design', 'Version précédente') + '"',
      ) +
      `<span aria-live="polite">Prototype ${variant} · ${caption}</span>` +
      btn('next', icon('next'), '', 'aria-label="' + t('Next design', 'Version suivante') + '"');
  let target = focus && $(focus);
  if (move) {
    notice('');
    $('.viewport').scrollTo(0, 0);
    target = $('h1');
    if (variant === 'C' && view === 'settings') {
      target = $('#money h2');
      target.scrollIntoView({ block: 'start' });
    }
  }
  target?.focus({ preventScroll: true });
}
function switchDesign(d) {
  variant = choices[(choices.indexOf(variant) + d + choices.length) % choices.length];
  render(null, true);
}
function menu(open) {
  const box = $('#dropdown');
  if (!box) return;
  box.inert = !open;
  $('.trigger').setAttribute('aria-expanded', String(open));
}
function openDialog(title, content, action, label) {
  dialog.innerHTML = `<div class="between"><h2 id="dialog-title">${title}</h2>${btn('close', icon('x'), 'square', 'aria-label="' + t('Close', 'Fermer') + '"')}</div>
 <form autocomplete="off">${content}
 <div class="actions">${btn('close', t('Cancel', 'Annuler'), 'quiet')}<button type="submit" class="fill">${label || t('Save changes', 'Enregistrer')}</button></div></form>`;
  dialog.querySelector('form').onsubmit = (e) => {
    e.preventDefault();
    action();
  };
  dialog.showModal();
}
function save(msg, focus) {
  dialog.close();
  render(focus);
  notice(msg);
}
let draft;
const byAction = (act) => '[data-act="' + act + '"]';
function editPortrait() {
  draft = account.picture;
  openDialog(
    t('Choose a portrait', 'Choisir un portrait'),
    gallery(),
    () => {
      account.picture = draft;
      save(t('Portrait updated', 'Portrait modifié'), byAction('portrait'));
    },
    t('Use portrait', 'Appliquer'),
  );
}
function editName() {
  openDialog(
    t('Edit name', 'Modifier le nom'),
    `<label>${t('Display name', 'Nom affiché')}<input id="newName" autofocus required maxlength="50" value="${nameText()}" pattern=".*\\S.*"></label>`,
    () => {
      account.name = $('#newName').value.trim();
      save(t('Name updated', 'Nom modifié'), byAction('name'));
    },
  );
}
function editCurrencies() {
  const list = Object.entries(currencies())
    .map(
      ([code, label]) =>
        `<label class="check"><input type="checkbox" value="${code}" ${codes().includes(code) ? 'checked' : ''} ${account.main === code ? 'disabled' : ''}><strong>${code}</strong> ${label} ${code === account.main ? '<small>' + t('Main', 'Principale') + '</small>' : ''}</label>`,
    )
    .join('');
  openDialog(
    t('Currencies shown', 'Devises affichées'),
    `<p>${t('Your main currency stays visible. Hiding another currency keeps its balances and history intact.', 'Votre devise principale reste visible. Masquer une devise conserve ses soldes et son historique.')}</p>${list}`,
    () => {
      account.used = Array.from(dialog.querySelectorAll('input:checked'), (e) => e.value);
      if (!codes().includes(shown)) shown = account.main;
      save(t('Currencies updated', 'Devises modifiées'), byAction('currencies'));
    },
  );
}
function confirmCurrency(code) {
  const previous = account.main;
  $('#mainCurrency').value = previous;
  if (code === previous) return;
  openDialog(
    t('Use ' + code + ' for new budgets?', 'Utiliser ' + code + ' pour les futurs budgets ?'),
    `<p>${t('Pay and new plans will use ' + code + '. Existing budgets, balances and savings keep their original currencies. No amounts will be converted.', 'Le salaire et les futurs budgets utiliseront ' + code + '. Vos budgets existants, soldes et épargne gardent leur devise. Aucun montant ne sera converti.')}</p>`,
    () => {
      account.used = [...new Set([...codes(), code])];
      account.main = shown = code;
      save(t('Main currency updated', 'Devise principale modifiée'), '#mainCurrency');
    },
    t('Use ', 'Choisir ') + code,
  );
}
function editPassword() {
  const fields = [
    t('Current password', 'Mot de passe actuel'),
    t('New password', 'Nouveau mot de passe'),
    t('Confirm new password', 'Confirmer le mot de passe'),
  ];
  openDialog(
    t('Change password', 'Modifier le mot de passe'),
    `<p>${t('Preview only. Use the sample below to try this step.', 'Aperçu uniquement. Utilisez l’exemple pour essayer cette étape.')}</p>
 ${fields.map((f) => '<label>' + f + '<input readonly placeholder="••••••••" autocomplete="off"></label>').join('')}
 ${btn('sample', t('Fill sample passwords', 'Remplir avec des exemples'), 'quiet')}`,
    () => {
      save(
        t(
          'Preview complete. Your password is unchanged.',
          'Aperçu terminé. Votre mot de passe reste inchangé.',
        ),
        byAction('password'),
      );
    },
    t('Update password', 'Mettre à jour'),
  );
  dialog.querySelector('[type=submit]').disabled = true;
}
function activate(act) {
  const [key, arg] = act.split('-');
  if (key !== 'menu') menu(false);
  switch (key) {
    case 'prev':
    case 'next':
      switchDesign(key === 'next' ? 1 : -1);
      break;
    case 'to':
      view = arg;
      render(null, true);
      break;
    case 'menu':
      menu($('#dropdown').inert);
      break;
    case 'name':
      editName();
      break;
    case 'portrait':
      editPortrait();
      break;
    case 'pic':
      if (dialog.open) {
        draft = Number(arg);
        dialog
          .querySelectorAll('.gallery button')
          .forEach((e, i) => e.setAttribute('aria-pressed', String(i === draft)));
      } else {
        account.picture = Number(arg);
        render(byAction(act));
        notice(t('Portrait updated', 'Portrait modifié'));
      }
      break;
    case 'currencies':
      editCurrencies();
      break;
    case 'password':
      editPassword();
      break;
    case 'sample':
      dialog.querySelectorAll('input').forEach((el, i) => (el.value = '•'.repeat(i ? 14 : 10)));
      dialog.querySelector('button[type=submit]').disabled = false;
      dialog.querySelector('button[type=submit]').focus();
      break;
    case 'theme':
      account.theme = arg;
      render(byAction(act));
      break;
    case 'show':
      shown = arg;
      render(byAction(act));
      break;
    case 'logout':
      if (hasMenu()) $('.trigger').focus();
      openDialog(
        logout(),
        '<p>' +
          t(
            'This preview has no active session. Your Fish.app account will stay signed in.',
            'Aucune session dans cet aperçu. Votre compte Fish.app reste connecté.',
          ) +
          '</p>',
        () => {
          dialog.close();
          notice(t('Sign-out preview complete', 'Aperçu terminé'));
        },
        t('Simulate sign out', 'Simuler la déconnexion'),
      );
      break;
    case 'close':
      dialog.close();
      break;
  }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-act]');
  if (b) activate(b.dataset.act);
  else if (!e.target.closest('.account')) menu(false);
});
document.addEventListener('focusin', (e) => {
  if (!e.target.closest('.account')) menu(false);
});
document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.id === 'mainCurrency') confirmCurrency(el.value);
  if (el.id === 'format' || el.id === 'language') {
    account[el.id === 'format' ? 'format' : 'lang'] = el.value;
    render('#' + el.id);
  }
});
document.addEventListener('keydown', (e) => {
  document.body.dataset.keyboard = 'true';
  if (dialog.open || e.altKey || e.metaKey || e.ctrlKey) return;
  if (e.key === 'Escape' && $('#dropdown') && !$('#dropdown').inert) {
    menu(false);
    $('.trigger').focus();
    return;
  }
  if (
    !comparing ||
    e.target.closest('input,textarea,select,[contenteditable],.segments') ||
    e.repeat
  )
    return;
  if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault();
    switchDesign(e.key === 'ArrowRight' ? 1 : -1);
  }
});
document.addEventListener('pointerdown', () => delete document.body.dataset.keyboard);
render(null, variant === 'C' && view === 'settings');
if (hasMenu() && url.searchParams.has('menu')) {
  menu(true);
  url.searchParams.delete('menu');
}
