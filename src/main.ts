/// <reference types="@angular/localize" />

import { bootstrapApplication } from '@angular/platform-browser';
import { LOCALE_ID } from '@angular/core';

async function start() {
  const language = document.documentElement.lang === 'fr' ? 'fr' : 'en';
  // Load before evaluating any route titles or top-level $localize labels.
  if (language === 'fr') await import('./locale/fr');
  const [{ App }, { appConfig }] = await Promise.all([
    import('./app/app'),
    import('./app/app.config'),
  ]);
  await bootstrapApplication(App, {
    providers: [...appConfig.providers, { provide: LOCALE_ID, useValue: language }],
  });
}

start().catch((error) => {
  console.error(error);
  // Angular cannot render a recovery action if the root component failed to bootstrap.
  const root = document.querySelector('app-root');
  if (!root) return;
  const main = document.createElement('main');
  main.className = 'app-shell startup';
  const heading = document.createElement('h1');
  heading.textContent = 'Fish.app';
  const message = document.createElement('p');
  message.setAttribute('role', 'alert');
  message.textContent = $localize`Could not start Fish.app.`;
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.textContent = $localize`Try again`;
  retry.addEventListener('click', () => location.reload());
  main.append(heading, message, retry);
  root.replaceChildren(main);
});
