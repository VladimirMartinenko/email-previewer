'use client';

import { useState, ChangeEvent } from 'react';

export default function EmailPreviewer() {
  const [htmlCode, setHtmlCode] = useState<string>('');
  const [client, setClient] = useState<'raw' | 'gmail' | 'outlook'>('raw');
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');

  const applyHacks = (raw: string): string => {
    let modified = raw;

    if (client === 'gmail' || client === 'outlook') {
      // Базовый reset + !important на ключевые свойства
      modified = modified.replace(
        /font-size\s*:\s*([^;]+);/gi,
        'font-size: $1 !important; line-height: 1.4 !important;'
      );
      modified = modified.replace(
        /padding\s*:\s*([^;]+);/gi,
        'padding: $1 !important;'
      );
    }

    if (client === 'gmail') {
      // Gmail mobile часто игнорирует узкие media queries
      modified = modified.replace(
        /@media\s*\([^)]*max-width:\s*480px[^)]*\)/gi,
        '@media only screen and (max-width: 480px), screen and (max-device-width: 480px)'
      );

      // Кнопки — один из самых частых багов
      modified = modified.replace(
        /(<a[^>]*class="[^"]*btn[^"]*"[^>]*style=")([^"]*)"/gi,
        '$1$2; display: inline-block !important; padding: 12px 24px !important; line-height: normal !important;"'
      );

      // Принудительный desktop-вид в некоторых случаях (ghost table)
      if (!modified.includes('ghost')) {
        modified = modified.replace(
          /<body[^>]*>/,
          '<body><table width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center"><table width="600" cellpadding="0" cellspacing="0" border="0" class="ghost"><tr><td>'
        );
        modified = modified.replace(
          /<\/body>/,
          '</td></tr></table></td></tr></table></body>'
        );
      }
    }

    if (client === 'outlook') {
      // mso-conditional для старого Outlook
      const msoStart = '<!--[if mso]>';
      const msoEnd = '<![endif]-->';
      if (!modified.includes(msoStart)) {
        modified = modified.replace(
          /<body[^>]*>/,
          `<body>${msoStart}
          <v:background xmlns:v="urn:schemas-microsoft-com:vml" fill="true">
            <v:fill color="#ffffff"/>
          </v:background>
          <table width="600" cellpadding="0" cellspacing="0" border="0"><tr><td>${msoEnd}`
        );
        modified = modified.replace(/<\/body>/, `${msoStart}</td></tr></table>${msoEnd}</body>`);
      }
    }

    return modified;
  };

  const processedHtml = applyHacks(htmlCode || '<p>Вставьте HTML письма сюда</p>');

  const frameWidth = device === 'mobile' ? '380px' : '100%';
  const frameHeight = device === 'mobile' ? '667px' : '100%';
  const borderStyle = device === 'mobile' 
    ? 'border: 14px solid #000; border-radius: 40px; overflow: hidden;' 
    : 'border: 1px solid #ddd; border-radius: 8px;';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', padding: '16px', gap: '16px' }}>
      <h2>Превью HTML → Gmail / Outlook</h2>

      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
        <select value={client} onChange={e => setClient(e.target.value as any)}>
          <option value="raw">Без хаков (браузер)</option>
          <option value="gmail">Gmail (мобильный + web)</option>
          <option value="outlook">Outlook (desktop + mobile)</option>
        </select>

        <select value={device} onChange={e => setDevice(e.target.value as any)}>
          <option value="desktop">Desktop</option>
          <option value="mobile">Mobile</option>
        </select>
      </div>

      <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
        {/* Редактор */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <label>HTML-код письма:</label>
          <textarea
            value={htmlCode}
            onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setHtmlCode(e.target.value)}
            style={{ flex: 1, fontFamily: 'monospace', padding: '12px', border: '1px solid #ccc', borderRadius: '6px', resize: 'none' }}
            spellCheck={false}
          />
        </div>

        {/* Превью */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div>Превью ({client} / {device})</div>
          <div style={{ 
            width: frameWidth, 
            height: frameHeight, 
            margin: '0 auto',
            ...borderStyle,
            background: 'white',
            position: 'relative'
          }}>
            <iframe
              srcDoc={processedHtml}
              sandbox="allow-scripts"
              title="Email Preview"
              style={{ width: '100%', height: '100%', border: 'none' }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}