import React, { useEffect, useRef, useState } from 'react';
import { Announcement, AnnouncementComment, useAnnouncements } from '@/contexts/AnnouncementsContext';
import { useAuth } from '@/contexts/AuthContext';
import { useUserRoles } from '@/hooks/useUserRole';
import { X, FileText, Heart, MessageCircle, Repeat2, Trash2, Send, Loader2, Pause, Play } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { toast } from 'sonner';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Input } from '@/components/ui/input';

interface Props {
  open: boolean;
  onClose: () => void;
  announcements: Announcement[];
  startIndex?: number;
}

const DURATION_MS = 6000;

const StoryViewer: React.FC<Props> = ({ open, onClose, announcements, startIndex = 0 }) => {
  const { user } = useAuth();
  const { isAdmin, isModerator } = useUserRoles(user?.id);
  const { toggleLike, repostAnnouncement, deleteAnnouncement, fetchComments, addComment, deleteComment } = useAnnouncements();
  const [idx, setIdx] = useState(startIndex);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<AnnouncementComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [loadingComments, setLoadingComments] = useState(false);
  const [posting, setPosting] = useState(false);
  const startRef = useRef(Date.now());
  const elapsedRef = useRef(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => { if (open) { setIdx(startIndex); setPaused(false); elapsedRef.current = 0; setProgress(0); } }, [open, startIndex]);

  // Reset elapsed when story changes
  useEffect(() => { elapsedRef.current = 0; setProgress(0); }, [idx]);

  // Determine duration: video media drives it, otherwise default
  const cur0 = announcements[Math.min(idx, announcements.length - 1)];
  const videoMedia = cur0?.media.find((m) => m.type === 'video');
  const durationMs = videoMedia?.durationSec ? videoMedia.durationSec * 1000 : DURATION_MS;

  useEffect(() => {
    if (!open) return;
    if (paused) return;
    startRef.current = Date.now();
    if (videoRef.current && videoMedia) { videoRef.current.play().catch(() => {}); }
    const interval = setInterval(() => {
      const elapsed = elapsedRef.current + (Date.now() - startRef.current);
      const pct = Math.min(1, elapsed / durationMs);
      setProgress(pct);
      if (pct >= 1) {
        clearInterval(interval);
        elapsedRef.current = 0;
        if (idx < announcements.length - 1) setIdx((i) => i + 1);
        else onClose();
      }
    }, 50);
    return () => {
      // Save elapsed time when paused or unmount
      elapsedRef.current = elapsedRef.current + (Date.now() - startRef.current);
      clearInterval(interval);
      if (videoRef.current) videoRef.current.pause();
    };
  }, [open, idx, paused, durationMs, announcements.length, onClose, videoMedia]);

  if (!open || announcements.length === 0) return null;
  const cur = announcements[Math.min(idx, announcements.length - 1)];
  if (!cur) return null;
  const expiresIn = formatDistanceToNow(new Date(cur.expires_at), { locale: ptBR, addSuffix: true });
  const firstImage = cur.media.find((m) => m.type === 'image');
  const firstVideo = cur.media.find((m) => m.type === 'video');
  const canDelete = !!user && (cur.user_id === user.id || isAdmin || isModerator);

  const openComments = async () => {
    setPaused(true);
    setCommentsOpen(true);
    setLoadingComments(true);
    try { setComments(await fetchComments(cur.id)); } finally { setLoadingComments(false); }
  };

  const handlePostComment = async () => {
    if (!commentText.trim()) return;
    setPosting(true);
    const text = commentText;
    setCommentText('');
    // Optimistic
    const tempId = `tmp-${Date.now()}`;
    setComments((cs) => [...cs, {
      id: tempId, announcement_id: cur.id, user_id: user?.id || '', parent_comment_id: null,
      content: text, created_at: new Date().toISOString(),
      authorName: 'Você', authorAvatar: '',
    }]);
    try {
      const created = await addComment(cur.id, text);
      if (created) {
        setComments((cs) => cs.map((c) => c.id === tempId ? created : c));
      } else {
        setComments((cs) => cs.filter((c) => c.id !== tempId));
      }
    } finally { setPosting(false); }
  };

  const handleRepost = async () => {
    setPaused(true);
    try { await repostAnnouncement(cur.id); toast.success('Aviso repostado'); }
    catch (e: any) { toast.error(e?.message || 'Erro ao repostar'); }
    finally { setPaused(false); }
  };

  const handleDelete = async () => {
    if (!confirm('Apagar este aviso?')) return;
    try {
      await deleteAnnouncement(cur.id);
      toast.success('Aviso apagado');
      onClose();
    } catch (e: any) { toast.error(e?.message || 'Erro ao apagar'); }
  };

  return (
    <div className="fixed inset-0 z-[100] bg-black/95 flex flex-col">
      <div className="p-3 flex items-center gap-1">
        {announcements.map((_, i) => (
          <div key={i} className="flex-1 h-1 rounded-full bg-white/20 overflow-hidden">
            <div
              className="h-full bg-white transition-[width]"
              style={{ width: i < idx ? '100%' : i === idx ? `${progress * 100}%` : '0%' }}
            />
          </div>
        ))}
      </div>
      <div className="px-3 pb-2 flex items-center justify-between text-white">
        <div className="flex items-center gap-2 min-w-0">
          {cur.authorAvatar ? (
            <img src={cur.authorAvatar} alt="" className="w-8 h-8 rounded-full object-cover" />
          ) : (
            <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-xs font-bold">
              {(cur.authorName || '?').charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-sm font-semibold truncate">{cur.authorName}</p>
            <p className="text-[10px] text-white/60">
              {cur.repost_of && cur.originalAuthorName ? `↻ Repostado de ${cur.originalAuthorName} · ` : ''}
              expira {expiresIn}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          {canDelete && (
            <button onClick={handleDelete} className="p-2 text-white/80 hover:text-destructive" aria-label="Apagar">
              <Trash2 className="w-4 h-4" />
            </button>
          )}
          <button onClick={onClose} className="p-2 text-white/80 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>
      <div className="flex-1 relative flex items-center justify-center" onClick={() => setPaused((p) => !p)}>
        {paused && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
            <span className="bg-black/50 text-white rounded-full p-4">
              <Play className="w-8 h-8" />
            </span>
          </div>
        )}
        <button
          onClick={(e) => { e.stopPropagation(); setIdx((i) => Math.max(0, i - 1)); }}
          className="absolute left-0 top-0 bottom-0 w-1/4 z-10"
          aria-label="Anterior"
        />
        <button
          onClick={(e) => { e.stopPropagation(); idx < announcements.length - 1 ? setIdx((i) => i + 1) : onClose(); }}
          className="absolute right-0 top-0 bottom-0 w-1/4 z-10"
          aria-label="Próximo"
        />
        <div className="max-w-lg w-full px-4 text-white space-y-3">
          {firstVideo && (
            <video
              ref={videoRef}
              src={firstVideo.url}
              className="w-full max-h-[55vh] object-contain rounded-lg bg-black"
              playsInline
              autoPlay
              loop={false}
              controls={false}
              muted={false}
            />
          )}
          {firstImage && (
            <img src={firstImage.url} alt="" className="w-full max-h-[55vh] object-contain rounded-lg bg-black" />
          )}
          {cur.content && (
            <p className="text-base whitespace-pre-wrap leading-relaxed">{cur.content}</p>
          )}
          {cur.media.filter((m) => m.type === 'document').map((m, i) => (
            <a key={i} href={m.url} target="_blank" rel="noopener noreferrer"
              className="flex items-center gap-2 p-3 rounded-lg bg-white/10 hover:bg-white/20 text-white">
              <FileText className="w-5 h-5 text-primary" />
              <span className="text-sm truncate">{m.name || 'Documento'}</span>
            </a>
          ))}
        </div>
      </div>
      <div className="px-4 py-3 flex items-center justify-around text-white border-t border-white/10 bg-black/40 z-20">
        <button onClick={(e) => { e.stopPropagation(); toggleLike(cur.id); }} className="flex items-center gap-1.5">
          <Heart className={`w-5 h-5 ${cur.likedByMe ? 'fill-destructive text-destructive' : ''}`} />
          <span className="text-xs">{cur.likeCount}</span>
        </button>
        <button onClick={(e) => { e.stopPropagation(); openComments(); }} className="flex items-center gap-1.5">
          <MessageCircle className="w-5 h-5" />
          <span className="text-xs">{cur.commentCount}</span>
        </button>
        <button onClick={(e) => { e.stopPropagation(); handleRepost(); }} className="flex items-center gap-1.5">
          <Repeat2 className={`w-5 h-5 ${cur.repostedByMe ? 'text-accent' : ''}`} />
          <span className="text-xs">{cur.repostCount}</span>
        </button>
      </div>

      <Sheet open={commentsOpen} onOpenChange={(o) => { setCommentsOpen(o); if (!o) setPaused(false); }}>
        <SheetContent side="bottom" className="h-[70vh] flex flex-col z-[120]">
          <SheetHeader><SheetTitle>Comentários</SheetTitle></SheetHeader>
          <div className="flex-1 overflow-y-auto space-y-3 mt-3">
            {loadingComments ? (
              <p className="text-sm text-muted-foreground text-center py-4">Carregando...</p>
            ) : comments.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">Seja o primeiro a comentar</p>
            ) : comments.map((c) => (
              <div key={c.id} className="flex items-start gap-2">
                {c.authorAvatar ? (
                  <img src={c.authorAvatar} alt="" className="w-8 h-8 rounded-full object-cover" />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-xs font-bold text-primary-foreground">
                    {(c.authorName || '?').charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-foreground">{c.authorName}</p>
                  <p className="text-sm text-foreground whitespace-pre-wrap">{c.content}</p>
                  <p className="text-[10px] text-muted-foreground">
                    {formatDistanceToNow(new Date(c.created_at), { locale: ptBR, addSuffix: true })}
                  </p>
                </div>
                {(user?.id === c.user_id || isAdmin || isModerator) && (
                  <button onClick={async () => { await deleteComment(c.id); setComments((cs) => cs.filter((x) => x.id !== c.id)); }}
                    className="text-muted-foreground hover:text-destructive">
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
          <div className="flex items-center gap-2 pt-2 border-t border-border">
            <Input
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Escreva um comentário..."
              onKeyDown={(e) => { if (e.key === 'Enter') handlePostComment(); }}
            />
            <button onClick={handlePostComment} disabled={posting || !commentText.trim()}
              className="p-2 text-primary disabled:opacity-50">
              {posting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
            </button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
};

export default StoryViewer;
