import React, { useState } from 'react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { MediaAttachment } from '@/contexts/PostsContext';
import { Download, ZoomIn, ZoomOut, X, ChevronLeft, ChevronRight, FileText } from 'lucide-react';

interface Props {
  media: MediaAttachment[];
  startIndex?: number;
  open: boolean;
  onClose: () => void;
}

const MediaLightbox: React.FC<Props> = ({ media, startIndex = 0, open, onClose }) => {
  const [index, setIndex] = useState(startIndex);
  const [zoom, setZoom] = useState(1);

  React.useEffect(() => {
    if (open) {
      setIndex(startIndex);
      setZoom(1);
    }
  }, [open, startIndex]);

  if (!media.length) return null;
  const current = media[index];

  const next = () => { setIndex((i) => (i + 1) % media.length); setZoom(1); };
  const prev = () => { setIndex((i) => (i - 1 + media.length) % media.length); setZoom(1); };

  const handleDownload = async () => {
    try {
      const res = await fetch(current.url);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = current.name || `media-${index + 1}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      window.open(current.url, '_blank');
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-5xl w-[95vw] h-[90vh] p-0 bg-background border-border flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2 border-b border-border bg-card shrink-0">
          <span className="text-sm text-foreground truncate">
            {current.name || `${index + 1} / ${media.length}`}
          </span>
          <div className="flex items-center gap-1">
            {(current.type === 'image' || current.type === 'gif') && (
              <>
                <Button variant="ghost" size="icon" onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}>
                  <ZoomOut className="w-4 h-4" />
                </Button>
                <Button variant="ghost" size="icon" onClick={() => setZoom((z) => Math.min(4, z + 0.25))}>
                  <ZoomIn className="w-4 h-4" />
                </Button>
              </>
            )}
            <Button variant="ghost" size="icon" onClick={handleDownload}>
              <Download className="w-4 h-4" />
            </Button>
            <Button variant="ghost" size="icon" onClick={onClose}>
              <X className="w-4 h-4" />
            </Button>
          </div>
        </div>

        <div className="relative flex-1 flex items-center justify-center bg-black/90 overflow-auto">
          {media.length > 1 && (
            <>
              <button onClick={prev} className="absolute left-2 z-10 bg-card/80 hover:bg-card rounded-full p-2 text-foreground">
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button onClick={next} className="absolute right-2 z-10 bg-card/80 hover:bg-card rounded-full p-2 text-foreground">
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}

          {(current.type === 'image' || current.type === 'gif') && (
            <img
              src={current.url}
              alt={current.name || ''}
              style={{ transform: `scale(${zoom})`, transition: 'transform 0.2s' }}
              className="max-w-full max-h-full object-contain"
            />
          )}
          {current.type === 'video' && (
            <video src={current.url} controls className="max-w-full max-h-full" />
          )}
          {current.type === 'document' && (
            current.mimeType === 'application/pdf' ? (
              <iframe src={current.url} className="w-full h-full bg-white" title={current.name || 'PDF'} />
            ) : (
              <div className="flex flex-col items-center justify-center text-foreground gap-3">
                <FileText className="w-16 h-16" />
                <p className="text-sm">{current.name || 'Documento'}</p>
                <Button onClick={handleDownload}>Baixar arquivo</Button>
              </div>
            )
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default MediaLightbox;
