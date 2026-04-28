import { useState, useEffect, useMemo, useRef } from 'react';
import {
  parsePayloadJson,
  renderLiquidTemplate,
  formatPayloadJson,
} from '../lib/emailLiquid';
import { renderKlaviyoStyleTemplate } from '../lib/klaviyoNunjucks';

const defaultPayload = `{
  "customer": {
    "first_name": "Anna",
    "email": "anna@example.com"
  },
  "order": {
    "id": "ORD-9921",
    "total": "$4,990"
  },
  "items": [
    { "name": "Email Course", "qty": 1 }
  ]
}`;

function EmailPreviewer() {
  const [htmlCode, setHtmlCode] = useState('');
  const [payloadJson, setPayloadJson] = useState(defaultPayload);
  const [renderedHtml, setRenderedHtml] = useState('');
  const [renderError, setRenderError] = useState(null);
  const [client, setClient] = useState('raw');
  const [device, setDevice] = useState('desktop');
  /** 'liquid' — Braze/Shopify; 'klaviyo' — Django/Jinja через Nunjucks (превью) */
  const [templateEngine, setTemplateEngine] = useState('liquid');
  const [jsonFormatError, setJsonFormatError] = useState(null);
  const [previewNonce, setPreviewNonce] = useState(0);
  const [previewPending, setPreviewPending] = useState(false);
  const [gotoLineInput, setGotoLineInput] = useState('');
  const [highlightLine, setHighlightLine] = useState(null);
  const htmlEditorRef = useRef(null);
  const htmlGutterRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    setPreviewPending(true);

    const parsed = parsePayloadJson(payloadJson);
    if (!parsed.ok) {
      if (!cancelled) {
        setRenderError(`JSON: ${parsed.error}`);
        setRenderedHtml(htmlCode);
        setPreviewNonce((n) => n + 1);
      }
      setPreviewPending(false);
      return () => {
        cancelled = true;
      };
    }

    const tpl = htmlCode || '';
    const renderer =
      templateEngine === 'klaviyo'
        ? renderKlaviyoStyleTemplate(tpl, parsed.data)
        : renderLiquidTemplate(tpl, parsed.data);

    renderer
      .then((html) => {
        if (!cancelled) {
          setRenderError(null);
          setRenderedHtml(html);
          setPreviewNonce((n) => n + 1);
        }
      })
      .catch((e) => {
        if (!cancelled) {
          const detail = e?.message || String(e);
          const prefix =
            templateEngine === 'klaviyo' ? 'Klaviyo (Nunjucks)' : 'Liquid';
          setRenderError(`${prefix}: ${detail}`);
          setRenderedHtml(htmlCode);
          setPreviewNonce((n) => n + 1);
        }
      })
      .finally(() => {
        if (!cancelled) setPreviewPending(false);
      });

    return () => {
      cancelled = true;
    };
  }, [htmlCode, payloadJson, templateEngine]);

  const handleFormatJson = () => {
    const result = formatPayloadJson(payloadJson);
    if (result.ok) {
      setJsonFormatError(null);
      setPayloadJson(result.text);
    } else {
      setJsonFormatError(result.error);
    }
  };

  const applyHacks = (raw) => {
    let modified =
      raw ||
      '<p style="text-align:center; padding:40px;">Paste your email HTML here</p>';

    if (client === 'gmail' || client === 'outlook') {
      modified = modified.replace(
        /font-size\s*:\s*([^;]+);/gi,
        'font-size: $1 !important; line-height: 1.4 !important;'
      );
      modified = modified.replace(
        /padding\s*:\s*([^;]+);/gi,
        'padding: $1 !important;'
      );
      modified = modified.replace(
        /margin\s*:\s*([^;]+);/gi,
        'margin: $1 !important;'
      );
    }

    if (client === 'gmail') {
      modified = modified.replace(
        /@media\s*\([^)]*max-width:\s*480px[^)]*\)/gi,
        '@media only screen and (max-width: 480px), screen and (max-device-width: 480px)'
      );

      modified = modified.replace(
        /(<a[^>]*style=")([^"]*)"/gi,
        '$1$2; display: inline-block !important; padding: 12px 24px !important; line-height: normal !important;"'
      );

      if (!modified.includes('ghost-table') && !modified.includes('width="600"')) {
        modified = modified.replace(
          /<body[^>]*>/i,
          '<body><table width="100%" cellpadding="0" cellspacing="0" border="0" class="ghost-table"><tr><td align="center"><table width="600" cellpadding="0" cellspacing="0" border="0"><tr><td>'
        );
        modified = modified.replace(
          /<\/body>/i,
          '</td></tr></table></td></tr></table></body>'
        );
      }
    }

    if (client === 'outlook') {
      const msoStart = '<!--[if mso]>';
      const msoEnd = '<![endif]-->';
      if (!modified.includes(msoStart)) {
        modified = modified.replace(
          /<body[^>]*>/i,
          `<body>${msoStart}
          <v:background xmlns:v="urn:schemas-microsoft-com:vml" fill="true">
            <v:fill color="#ffffff"/>
          </v:background>
          <table width="600" cellpadding="0" cellspacing="0" border="0"><tr><td>${msoEnd}`
        );
        modified = modified.replace(
          /<\/body>/i,
          `${msoStart}</td></tr></table>${msoEnd}</body>`
        );
      }
    }

    return modified;
  };

  const processedHtml = useMemo(
    () => applyHacks(renderedHtml),
    [renderedHtml, client]
  );
  const htmlLineNumbers = useMemo(() => {
    const lineCount = (htmlCode.match(/\n/g)?.length || 0) + 1;
    return Array.from({ length: Math.max(1, lineCount) }, (_, i) => i + 1);
  }, [htmlCode]);

  const syncHtmlEditorScroll = (e) => {
    const el = e.target;
    if (htmlGutterRef.current) {
      htmlGutterRef.current.scrollTop = el.scrollTop;
      htmlGutterRef.current.scrollLeft = el.scrollLeft;
    }
  };

  const handleHtmlGutterWheel = (e) => {
    if (!htmlEditorRef.current) return;
    e.preventDefault();
    const ta = htmlEditorRef.current;
    if (e.shiftKey) {
      ta.scrollLeft += e.deltaY;
    } else {
      ta.scrollTop += e.deltaY;
    }
    if (htmlGutterRef.current) {
      htmlGutterRef.current.scrollTop = ta.scrollTop;
      htmlGutterRef.current.scrollLeft = ta.scrollLeft;
    }
  };

  const handleGotoLine = () => {
    if (!htmlEditorRef.current) return;
    const requested = Number.parseInt(gotoLineInput, 10);
    if (!Number.isFinite(requested)) return;

    const lineCount = htmlLineNumbers.length;
    const line = Math.min(Math.max(requested, 1), lineCount);
    const source = htmlCode || '';
    const lines = source.split('\n');
    let start = 0;
    for (let i = 0; i < line - 1; i += 1) {
      start += (lines[i]?.length || 0) + 1;
    }
    const end = start + (lines[line - 1]?.length || 0);

    htmlEditorRef.current.focus();
    htmlEditorRef.current.setSelectionRange(start, end);

    const lineHeightPx = 20;
    const paddingTopPx = 12;
    const targetTop = paddingTopPx + (line - 1) * lineHeightPx;
    htmlEditorRef.current.scrollTop = Math.max(0, targetTop - lineHeightPx * 2);
    if (htmlGutterRef.current) {
      htmlGutterRef.current.scrollTop = htmlEditorRef.current.scrollTop;
    }

    setHighlightLine(line);
    window.setTimeout(() => setHighlightLine(null), 1200);
  };

  const frameStyle = {
    width: device === 'mobile' ? '380px' : '100%',
    height: device === 'mobile' ? '667px' : '100%',
    margin: '0 auto',
    background: 'white',
    border: device === 'mobile' ? '14px solid #000' : '1px solid #ddd',
    borderRadius: device === 'mobile' ? '40px' : '8px',
    overflow: 'hidden',
    boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
  };

  const textareaStyle = {
    flex: 1,
    fontFamily: 'monospace',
    fontSize: '14px',
    lineHeight: '20px',
    padding: '12px',
    border: '1px solid #ccc',
    borderRadius: '6px',
    resize: 'none',
    background: '#fff',
    minHeight: 0,
    width: '100%',
    boxSizing: 'border-box',
    overflow: 'auto',
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100vh',
        maxHeight: '100vh',
        padding: '16px',
        gap: '16px',
        fontFamily: 'system-ui, sans-serif',
        background: '#f8f9fa',
        boxSizing: 'border-box',
        overflow: 'hidden',
      }}
    >
      <div>
        <h2 style={{ margin: 0 }}>Email Preview — Gmail / Outlook simulation</h2>
        <p style={{ margin: '8px 0 0', color: '#555', fontSize: '14px' }}>
          <strong>Liquid</strong> mode uses Braze / Shopify semantics (Braze preprocessing).{' '}
          <strong>Klaviyo</strong> mode preprocesses Klaviyo-like tags and renders via Nunjucks;
          filters <code>lookup</code> and <code>divide</code> are included. JSON root keys are
          available as variables plus <code>payload</code>. Final validation should be done in
          Klaviyo.
        </p>
      </div>

      <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', alignItems: 'center' }}>
        <label>
          Template engine:
          <select
            value={templateEngine}
            onChange={(e) => setTemplateEngine(e.target.value)}
            style={{ marginLeft: '8px' }}
          >
            <option value="liquid">Liquid (Braze / Shopify)</option>
            <option value="klaviyo">Klaviyo-like (Nunjucks)</option>
          </select>
        </label>

        <label>
          Client:
          <select value={client} onChange={(e) => setClient(e.target.value)}>
            <option value="raw">Regular browser</option>
            <option value="gmail">Gmail-like</option>
            <option value="outlook">Outlook-like</option>
          </select>
        </label>

        <label>
          Device:
          <select value={device} onChange={(e) => setDevice(e.target.value)}>
            <option value="desktop">Desktop</option>
            <option value="mobile">Mobile</option>
          </select>
        </label>
      </div>

      <div
        style={{
          flex: 1,
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr)',
          gap: '16px',
          minHeight: 0,
          alignItems: 'stretch',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            minWidth: 0,
            minHeight: 0,
            flex: 1,
            height: '100%',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              flexWrap: 'wrap',
            }}
          >
            <label style={{ fontWeight: 'bold' }}>HTML / Liquid template:</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <input
                type="number"
                min="1"
                value={gotoLineInput}
                onChange={(e) => setGotoLineInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleGotoLine();
                }}
                placeholder="Line"
                style={{
                  width: '82px',
                  fontSize: '13px',
                  padding: '5px 8px',
                  border: '1px solid #ccc',
                  borderRadius: '6px',
                  background: '#fff',
                }}
              />
              <button
                type="button"
                onClick={handleGotoLine}
                style={{
                  padding: '6px 10px',
                  fontSize: '13px',
                  borderRadius: '6px',
                  border: '1px solid #ccc',
                  background: '#fff',
                  cursor: 'pointer',
                }}
              >
                Go
              </button>
            </div>
          </div>
          <div
            style={{
              flex: 1,
              display: 'flex',
              minHeight: 0,
              border: '1px solid #ccc',
              borderRadius: '6px',
              background: '#fff',
              overflow: 'hidden',
            }}
          >
            <div
              ref={htmlGutterRef}
              onWheel={handleHtmlGutterWheel}
              style={{
                width: '52px',
                flexShrink: 0,
                padding: '12px 8px',
                borderRight: '1px solid #eee',
                background: '#fafafa',
                color: '#777',
                fontFamily: 'monospace',
                fontSize: '14px',
                lineHeight: '20px',
                textAlign: 'right',
                userSelect: 'none',
                overflow: 'auto',
                whiteSpace: 'pre',
                cursor: 'default',
              }}
            >
              {htmlLineNumbers.map((line) => (
                <div
                  key={line}
                  style={{
                    background:
                      highlightLine === line ? 'rgba(255, 214, 10, 0.35)' : 'transparent',
                    borderRadius: '3px',
                    paddingRight: '2px',
                  }}
                >
                  {line}
                </div>
              ))}
            </div>
            <textarea
              ref={htmlEditorRef}
              value={htmlCode}
              onChange={(e) => setHtmlCode(e.target.value)}
              onScroll={syncHtmlEditorScroll}
              wrap="off"
              style={{
                ...textareaStyle,
                flex: 1,
                border: 'none',
                borderRadius: 0,
                minHeight: 0,
                minWidth: 0,
                margin: 0,
              }}
              spellCheck={false}
              placeholder={`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
</head>
<body style="font-family: sans-serif;">
  <p>Hello, {{ customer.first_name }}!</p>
  <p>Order <strong>{{ order.id }}</strong> totaling {{ order.total }}.</p>
  {% for item in items %}
    <p>— {{ item.name }} × {{ item.qty }}</p>
  {% endfor %}
</body>
</html>`}
            />
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            minWidth: 0,
            minHeight: 0,
            flex: 1,
            height: '100%',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 'bold' }}>
              Превью ({templateEngine === 'klaviyo' ? 'klaviyo~' : 'liquid'} / {client} /{' '}
              {device})
            </span>
            {previewPending && (
              <span style={{ fontSize: '12px', color: '#666' }}>Updating…</span>
            )}
          </div>
          {renderError && (
            <div
              style={{
                padding: '8px 10px',
                background: '#fff3cd',
                border: '1px solid #ffc107',
                borderRadius: '6px',
                fontSize: '13px',
                color: '#856404',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                maxHeight: '160px',
                overflow: 'auto',
              }}
            >
              {renderError}
            </div>
          )}
          <div style={{ ...frameStyle, flex: 1, minHeight: 0 }}>
            <iframe
              key={previewNonce}
              srcDoc={processedHtml}
              sandbox="allow-scripts"
              title="Email Preview"
              style={{ width: '100%', height: '100%', border: 'none' }}
            />
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            minWidth: 0,
            minHeight: 0,
            flex: 1,
            height: '100%',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <span style={{ fontWeight: 'bold' }}>JSON payload:</span>
            <button
              type="button"
              onClick={handleFormatJson}
              style={{
                padding: '6px 12px',
                fontSize: '13px',
                borderRadius: '6px',
                border: '1px solid #ccc',
                background: '#fff',
                cursor: 'pointer',
              }}
            >
              Format JSON
            </button>
          </div>
          {jsonFormatError && (
            <div style={{ fontSize: '13px', color: '#b00020' }}>
              Failed to format: {jsonFormatError}
            </div>
          )}
          <textarea
            value={payloadJson}
            onChange={(e) => {
              setPayloadJson(e.target.value);
              setJsonFormatError(null);
            }}
            wrap="off"
            style={textareaStyle}
            spellCheck={false}
          />
        </div>
      </div>
    </div>
  );
}

export default EmailPreviewer;
