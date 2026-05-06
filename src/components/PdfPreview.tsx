import React, { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Download, X } from 'lucide-react';

interface Props {
  blob: Blob | null;
  filename: string;
  open: boolean;
  onClose: () => void;
}

const PdfPreview: React.FC<Props> = ({ blob, filename, open, onClose }) => {
  const [url, setUrl] = useState<string>('');

  useEffect(() => {
    if (!blob) {
      setUrl('');
      return;
    }
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);

  const download = () => {
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-4xl w-[95vw] h-[90vh] flex flex-col p-0 gap-0">
        <DialogHeader className="px-4 py-3 border-b border-border">
          <DialogTitle className="text-base flex items-center justify-between">
            <span className="truncate">Pré-visualização: {filename}</span>
          </DialogTitle>
        </DialogHeader>
        <div className="flex-1 bg-muted overflow-hidden">
          {url ? (
            <iframe src={url} title="PDF preview" className="w-full h-full" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-sm text-muted-foreground">
              Gerando PDF...
            </div>
          )}
        </div>
        <DialogFooter className="px-4 py-3 border-t border-border">
          <Button variant="outline" onClick={onClose}><X className="w-4 h-4 mr-1" /> Fechar</Button>
          <Button onClick={download} disabled={!url}><Download className="w-4 h-4 mr-1" /> Baixar PDF</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default PdfPreview;
