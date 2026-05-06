import React, { useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Image as ImageIcon, FileText, X, Loader2, Send, Film } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useAnnouncements, AnnouncementMedia } from '@/contexts/AnnouncementsContext';

interface Props {
  open: boolean;
  onClose: () => void;
}

const SIZE_LIMIT = 10 * 1024 * 1024; // 10MB
const VIDEO_MAX_SEC = 60;

const CreateAnnouncement: React.FC<Props> = ({ open, onClose }) => {
  const { user } = useAuth();
  const { createAnnouncement } = useAnnouncements();
  const [content, setContent] = useState('');
  const [media, setMedia] = useState<AnnouncementMedia[]>([]);
  const [uploading, setUploading] = useState(false);
  const [posting, setPosting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [accept, setAccept] = useState('image/*');

  const reset = () => { setContent(''); setMedia([]); };

  const probeVideoDuration = (file: File): Promise<number> => new Promise((resolve) => {
    try {
      const url = URL.createObjectURL(file);
      const v = document.createElement('video');
      v.preload = 'metadata';
      v.onloadedmetadata = () => { URL.revokeObjectURL(url); resolve(v.duration || 0); };
      v.onerror = () => { URL.revokeObjectURL(url); resolve(0); };
      v.src = url;
    } catch { resolve(0); }
  });

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !user) return;
    if (file.size > SIZE_LIMIT) { toast.error('Arquivo muito grande (máx 10MB)'); return; }
    let type: AnnouncementMedia['type'];
    let durationSec: number | undefined;
    if (file.type.startsWith('video/')) {
      type = 'video';
      durationSec = await probeVideoDuration(file);
      if (!durationSec || durationSec > VIDEO_MAX_SEC) {
        toast.error(`Vídeo deve ter no máximo ${VIDEO_MAX_SEC}s`); return;
      }
    } else if (file.type.startsWith('image/')) {
      type = 'image';
    } else {
      type = 'document';
    }
    setUploading(true);
    try {
      const ext = (file.name.split('.').pop() || (type === 'image' ? 'jpg' : 'bin')).toLowerCase();
      const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from('announcement-media').upload(path, file, {
        cacheControl: '3600', upsert: false, contentType: file.type,
      });
      if (error) throw error;
      const { data } = supabase.storage.from('announcement-media').getPublicUrl(path);
      setMedia((cur) => [...cur, { type, url: data.publicUrl, name: file.name, mimeType: file.type, durationSec }]);
    } catch (err: any) {
      toast.error(`Falha no upload: ${err?.message || ''}`);
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async () => {
    if (media.length === 0) {
      toast.error('Anexe uma imagem, vídeo, GIF ou documento'); return;
    }
    setPosting(true);
    try {
      await createAnnouncement(content.trim(), media);
      toast.success('Aviso publicado! Disponível por 24h.', {
        action: { label: 'Postar outro', onClick: () => { reset(); } },
      });
      reset();
      onClose();
    } catch (e: any) {
      toast.error(`Erro: ${e?.message || ''}`);
    } finally {
      setPosting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Novo aviso (24h)</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <Textarea
            value={content}
            onChange={(e) => setContent(e.target.value.slice(0, 500))}
            placeholder="Compartilhe uma notícia ou alerta rápido sobre segurança e trabalho..."
            rows={4}
          />
          {media.length > 0 && (
            <div className="grid grid-cols-2 gap-2">
              {media.map((m, i) => (
                <div key={i} className="relative rounded-lg border border-border bg-muted overflow-hidden">
                  {m.type === 'image' ? (
                    <img src={m.url} alt="" className="w-full h-28 object-cover" />
                  ) : m.type === 'video' ? (
                    <video src={m.url} className="w-full h-28 object-cover" muted />
                  ) : (
                    <div className="flex items-center justify-center h-28 p-2">
                      <FileText className="w-6 h-6 text-primary" />
                      <span className="text-xs text-foreground ml-2 truncate">{m.name}</span>
                    </div>
                  )}
                  <button
                    onClick={() => setMedia((cur) => cur.filter((_, j) => j !== i))}
                    className="absolute top-1 right-1 w-6 h-6 bg-background/80 rounded-full flex items-center justify-center"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className="flex items-center gap-2">
            <button
              onClick={() => { setAccept('image/*'); setTimeout(() => fileRef.current?.click(), 0); }}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <ImageIcon className="w-4 h-4" /> Foto
            </button>
            <button
              onClick={() => { setAccept('video/mp4,video/webm,image/gif'); setTimeout(() => fileRef.current?.click(), 0); }}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Film className="w-4 h-4" /> Vídeo/GIF
            </button>
            <button
              onClick={() => { setAccept('.pdf,.doc,.docx'); setTimeout(() => fileRef.current?.click(), 0); }}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <FileText className="w-4 h-4" /> Documento
            </button>
            {uploading && <Loader2 className="w-4 h-4 animate-spin text-primary" />}
            <input ref={fileRef} type="file" accept={accept} className="hidden" onChange={handleFile} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={posting}>Cancelar</Button>
          <Button onClick={handleSubmit} disabled={posting || uploading}>
            {posting ? <><Loader2 className="w-4 h-4 mr-1 animate-spin" /> Publicando...</> : <><Send className="w-4 h-4 mr-1" /> Publicar</>}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default CreateAnnouncement;