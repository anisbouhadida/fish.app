import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

bootstrapApplication(App, appConfig).catch((error) => {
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
  message.textContent = 'Could not start Fish.app.';
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.textContent = 'Try again';
  retry.addEventListener('click', () => location.reload());
  main.append(heading, message, retry);
  root.replaceChildren(main);
});
