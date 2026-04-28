/**
 * Препроцессинг для превью шаблонов Klaviyo (Django-подобный синтаксис → Nunjucks).
 * Полной совместимости с сервером Klaviyo нет — только типичные теги и артефакты Django.
 */

/**
 * «Типографские» кавычки → ASCII, иначе regex на |default:'' / |lookup:'' не срабатывают.
 * @param {string} t
 * @returns {string}
 */
function normalizeQuotes(t) {
  return t
    .replace(/[\u2018\u2019\u201A\u201B\u2032\u2035\u00B4\u0060]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F\u2033\u2036]/g, '"');
}

/**
 * Django: |lookup:'k' и |default:'x' / |default:'' — Nunjucks ждёт скобки: |lookup('k'), | default("x")
 * @param {string} t
 * @returns {string}
 */
function applyDjangoStyleFilters(t) {
  let s = t;
  /* Klaviyo: |divide:100 → Nunjucks: |divide(100) */
  s = s.replace(/\|\s*divide\s*:\s*(\d+(?:\.\d+)?)\b/gi, '|divide($1)');
  s = s.replace(/\|\s*lookup\s*:\s*'([^']*)'/gi, "|lookup('$1')");
  s = s.replace(/\|\s*lookup\s*:\s*"([^"]*)"/gi, '|lookup("$1")');
  s = s.replace(
    /\|\s*default\s*:\s*'([^']*)'/gi,
    (_, v) => `| default(${JSON.stringify(v)})`
  );
  s = s.replace(
    /\|\s*default\s*:\s*"([^"]*)"/gi,
    (_, v) => `| default(${JSON.stringify(v)})`
  );
  s = s.replace(/\|\s*default\s*:\s*(\d+)\b/gi, '| default($1)');
  return s;
}

/**
 * @param {string} template
 * @returns {string}
 */
export function preprocessKlaviyoTemplate(template) {
  if (!template) return '';

  let t = normalizeQuotes(template);

  /*
   * Liquid (Braze) пишет {% elsif %} — в Jinja/Nunjucks/Klaviyo нужно {% elif %},
   * иначе парсер ругается на «expected block end in if statement».
   */
  t = t.replace(/\{%\s*elsif\b/gi, '{% elif');

  /* два прохода — если после других замен появятся совпадения заново */
  for (let i = 0; i < 2; i += 1) {
    t = applyDjangoStyleFilters(t);
  }

  /* Django {% load module %} — в Nunjucks не нужен и ломает парсер */
  t = t.replace(/\{%\s*load\s+[^%]+\s*%\}/gi, '');

  /* Klaviyo: одиночные шаблонные теги → заглушки для превью */
  const singletonStubs = [
    [/\{%\s*manage_preferences\s*%\}/gi, '<a href="#">Manage preferences</a>'],
    [/\{%\s*web_view\s*%\}/gi, '<a href="#">View in browser</a>'],
    [/\{%\s*unsubscribe(?:_link)?\s*%\}/gi, '<a href="#">Unsubscribe</a>'],
  ];

  for (const [re, replacement] of singletonStubs) {
    t = t.replace(re, replacement);
  }

  /*
   * Klaviyo: {% currency_format expr %} → вывод числа как {{ expr }}
   * (формат валюты в превью не повторяем)
   */
  t = t.replace(/\{%\s*currency_format\s+([^%]+?)\s*%\}/gi, (_, expr) => {
    const e = String(expr || '').trim();
    return e ? `{{ ${e} }}` : '';
  });

  /* Тег stylesheet в HTML-блоках Klaviyo */
  t = t.replace(/\{%\s*stylesheet\s+[^%]*%\}/gi, '<!-- stylesheet (preview) -->');

  /*
   * Блоки customobject / customobjects часто завязаны на окружение Klaviyo —
   * убираем только оболочку, содержимое между тегами оставляем (может быть пустым).
   */
  t = t.replace(
    /\{%\s*customobject[\s\S]*?%\}/gi,
    '<!-- customobject start -->'
  );
  t = t.replace(/\{%\s*endcustomobject\s*%\}/gi, '<!-- customobject end -->');

  t = t.replace(/\{%\s*customobjects[\s\S]*?%\}/gi, '<!-- customobjects start -->');
  t = t.replace(/\{%\s*endcustomobjects\s*%\}/gi, '<!-- customobjects end -->');

  /* финальный проход фильтров после др. замен */
  t = applyDjangoStyleFilters(t);

  return t;
}
