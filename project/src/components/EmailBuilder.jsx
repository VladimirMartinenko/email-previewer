import React, { useRef } from 'react';
import EmailEditor from 'react-email-editor';  // ← вот правильный импорт

function EmailBuilder() {
  const emailEditorRef = useRef(null);

  const exportHtml = () => {
    if (emailEditorRef.current?.editor) {
      emailEditorRef.current.editor.exportHtml((data) => {
        const { design, html } = data;
        console.log('Дизайн JSON:', design);
        console.log('Готовый HTML:', html);
        // Здесь можно отправить на сервер или показать в превью
      });
    }
  };

  const saveDesign = () => {
    if (emailEditorRef.current?.editor) {
      emailEditorRef.current.editor.saveDesign((design) => {
        console.log('Сохранённый дизайн:', design);
        // Отправь на бэкенд
      });
    }
  };

  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column' }}>
      <div style={{ padding: '10px', background: '#eee', display: 'flex', gap: '10px' }}>
        <button onClick={saveDesign}>Сохранить дизайн</button>
        <button onClick={exportHtml}>Экспорт HTML</button>
      </div>

      <div style={{ flex: 1 }}>
        <EmailEditor
          ref={emailEditorRef}
          style={{ height: '100%' }}
          // projectId: твой projectId из Unlayer dashboard (если используешь их облако)
          // appearance: { theme: 'dark' } и т.д. — кастомизация
        />
      </div>
    </div>
  );
}

export default EmailBuilder;