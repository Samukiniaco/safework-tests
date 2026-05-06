import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { usePosts, MediaAttachment } from '@/contexts/PostsContext';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ArrowLeft, Send, Image, Video, FileText, X, Sparkles, BarChart3, Loader2 } from 'lucide-react';
import BottomNav from '@/components/BottomNav';
import { toast } from 'sonner';
import GifPicker from '@/components/GifPicker';
import PollEditor, { PollDraft } from '@/components/PollEditor';
import { supabase } from '@/integrations/supabase/client';

const POST_MAX_CHARS = 2000;
const MAX_ATTACHMENTS = 4;
const SIZE_LIMITS: Record<MediaAttachment['type'], number> = {
  image: 5 * 1024 * 1024,
  video: 20 * 1024 * 1024,
  document: 10 * 1024 * 1024,
  gif: 5 * 1024 * 1024,
};
const SIZE_LABEL: Record<MediaAttachment['type'], string> = {
  image: '5 MB',
  video: '20 MB',
  document: '10 MB',
  gif: '5 MB',
};

const randomToken = () =>
  (typeof crypto !== 'undefined' && (crypto as any).randomUUID
    ? (crypto as any).randomUUID().replace(/-/g, '').slice(0, 10)
    : Math.random().toString(36).slice(2, 12));

const extFromMime = (mime: string, fallback: string) => {
  if (!mime) return fallback;
  const map: Record<string, string> = {
    'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif',
    'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov',
    'application/pdf': 'pdf',
    'application/msword': 'doc',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
    'application/vnd.ms-excel': 'xls',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
    'application/vnd.ms-powerpoint': 'ppt',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  };
  return map[mime] || fallback;
};

