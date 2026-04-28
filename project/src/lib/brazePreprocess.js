/**
 * Превращает типичный синтаксис Braze в Liquid, который понимает LiquidJS.
 * Полного паритета с движком Braze нет — для финальной проверки используйте Braze.
 */

/**
 * @param {string} template
 * @returns {string}
 */
export function preprocessBrazeTemplate(template) {
  if (!template) return '';

  let t = template;

  /* Braze default attributes: {{${first_name}}} → {{ first_name }} */
  t = t.replace(/\{\{\$\{([^}]+)\}\}\}/g, (_, inner) => {
    const name = String(inner).trim();
    return `{{ ${name} }}`;
  });

  /* Частый braze-вариант: {{$email_address}} → {{ email_address }} */
  t = t.replace(/\{\{\s*\$([a-zA-Z_][\w.]*)\s*\}\}/g, '{{ $1 }}');

  /*
   * Артефакты с лишними фигурными скобками в Braze-переменных:
   *   {{{ $cbid }} | lid: '...' }}  или  {{ {{ $cbid }} | lid: '...' }}
   * LiquidJS это не парсит, нормализуем в обычный output tag.
   */
  t = t.replace(
    /\{\{\s*\{\{\s*\$?([a-zA-Z_][\w.]*)\s*\}\}\s*(\|[^}]*)\}\}/g,
    '{{ $1 $2 }}'
  );
  t = t.replace(
    /\{\{\{\s*\$?([a-zA-Z_][\w.]*)\s*\}\}\s*(\|[^}]*)\}\}/g,
    '{{ $1 $2 }}'
  );

  /*
   * Content blocks (как у вас в шаблоне):
   * {{content_blocks.${ORDERINFO_content_block} | id: 'cb1'}}
   * → {{ content_blocks | braze_content_block_id: ORDERINFO_content_block, 'cb1' }}
   */
  t = t.replace(
    /\{\{\s*content_blocks\.\$\{\s*([^}]+?)\s*\}\s*\|\s*id\s*:\s*(['"])([^'"]*)\2\s*\}\}/gi,
    (_, varName, q, slot) => {
      const v = String(varName).trim();
      return `{{ content_blocks | braze_content_block_id: ${v}, ${q}${slot}${q} }}`;
    }
  );

  /* {% abort_message(...) %} / {%- abort_message(...) -%} — в Braze останавливает рендер; в превью убираем */
  t = t.replace(/\{%-?\s*abort_message\s*\([^)]*\)\s*-?%\}/gi, '');

  /*
   * Braze/Liquid в проде иногда переваривает условия с группировкой через ( ),
   * но LiquidJS в превью может падать с "invalid range syntax".
   * Для локального превью убираем скобки только в if/elsif-условиях.
   */
  t = t.replace(/\{%(-?)\s*(if|elsif)\s+([\s\S]*?)\s*(-?)%\}/gi, (_, leftTrim, kw, expr, rightTrim) => {
    const condition = String(expr || '');
    const looksLikeBooleanGroup =
      /[()]/.test(condition) && /\b(and|or)\b/i.test(condition);
    const left = leftTrim ? '{%-' : '{%';
    const right = rightTrim ? '-%}' : '%}';
    if (!looksLikeBooleanGroup) {
      return `${left} ${kw} ${condition.trim()} ${right}`;
    }
    const normalized = condition.replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
    return `${left} ${kw} ${normalized} ${right}`;
  });

  /*
   * Braze-шаблоны иногда делают:
   *   {% assign order_lines_info = order_lines_info | json %}
   * и дальше итерируются по order_lines_info как по массиву.
   * В LiquidJS это превращает массив в строку и ломает for/size.
   * Для превью оставляем исходную коллекцию при таком самоприсваивании.
   */
  t = t.replace(
    /\{%-?\s*assign\s+([a-zA-Z_][\w.]*)\s*=\s*\1\s*\|\s*json\s*-?%\}/g,
    '{% assign $1 = $1 %}'
  );

  /*
   * Braze-шаблоны иногда вставляют output-скобки в assign:
   *   {% assign encoded_email = {{ email_address }} | base64_encode %}
   * LiquidJS считает это invalid value expression.
   * Для превью убираем {{ ... }} внутри правой части assign.
   */
  t = t.replace(
    /\{%(-?)\s*assign\s+([a-zA-Z_][\w.]*)\s*=\s*([\s\S]*?)\s*(-?)%\}/gi,
    (_, leftTrim, name, rhs, rightTrim) => {
      const left = leftTrim ? '{%-' : '{%';
      const right = rightTrim ? '-%}' : '%}';
      const normalizedRhs = String(rhs || '')
        .replace(/\{\{\s*([\s\S]*?)\s*\}\}/g, '$1')
        /* Braze: $var в выражениях assign → Liquid var */
        .replace(/\$([a-zA-Z_][\w.]*)/g, '$1')
        /* Хвостовой апостроф после переменной в фильтре: append: var' */
        .replace(/\|\s*(append|prepend)\s*:\s*([a-zA-Z_][\w.]*)'(\s*)$/i, '| $1: $2$3')
        .trim();
      return `${left} assign ${name} = ${normalizedRhs} ${right}`;
    }
  );

  /*
   * Braze-плейсхолдеры вида ${var} внутри Liquid-тегов:
   *   {{ ${cbid} | lid: '...' }}  /  {% assign x = ${foo} %}
   * LiquidJS это не понимает, приводим к обычному Liquid-синтаксису.
   */
  t = t.replace(/(\{\{[\s\S]*?\}\}|\{%-?[\s\S]*?-?%\})/g, (tag) =>
    tag.replace(/\$\{([a-zA-Z_][\w.]*)\}/g, '$1')
  );

  return t;
}
