import { Liquid } from 'liquidjs';
import { preprocessBrazeTemplate } from './brazePreprocess.js';

const liquidEngine = new Liquid({
  strictVariables: false,
  strictFilters: false,
});

/** SFMC / Shopify-совместимые фильтры для локального превью */
liquidEngine.registerFilter('money', (v) => {
  if (v === null || v === undefined || v === '') return '';
  const n = Number(String(v).replace(/[^0-9.-]/g, ''));
  if (Number.isNaN(n)) return String(v);
  return n.toFixed(2);
});

liquidEngine.registerFilter('propercase', (v) =>
  String(v || '').replace(/\S+/g, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase())
);

liquidEngine.registerFilter('json_parse', (v) => {
  if (v === null || v === undefined) return null;
  if (typeof v === 'object') return v;
  return JSON.parse(String(v));
});

/** Braze Content Block: HTML из payload.content_blocks[ключ] */
liquidEngine.registerFilter(
  'braze_content_block_id',
  (blocks, blockKeyRef, instanceId) => {
    const map = blocks && typeof blocks === 'object' ? blocks : {};
    const key =
      blockKeyRef !== null && blockKeyRef !== undefined
        ? String(blockKeyRef)
        : '';
    const html = map[key];
    if (typeof html === 'string' && html.length) return html;
    const id = instanceId != null ? String(instanceId) : '';
    return `<!-- Braze Content Block: key="${key}" id="${id}" — добавьте в JSON: "content_blocks": { "${key}": "<CONTENT_BLOCK_HTML>" } -->`;
  }
);

liquidEngine.registerFilter('currency', (v) => {
  if (v === null || v === undefined || v === '') return '';
  const n = Number(String(v).replace(/[^0-9.-]/g, ''));
  if (Number.isNaN(n)) return String(v);
  return n.toFixed(2);
});

/** Перекрываем встроенный json: JSON.stringify(undefined) даёт undefined → в HTML пусто */
liquidEngine.registerFilter('json', (v, space) => {
  const padRaw = space === undefined || space === null ? 0 : Number(space);
  const pad = Number.isFinite(padRaw) ? padRaw : 0;
  const val = v === undefined ? null : v;
  try {
    return JSON.stringify(val, null, pad);
  } catch {
    return String(val);
  }
});

/**
 * @param {string} text
 * @returns {{ ok: true, data: object } | { ok: false, error: string }}
 */
export function parsePayloadJson(text) {
  try {
    const trimmed = (text ?? '').trim();
    const data = trimmed ? JSON.parse(trimmed) : {};
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

/**
 * Контекст Liquid: все ключи JSON на верхнем уровне (`{{ order.id }}`)
 * плюс объект `payload` — тот же JSON целиком (`{{ payload.order.id }}`).
 *
 * @param {object} data — распарсенный JSON
 * @returns {object}
 */
export function buildLiquidScope(data) {
  const d =
    data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  const firstRecipient =
    Array.isArray(d.recipients) && d.recipients.length > 0 ? d.recipients[0] : null;
  const fallbackTriggerProps =
    d.api_trigger_properties ??
    d.trigger_properties ??
    firstRecipient?.trigger_properties ??
    null;
  return {
    ...d,
    payload: d,
    content_blocks: d.content_blocks != null ? d.content_blocks : {},
    api_trigger_properties: fallbackTriggerProps,
    trigger_properties: d.trigger_properties ?? fallbackTriggerProps,
  };
}

/**
 * @param {string} template
 * @param {object} data
 * @returns {Promise<string>}
 */
export function renderLiquidTemplate(template, data) {
  const liquidSource = preprocessBrazeTemplate(template || '');
  return liquidEngine.parseAndRender(liquidSource, buildLiquidScope(data));
}

export { preprocessBrazeTemplate };

/**
 * @param {string} text
 * @returns {{ ok: true, text: string } | { ok: false, error: string }}
 */
export function formatPayloadJson(text) {
  const parsed = parsePayloadJson(text);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error };
  }
  return { ok: true, text: JSON.stringify(parsed.data, null, 2) };
}
