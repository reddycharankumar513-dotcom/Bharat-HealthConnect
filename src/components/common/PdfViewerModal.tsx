import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import {
  X,
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
  Download,
  Printer,
  Maximize2,
  Minimize2,
  ShieldCheck,
  Sparkles,
  FileText,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import { api } from '../../services/api';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

export interface PdfViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  referenceNumber?: string;
  pdfEndpoint: string;
  fileName: string;
  verificationToken?: string;
  onVerifyClick?: (token: string) => void;
  onAnalyzeWithAi?: () => void;
}

export const PdfViewerModal: React.FC<PdfViewerModalProps> = ({
  isOpen,
  onClose,
  title,
  referenceNumber,
  pdfEndpoint,
  fileName,
  verificationToken,
  onVerifyClick,
  onAnalyzeWithAi,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [isImage, setIsImage] = useState(false);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState(1.15);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const pdfDocRef = useRef<any>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);

  const cleanupBlob = useCallback(() => {
    setBlobUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, []);

  const loadDocument = useCallback(async () => {
    if (!isOpen || !pdfEndpoint) return;
    setLoading(true);
    setError('');
    setNumPages(0);
    setCurrentPage(1);
    cleanupBlob();
    pdfDocRef.current = null;

    try {
      const res = await api.fetchBlob(pdfEndpoint);
      if (!res.success || !res.blob) {
        setError(res.message || 'Unable to load authorized clinical document.');
        return;
      }

      const ct = (res.contentType || res.blob.type || '').toLowerCase();
      const url = URL.createObjectURL(res.blob);
      setBlobUrl(url);

      if (ct.startsWith('image/')) {
        setIsImage(true);
        setNumPages(1);
        return;
      }

      setIsImage(false);
      const buffer = await res.blob.arrayBuffer();
      const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
      const pdf = await loadingTask.promise;
      pdfDocRef.current = pdf;
      setNumPages(pdf.numPages || 1);
      setCurrentPage(1);
    } catch (err: any) {
      setError(err?.message || 'Failed to render PDF document.');
    } finally {
      setLoading(false);
    }
  }, [isOpen, pdfEndpoint, cleanupBlob]);

  useEffect(() => {
    if (isOpen) {
      loadDocument();
    } else {
      cleanupBlob();
      pdfDocRef.current = null;
    }
    return () => {
      cleanupBlob();
    };
  }, [isOpen, loadDocument, cleanupBlob]);

  useEffect(() => {
    let cancelled = false;
    const renderPage = async () => {
      if (!isOpen || isImage || !pdfDocRef.current || !canvasRef.current) return;
      try {
        const page = await pdfDocRef.current.getPage(currentPage);
        if (cancelled) return;
        const containerWidth = Math.max(280, Math.min(820, window.innerWidth - 48));
        const unscaledViewport = page.getViewport({ scale: 1 });
        const fitScale = window.innerWidth < 640 ? containerWidth / unscaledViewport.width : zoom;
        const effectiveScale = window.innerWidth < 640 ? fitScale * (zoom / 1.15) : zoom;
        const viewport = page.getViewport({ scale: Math.max(0.55, Math.min(2.6, effectiveScale)) });

        const canvas = canvasRef.current;
        const context = canvas.getContext('2d');
        if (!context) return;

        const outputScale = window.devicePixelRatio || 1;
        canvas.width = Math.floor(viewport.width * outputScale);
        canvas.height = Math.floor(viewport.height * outputScale);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const transform = outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : undefined;
        await page.render({ canvasContext: context, transform, viewport }).promise;
      } catch (err: any) {
        if (!cancelled) {
          setError(err?.message || 'Error rendering PDF page.');
        }
      }
    };
    renderPage();
    return () => {
      cancelled = true;
    };
  }, [isOpen, isImage, currentPage, zoom, numPages]);

  const handleDownload = () => {
    if (!blobUrl) return;
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = fileName || `${referenceNumber || 'bharat-healthconnect-record'}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handlePrint = () => {
    if (!blobUrl) return;
    const win = window.open(blobUrl, '_blank', 'noopener,noreferrer');
    if (win) {
      win.addEventListener('load', () => {
        try {
          win.print();
        } catch {
          // Browser native PDF viewer allows user print directly
        }
      });
    }
  };

  const toggleFullscreen = async () => {
    if (!modalRef.current) return;
    try {
      if (!document.fullscreenElement) {
        await modalRef.current.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      setIsFullscreen((prev) => !prev);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[100] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        ref={modalRef}
        className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden ${
          isFullscreen
            ? 'w-full h-full rounded-none'
            : 'w-full max-w-5xl max-h-[94vh] rounded-2xl'
        }`}
      >
        {/* Header Toolbar */}
        <div className="px-3 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-teal-600/10 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                {title}
              </h3>
              <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                {referenceNumber && (
                  <span className="font-mono font-semibold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-900/30 px-1.5 py-0.5 rounded">
                    {referenceNumber}
                  </span>
                )}
                <span className="hidden sm:inline truncate">{fileName}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {verificationToken && onVerifyClick && (
              <button
                type="button"
                onClick={() => onVerifyClick(verificationToken)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-100"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Verify QR</span>
              </button>
            )}
            {onAnalyzeWithAi && (
              <button
                type="button"
                onClick={onAnalyzeWithAi}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-violet-50 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300 text-xs font-semibold hover:bg-violet-100"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Analyze AI</span>
              </button>
            )}
            <button
              type="button"
              onClick={handlePrint}
              disabled={!blobUrl}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
              title="Print Document"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Print</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={!blobUrl}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700 disabled:opacity-40"
              title="Download PDF"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Toggle Fullscreen"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Close document preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Zoom & Page Controls Bar */}
        <div className="px-3 sm:px-5 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
              aria-label="Zoom out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono text-slate-600 dark:text-slate-300 min-w-[46px] text-center">
              {Math.round((zoom / 1.15) * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.15).toFixed(2))))}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
              aria-label="Zoom in"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          {!isImage && numPages > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
                aria-label="Previous page"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="font-medium text-slate-700 dark:text-slate-200">
                Page {currentPage} / {numPages}
              </span>
              <button
                type="button"
                disabled={currentPage >= numPages}
                onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
                aria-label="Next page"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Viewer Viewport */}
        <div className="flex-1 overflow-auto bg-slate-100 dark:bg-slate-950 p-3 sm:p-6 flex items-start justify-center min-h-[360px]">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3 text-slate-500">
              <RefreshCw className="w-7 h-7 animate-spin text-teal-600" />
              <p className="text-sm font-medium">Streaming private verified clinical PDF...</p>
            </div>
          ) : error ? (
            <div className="max-w-md w-full bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-xl p-5 text-center space-y-3 my-8">
              <AlertCircle className="w-8 h-8 text-rose-600 mx-auto" />
              <p className="text-sm font-semibold text-rose-800 dark:text-rose-200">{error}</p>
              <button
                type="button"
                onClick={loadDocument}
                className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
              >
                Retry Loading Document
              </button>
            </div>
          ) : isImage && blobUrl ? (
            <img
              src={blobUrl}
              alt={title}
              style={{ transform: `scale(${zoom / 1.15})`, transformOrigin: 'top center' }}
              className="max-w-full rounded-xl shadow-lg border border-slate-200 dark:border-slate-800 transition-transform"
            />
          ) : (
            <div className="bg-white shadow-xl rounded-lg overflow-hidden border border-slate-200">
              <canvas ref={canvasRef} className="block max-w-full h-auto" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