const CreatePost = () => {
  const [content, setContent] = useState('');
  const [media, setMedia] = useState<MediaAttachment[]>([]);
  const [posting, setPosting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const { user } = useAuth();
  const { addPost } = usePosts();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileAccept, setFileAccept] = useState('');
  const [gifOpen, setGifOpen] = useState(false);
  const [poll, setPoll] = useState<PollDraft | null>(null);

  const uploadToStorage = async (file: File, type: MediaAttachment['type']): Promise<string> => {
    if (!user) throw new Error('Sem usuário');
    const ext = extFromMime(file.type, type === 'image' ? 'jpg' : type === 'video' ? 'mp4' : 'bin');
    const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from('post-media').upload(path, file, {
      cacheControl: '3600', upsert: false, contentType: file.type,
    });
    if (error) throw error;
    const { data } = supabase.storage.from('post-media').getPublicUrl(path);
    return data.publicUrl;
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    const list = Array.from(files);
    e.target.value = '';
    for (const file of list) {
      let type: MediaAttachment['type'] = 'document';
      if (file.type.startsWith('image/')) type = 'image';
      else if (file.type.startsWith('video/')) type = 'video';

      if (file.size > SIZE_LIMITS[type]) {
        toast.error(`Arquivo muito grande (máx ${SIZE_LABEL[type]})`);
        continue;
      }
      if (media.length >= MAX_ATTACHMENTS) {
        toast.error(`Máximo de ${MAX_ATTACHMENTS} anexos por post`);
        break;
      }

      const ext = extFromMime(file.type, type === 'image' ? 'jpg' : type === 'video' ? 'mp4' : 'bin');
      const anonName =
        type === 'image' ? `imagem-${randomToken()}.${ext}` :
        type === 'video' ? `video-${randomToken()}.${ext}` :
        `arquivo-${randomToken()}.${ext}`;

      // Upload everything to Storage so the posts row stays small (no base64 payloads).
      try {
        setUploading(true);
        const url = await uploadToStorage(file, type);
        setMedia((cur) => cur.length >= MAX_ATTACHMENTS
          ? cur
          : [...cur, { type, url, name: anonName, mimeType: file.type }]);
      } catch (err: any) {
        toast.error(`Falha no upload: ${err?.message || ''}`);
      } finally {
        setUploading(false);
      }
    }
  };

  const openFilePicker = (accept: string) => {
    setFileAccept(accept);
    setTimeout(() => fileInputRef.current?.click(), 0);
  };

  const removeMedia = (idx: number) => setMedia((prev) => prev.filter((_, i) => i !== idx));

  const handlePost = async () => {
    if ((!content.trim() && media.length === 0) || !user) return;
    if (content.length > POST_MAX_CHARS) {
      toast.error(`Post excede o limite de ${POST_MAX_CHARS} caracteres`);
      return;
    }
    if (poll) {
      const validOpts = poll.options.filter((o) => o.text.trim().length > 0);
      if (!poll.question.trim() || validOpts.length < 2) {
        toast.error('Enquete precisa de pergunta e ao menos 2 opções');
        return;
      }
    }
    setPosting(true);
    try {
      await addPost(content.slice(0, POST_MAX_CHARS), media);
      if (poll && user) {
        // Find the post we just inserted (most recent by this user) to attach the poll.
        const { data: rec } = await supabase
          .from('posts')
          .select('id')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (rec?.id) {
          const closesAt = new Date(Date.now() + poll.durationHours * 3600 * 1000).toISOString();
          await supabase.from('polls' as any).insert({
            post_id: rec.id,
            user_id: user.id,
            question: poll.question.trim(),
            options: poll.options.filter((o) => o.text.trim().length > 0),
            closes_at: closesAt,
            show_results: poll.showResults,
          });
        }
      }
      navigate('/feed');
    } catch (e: any) {
      toast.error(e?.message || 'Erro ao publicar');
    } finally {
      setPosting(false);
    }
  };

  const overLimit = content.length > POST_MAX_CHARS;
  const nearLimit = content.length > POST_MAX_CHARS * 0.9;

  return (
    <div className="min-h-screen bg-background pb-20">
      <header className="sticky top-0 bg-card border-b border-border z-40 px-4 h-14 flex items-center justify-between">
        <button onClick={() => navigate(-1)} className="text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="font-display font-semibold text-foreground">Novo Post</h1>
        <Button size="sm" onClick={handlePost} disabled={posting || uploading || overLimit || (!content.trim() && media.length === 0)} className="gap-1">
          <Send className="w-3 h-3" /> {posting ? 'Publicando...' : uploading ? 'Enviando...' : 'Publicar'}
        </Button>
      </header>
      <div className="max-w-lg mx-auto p-4 space-y-4">
        <Textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Compartilhe algo sobre segurança do trabalho..."
          rows={6}
          className="resize-none text-base"
          autoFocus
          maxLength={POST_MAX_CHARS}
        />

        {media.length > 0 && (
          <div className="grid grid-cols-2 gap-2">
            {media.map((m, i) => (
              <div key={i} className="relative rounded-lg overflow-hidden border border-border bg-muted">
                {m.type === 'image' && <img src={m.url} alt="" className="w-full h-32 object-cover" />}
                {m.type === 'gif' && <img src={m.url} alt="GIF" className="w-full h-32 object-cover" />}
                {m.type === 'video' && <video src={m.url} className="w-full h-32 object-cover" />}
                {m.type === 'document' && (
                  <div className="flex flex-col items-center justify-center h-32 p-2">
                    <FileText className="w-8 h-8 text-muted-foreground mb-1" />
                    <span className="text-xs text-muted-foreground text-center truncate w-full">{m.name}</span>
                  </div>
                )}
                <button onClick={() => removeMedia(i)} className="absolute top-1 right-1 w-6 h-6 bg-background/80 rounded-full flex items-center justify-center">
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
            {uploading && (
              <div className="flex items-center justify-center h-32 rounded-lg border border-dashed border-border bg-muted/40 col-span-2">
                <Loader2 className="w-5 h-5 animate-spin text-primary mr-2" />
                <span className="text-xs text-muted-foreground">Enviando arquivo…</span>
              </div>
            )}
          </div>
        )}

        {poll && (
          <PollEditor draft={poll} onChange={setPoll} onRemove={() => setPoll(null)} />
        )}

        <div className="flex items-center gap-1 pt-2 border-t border-border">
          <button onClick={() => openFilePicker('image/*')} title="Foto" aria-label="Foto" className="flex items-center justify-center w-10 h-10 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors">
            <Image className="w-5 h-5" />
          </button>
          <button onClick={() => openFilePicker('video/*')} title="Vídeo" aria-label="Vídeo" className="flex items-center justify-center w-10 h-10 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors">
            <Video className="w-5 h-5" />
          </button>
          <button onClick={() => setGifOpen(true)} title="GIF" aria-label="GIF" className="flex items-center justify-center w-10 h-10 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors">
            <Sparkles className="w-5 h-5" />
          </button>
          <button onClick={() => openFilePicker('.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx')} title="Documento" aria-label="Documento" className="flex items-center justify-center w-10 h-10 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors">
            <FileText className="w-5 h-5" />
          </button>
          <button
            onClick={() => setPoll(poll ? null : {
              question: '',
              options: [{ id: 'o1', text: '' }, { id: 'o2', text: '' }],
              durationHours: 24,
              showResults: true,
            })}
            title="Enquete"
            aria-label="Enquete"
            className={`flex items-center justify-center w-10 h-10 rounded-lg transition-colors ${poll ? 'text-primary bg-primary/10' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}
          >
            <BarChart3 className="w-5 h-5" />
          </button>
        </div>

        <input ref={fileInputRef} type="file" accept={fileAccept} multiple className="hidden" onChange={handleFileSelect} />

        <p className={`text-xs text-right ${overLimit ? 'text-destructive font-semibold' : nearLimit ? 'text-accent font-medium' : 'text-muted-foreground'}`}>
          {content.length} / {POST_MAX_CHARS} caracteres
        </p>
      </div>
      <BottomNav />
      <GifPicker
        open={gifOpen}
        onClose={() => setGifOpen(false)}
        onPick={(url) =>
          setMedia((prev) => {
            if (prev.length >= MAX_ATTACHMENTS) {
              toast.error(`Máximo de ${MAX_ATTACHMENTS} anexos por post`);
              return prev;
            }
            return [...prev, { type: 'gif', url, name: `gif-${randomToken()}.gif`, mimeType: 'image/gif' }];
          })
        }
      />
    </div>
  );
};

export default CreatePost;
