'use client';

import { useEffect, useState } from 'react';
import styles from './PptViewer.module.css';

interface PptViewerProps {
  fileUrl: string;
  fileName: string;
}

export default function PptViewer({ fileUrl, fileName }: PptViewerProps) {
  const [viewerUrl, setViewerUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!fileUrl) return;
    // Microsoft Office Online Viewer renders PPT/PPTX inline in an iframe
    const encoded = encodeURIComponent(fileUrl);
    setViewerUrl(`https://view.officeapps.live.com/op/view.aspx?src=${encoded}`);
  }, [fileUrl]);

  return (
    <div className={styles.wrapper}>
      <div className={styles.header}>
        <span className={styles.icon}>📊</span>
        <span className={styles.title}>{fileName}</span>
      </div>
      {viewerUrl ? (
        <iframe
          className={styles.iframe}
          src={viewerUrl}
          title={`Presentasi: ${fileName}`}
          allowFullScreen
          sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
        />
      ) : (
        <div className={styles.loading}>Memuat presentasi…</div>
      )}
      <div className={styles.fallback}>
        <a href={fileUrl} download={fileName} className={styles.downloadLink}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          Unduh file asli
        </a>
      </div>
    </div>
  );
}
