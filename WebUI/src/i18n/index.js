import es from './es.js';
import en from './en.js';

const DICTS = { es, en };
let currentLocale = 'es';

export function getLocale() {
  if (typeof localStorage !== 'undefined') {
    const saved = localStorage.getItem('abdrmt32.locale');
    if (saved === 'es' || saved === 'en') currentLocale = saved;
  }
  return currentLocale;
}

export function initI18n(locale) {
  currentLocale = locale === 'en' ? 'en' : 'es';
  if (typeof localStorage !== 'undefined') localStorage.setItem('abdrmt32.locale', currentLocale);
  return currentLocale;
}

export function t(pathKey) {
  const parts = String(pathKey || '').split('.');
  let cur = DICTS[currentLocale] || es;
  for (const p of parts) {
    if (cur && typeof cur === 'object' && p in cur) cur = cur[p];
    else { cur = null; break; }
  }
  return typeof cur === 'string' ? cur : pathKey;
}
