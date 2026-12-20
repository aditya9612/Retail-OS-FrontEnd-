import React, { useRef } from 'react';
import { BsArrowRepeat, BsDownload, BsExclamationTriangle, BsPrinter } from 'react-icons/bs';
import Button from './Button';
import { Modal } from './Modal';
import './ui.css';

/**
 * Shared DocumentPreviewModal for PDF blobs, PNG previews (?mode=preview), or HTML thermal slips (?mode=view).
 */
const DocumentPreviewModal = ({
    open,
    onClose,
    title = 'Document Preview',
    subtitle = '',
    loading = false,
    error = '',
    previewType = 'pdf', // 'pdf' | 'image' | 'html'
    url = null,
    htmlContent = '',
    filename = 'document.pdf',
    headerExtras = null,
    onRetry = null,
    onDownload = null,
}) => {
    const frameRef = useRef(null);

    const handlePrint = () => {
        if (frameRef.current?.contentWindow) {
            try {
                frameRef.current.contentWindow.focus();
                frameRef.current.contentWindow.print();
                return;
            } catch {
                // fall through
            }
        }
        if (url && previewType === 'image') {
            const win = window.open('', '_blank', 'width=420,height=640');
            if (win) {
                win.document.write(
                    `<html><head><title>${title}</title><style>@page{size:80mm auto;margin:0}body{margin:0;padding:8px;display:flex;justify-content:center}img{max-width:100%;height:auto}</style></head><body><img src="${url}" onload="window.print()" /></body></html>`
                );
                win.document.close();
            }
        } else if (url) {
            window.open(url, '_blank');
        }
    };

    const handleTriggerDownload = () => {
        if (onDownload) {
            onDownload();
            return;
        }
        if (!url) return;
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    };

    const modalHeaderActions = (
        <>
            {headerExtras}
            {(url || htmlContent) && !loading && (
                <Button variant="primary" size="sm" onClick={handlePrint} icon={<BsPrinter size={13} />}>
                    Print
                </Button>
            )}
            {(url || onDownload) && !loading && (
                <Button variant="subtle-success" size="sm" onClick={handleTriggerDownload} icon={<BsDownload size={13} />}>
                    Download
                </Button>
            )}
        </>
    );

    return (
        <Modal
            open={open}
            onClose={onClose}
            title={title}
            subtitle={subtitle}
            size={previewType === 'image' ? 'md' : 'xl'}
            headerExtras={modalHeaderActions}
            bodyStyle={{
                padding: 0,
                background: previewType === 'image' ? '#e2e8f0' : '#525659',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                height: 'min(72dvh, 720px)',
            }}
        >
            {loading ? (
                <div style={{ textAlign: 'center', color: previewType === 'image' ? '#334155' : '#ffffff', padding: 32 }}>
                    <BsArrowRepeat size={28} className="spin" />
                    <div style={{ marginTop: 10, fontSize: 13.5, fontWeight: 600 }}>Loading document preview…</div>
                </div>
            ) : error ? (
                <div style={{ textAlign: 'center', color: previewType === 'image' ? '#dc2626' : '#fef2f2', padding: 32, maxWidth: 420 }}>
                    <BsExclamationTriangle size={30} color="#f59e0b" />
                    <div style={{ marginTop: 10, fontSize: 14, fontWeight: 600 }}>{error}</div>
                    {onRetry && (
                        <Button variant="primary" size="sm" onClick={onRetry} style={{ marginTop: 14 }}>
                            Retry
                        </Button>
                    )}
                </div>
            ) : previewType === 'image' && url ? (
                <div style={{ padding: 12, maxWidth: '100%', boxSizing: 'border-box' }}>
                    <div style={{ background: '#ffffff', padding: 12, borderRadius: 8, boxShadow: '0 8px 24px rgba(0,0,0,0.16)', maxWidth: 380, width: '100%', boxSizing: 'border-box' }}>
                        <img src={url} alt={title} style={{ width: '100%', display: 'block', borderRadius: 4 }} />
                    </div>
                </div>
            ) : previewType === 'html' && htmlContent ? (
                <iframe
                    ref={frameRef}
                    srcDoc={htmlContent}
                    title={title}
                    style={{ width: '100%', height: '100%', border: 'none', background: '#ffffff' }}
                />
            ) : url ? (
                <iframe
                    ref={frameRef}
                    src={url}
                    title={title}
                    style={{ width: '100%', height: '100%', border: 'none' }}
                />
            ) : (
                <div style={{ color: '#cbd5e1', fontSize: 13 }}>No preview content returned.</div>
            )}
        </Modal>
    );
};

export default DocumentPreviewModal;
