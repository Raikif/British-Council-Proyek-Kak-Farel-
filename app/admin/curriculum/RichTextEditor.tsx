'use client';

import { useRef, useEffect, useState } from 'react';
import styles from './curriculum.module.css';

interface RichTextEditorProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}

type ToolbarButton = 
  | { type: 'separator' }
  | { command: string; label: string; icon: string; title: string; value?: string };

const TOOLBAR_BUTTONS: ToolbarButton[] = [
  { command: 'bold', label: 'Tebal', icon: '<strong>B</strong>', title: 'Bold (Ctrl+B)' },
  { command: 'italic', label: 'Miring', icon: '<em>I</em>', title: 'Italic (Ctrl+I)' },
  { command: 'underline', label: 'Garis bawah', icon: '<u>U</u>', title: 'Underline (Ctrl+U)' },
  { command: 'strikeThrough', label: 'Coret', icon: '<s>S</s>', title: 'Strikethrough' },
  { type: 'separator' },
  { command: 'insertOrderedList', label: 'Bernomor', icon: '1.', title: 'Numbered List' },
  { command: 'insertUnorderedList', label: 'Bullet', icon: '•', title: 'Bulleted List' },
  { type: 'separator' },
  { command: 'justifyLeft', label: 'Kiri', icon: '⬛', title: 'Align Left' },
  { command: 'justifyCenter', label: 'Tengah', icon: '⬜', title: 'Align Center' },
  { command: 'justifyRight', label: 'Kanan', icon: '⬛', title: 'Align Right' },
  { type: 'separator' },
  { command: 'formatBlock', value: 'h2', label: 'H2', icon: 'H2', title: 'Heading 2' },
  { command: 'formatBlock', value: 'h3', label: 'H3', icon: 'H3', title: 'Heading 3' },
  { command: 'formatBlock', value: 'p', label: 'Normal', icon: '¶', title: 'Paragraph' },
  { type: 'separator' },
  { command: 'removeFormat', label: 'Bersihkan', icon: '✕', title: 'Clear Formatting' },
];

export default function RichTextEditor({ value, onChange, placeholder = 'Tulis konten artikel di sini...', className = '' }: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const [isComposing, setIsComposing] = useState(false);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;

    if (value !== editor.innerHTML) {
      editor.innerHTML = value;
    }
  }, [value]);

  function execCommand(command: string, valueArg?: string) {
    const editor = editorRef.current;
    if (!editor) return;

    editor.focus();
    
    if (command === 'formatBlock' && valueArg) {
      document.execCommand(command, false, valueArg);
    } else {
      document.execCommand(command, false, valueArg);
    }

    // Trigger onChange after command
    requestAnimationFrame(() => {
      if (editorRef.current) {
        onChange(editorRef.current.innerHTML);
      }
    });
  }

  function handleInput() {
    if (!isComposing && editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
  }

  function handleCompositionStart() {
    setIsComposing(true);
  }

  function handleCompositionEnd() {
    setIsComposing(false);
    if (editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    // Handle keyboard shortcuts
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey) {
      switch (e.key.toLowerCase()) {
        case 'b':
          e.preventDefault();
          execCommand('bold');
          break;
        case 'i':
          e.preventDefault();
          execCommand('italic');
          break;
        case 'u':
          e.preventDefault();
          execCommand('underline');
          break;
      }
    }
  }

  function handlePaste(e: React.ClipboardEvent) {
    e.preventDefault();
    const text = e.clipboardData.getData('text/plain');
    document.execCommand('insertText', false, text);
    requestAnimationFrame(() => {
      if (editorRef.current) {
        onChange(editorRef.current.innerHTML);
      }
    });
  }

  return (
    <div className={`${styles.richTextEditor} ${className}`}>
      <div className={styles.richTextToolbar} role="toolbar" aria-label="Format teks">
        {TOOLBAR_BUTTONS.map((btn, index) => {
          if ('type' in btn && btn.type === 'separator') {
            return <span key={`sep-${index}`} className={styles.toolbarSeparator} aria-hidden="true" />;
          }
          const button = btn as { command: string; label: string; icon: string; title: string; value?: string };
          return (
            <button
              key={button.command}
              type="button"
              className={styles.toolbarBtn}
              onClick={() => execCommand(button.command, button.value ?? '')}
              title={button.title}
              aria-label={button.label}
              style={{ userSelect: 'none' }}
              dangerouslySetInnerHTML={{ __html: button.icon }}
            />
          );
        })}
      </div>
      <div
        ref={editorRef}
        className={styles.richTextContent}
        contentEditable
        onInput={handleInput}
        onCompositionStart={handleCompositionStart}
        onCompositionEnd={handleCompositionEnd}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        data-placeholder={placeholder}
        role="textbox"
        aria-multiline="true"
        aria-label="Isi artikel"
      />
      <input type="hidden" value={value} readOnly />
    </div>
  );
}
