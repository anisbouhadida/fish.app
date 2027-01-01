import { clearTranslations, loadTranslations } from '@angular/localize';
import english from '../locale/messages.en.json';
import french from '../locale/messages.fr.json';

describe('Fish.app translations', () => {
  it('provides a French translation with the same placeholders for each English message', () => {
    const translations: Record<string, string> = french.translations;
    const placeholders = (message: string) => message.match(/\{\$[^}]+\}/g)?.sort() ?? [];
    expect(Object.keys(translations).sort()).toEqual(Object.keys(english.translations).sort());
    for (const [id, source] of Object.entries(english.translations)) {
      expect(translations[id].trim(), source).not.toBe('');
      expect(placeholders(translations[id]), source).toEqual(placeholders(source));
    }
  });

  it('localizes route titles and keeps user input intact in translated labels', () => {
    const name = 'Holiday savings';
    try {
      loadTranslations(french.translations);
      expect($localize`Settings · Fish.app`).toBe('Paramètres · Fish.app');
      expect($localize`History for ${name}:name:`).toBe('Historique de Holiday savings');
    } finally {
      clearTranslations();
    }
  });
});
