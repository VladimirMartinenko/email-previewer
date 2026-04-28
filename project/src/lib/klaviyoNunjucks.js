import nunjucks from 'nunjucks';
import { preprocessKlaviyoTemplate } from './klaviyoPreprocess.js';

/**
 * Превью шаблонов в стиле Klaviyo (Django-подобный синтаксис).
 * В Klaviyo есть свои теги/фильтры — здесь только то, что понимает Nunjucks (Jinja2).
 */

const env = nunjucks.configure({
  autoescape: false,
  throwOnUndefined: false,
});

/** Как в Klaviyo/Django: {{ person|lookup:'Property Name' }} */
env.addFilter('lookup', (obj, key) => {
  if (obj == null || obj === undefined) return '';
  const k = key != null ? String(key) : '';
  if (typeof obj === 'object' && k in obj) return obj[k];
  return '';
});

/** Как в Klaviyo: {{ event.price|divide:100 }} */
env.addFilter('divide', (value, divisor) => {
  const a = Number(value);
  const b = Number(divisor);
  if (Number.isNaN(a) || Number.isNaN(b) || b === 0) return '';
  return a / b;
});

/**
 * @param {object} data — распарсенный JSON пейлоада
 */
export function buildKlaviyoScope(data) {
  const d =
    data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  return { ...d, payload: d };
}

/**
 * @param {string} template
 * @param {object} data
 * @returns {Promise<string>}
 */
export function renderKlaviyoStyleTemplate(template, data) {
  const scope = buildKlaviyoScope(data);
  const source = preprocessKlaviyoTemplate(template || '');
  return new Promise((resolve, reject) => {
    try {
      resolve(env.renderString(source, scope));
    } catch (e) {
      reject(e);
    }
  });
}

export { preprocessKlaviyoTemplate };
