import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Heart, MessageCircle, Repeat2, ChevronDown, ChevronUp, Send, Sparkles, Share2, Trash2 } from 'lucide-react';
import EntityMenu from '@/components/EntityMenu';
import { Post, Comment, usePosts } from '@/contexts/PostsContext';
import { useAuth } from '@/contexts/AuthContext';
import { useUserRoles } from '@/hooks/useUserRole';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import GifPicker from '@/components/GifPicker';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { motion, AnimatePresence } from 'framer-motion';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import RoleBadge from '@/components/RoleBadge';
import PostMediaCarousel from '@/components/PostMediaCarousel';
import PollViewer from '@/components/PollViewer';

const COMMENT_MAX_CHARS = 500;

const Avatar = ({ name, avatar, size = 'md', onClick }: { name: string; avatar?: string; size?: 'sm' | 'md'; onClick?: () => void }) => {
  const sizeClass = size === 'sm' ? 'w-7 h-7 text-xs' : 'w-10 h-10 text-sm';
  const clickClass = onClick ? 'cursor-pointer' : '';
  if (avatar) return <img src={avatar} alt={name} className={`${sizeClass} rounded-full object-cover ${clickClass}`} onClick={onClick} />;
  const initial = (name || '?').charAt(0).toUpperCase();
  const colors = ['bg-primary', 'bg-accent', 'bg-destructive'];
  const colorIdx = (name || '?').charCodeAt(0) % colors.length;
  return (
    <div className={`${sizeClass} rounded-full ${colors[colorIdx]} flex items-center justify-center font-semibold text-primary-foreground ${clickClass}`} onClick={onClick}>
      {initial}
    </div>
  );
};


const isGifContent = (content: string) => {
  const trimmed = content.trim();
  if (/^data:image\/gif;base64,/i.test(trimmed)) return true;
  try {
    const url = new URL(trimmed);
    return (
      /\.gif($|\?)/i.test(url.pathname + url.search) ||
      /(^|\.)giphy\.com$/i.test(url.hostname) ||
      /(^|\.)media\.giphy\.com$/i.test(url.hostname)
    );
  } catch {
    return false;
  }
};

const CommentContent = ({ content }: { content: string }) => {
  const trimmed = content.trim();
  if (isGifContent(trimmed)) {
    return (
      <a href={trimmed} target="_blank" rel="noopener noreferrer" className="block mt-2 w-fit max-w-full">
        <img
          src={trimmed}
          alt="GIF do comentário"
          loading="lazy"
          className="max-h-64 max-w-full rounded-lg border border-primary/20 bg-muted object-contain"
        />
      </a>
    );
  }

  return <p className="text-sm text-foreground mt-0.5 whitespace-pre-wrap break-words">{content}</p>;
};

const CommentItem = ({ comment, postId, depth = 0 }: { comment: Comment; postId: string; depth?: number }) => {
  const { user } = useAuth();
  const { addReply, toggleCommentLike } = usePosts();
  const navigate = useNavigate();
  const [showReply, setShowReply] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [showReplies, setShowReplies] = useState(depth < 1);
  const [gifOpen, setGifOpen] = useState(false);

  const handleReply = async (overrideContent?: string) => {
    const text = (overrideContent ?? replyText).trim();
    if (!text || !user) return;
    await addReply(postId, comment.id, text);
    setReplyText('');
    setShowReply(false);
    setShowReplies(true);
  };

  const liked = user ? comment.likedBy.includes(user.id) : false;

  return (
    <div className={`${depth > 0 ? 'ml-6 border-l-2 border-border pl-3' : ''}`}>
      <div className="flex gap-2 py-2">
        <Avatar name={comment.authorName} avatar={comment.authorAvatar} size="sm" onClick={() => navigate(`/user/${comment.user_id}`)} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className="text-sm font-medium text-foreground cursor-pointer hover:underline"
              onClick={() => navigate(`/user/${comment.user_id}`)}
            >
              {comment.authorName}
            </span>
            <RoleBadge userId={comment.user_id} />
            <span className="text-xs text-muted-foreground">
              {formatDistanceToNow(new Date(comment.created_at), { locale: ptBR, addSuffix: true })}
            </span>
          </div>
          <CommentContent content={comment.content} />
          <div className="flex items-center gap-4 mt-1">
            <button
              onClick={() => user && toggleCommentLike(postId, comment.id)}
              className={`flex items-center gap-1 text-xs transition-colors ${liked ? 'text-destructive' : 'text-muted-foreground hover:text-foreground'}`}
            >
              <Heart className={`w-3 h-3 ${liked ? 'fill-current' : ''}`} />
              {comment.likes > 0 && comment.likes}
            </button>
            <button onClick={() => setShowReply(!showReply)} className="text-xs text-muted-foreground hover:text-foreground">
              Responder
            </button>
            <div className="ml-auto">
              <EntityMenu targetType="comment" targetId={comment.id} ownerId={comment.user_id} targetLabel={comment.content.slice(0, 40)} />
            </div>
          </div>
          {showReply && (
            <div className="flex gap-2 mt-2">
              <Input
                value={replyText}
                onChange={(e) => setReplyText(e.target.value.slice(0, COMMENT_MAX_CHARS))}
                placeholder="Sua resposta..."
                className="text-sm h-8"
                maxLength={COMMENT_MAX_CHARS}
                onKeyDown={(e) => e.key === 'Enter' && handleReply()}
              />
              <Button size="sm" variant="outline" onClick={() => setGifOpen(true)} className="h-8 w-8 p-0" title="GIF">
                <Sparkles className="w-3 h-3" />
              </Button>
              <Button size="sm" onClick={() => handleReply()} className="h-8 w-8 p-0">
                <Send className="w-3 h-3" />
              </Button>
            </div>
          )}
          <GifPicker
            open={gifOpen}
            onClose={() => setGifOpen(false)}
            onPick={(url) => handleReply(url)}
          />
        </div>
      </div>
      {comment.replies.length > 0 && (
        <>
          {!showReplies ? (
            <button onClick={() => setShowReplies(true)} className="flex items-center gap-1 text-xs text-primary ml-9 mb-1 hover:underline">
              <ChevronDown className="w-3 h-3" />
              Ver {comment.replies.length} resposta{comment.replies.length > 1 ? 's' : ''}
            </button>
          ) : (
            <>
              <button onClick={() => setShowReplies(false)} className="flex items-center gap-1 text-xs text-muted-foreground ml-9 mb-1 hover:underline">
                <ChevronUp className="w-3 h-3" />
                Ocultar respostas
              </button>
              <AnimatePresence>
                {comment.replies.map((reply) => (
                  <motion.div key={reply.id} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                    <CommentItem comment={reply} postId={postId} depth={depth + 1} />
                  </motion.div>
                ))}
              </AnimatePresence>
            </>
          )}
        </>
      )}
    </div>
  );
};

const PostCard = ({ post }: { post: Post }) => {
  const { user } = useAuth();
  const { toggleLike, addComment, repost, refresh } = usePosts();
  const { isAdmin, isModerator } = useUserRoles(user?.id);
  const navigate = useNavigate();
  const [showComments, setShowComments] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [showRepostConfirm, setShowRepostConfirm] = useState(false);
  const [commentGifOpen, setCommentGifOpen] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const liked = user ? post.likedBy.includes(user.id) : false;
  const reposted = user ? post.repostedBy.includes(user.id) : false;
  const isOwner = user?.id === post.user_id;

  const handleComment = async (overrideContent?: string) => {
    const text = (overrideContent ?? commentText).trim();
    if (!text || !user) return;
    await addComment(post.id, text);
    setCommentText('');
  };

  const handleRepost = () => {
    if (!user || reposted) return;
    setShowRepostConfirm(true);
  };

  const confirmRepost = async () => {
    if (!user) return;
    await repost(post.id);
    setShowRepostConfirm(false);
  };

  const handleShare = async () => {
    const url = `${window.location.origin}/post/${post.id}`;
    const shareData = {
      title: `${post.authorName} no SafeWork`,
      text: post.content?.slice(0, 140) || 'Confira este post no SafeWork',
      url,
    };
    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(url);
        toast.success('Link copiado para a área de transferência');
      }
    } catch (e: any) {
      if (e?.name !== 'AbortError') {
        try {
          await navigator.clipboard.writeText(url);
          toast.success('Link copiado');
        } catch {
          toast.error('Não foi possível compartilhar');
        }
      }
    }
  };

  const handleAdminDelete = async () => {
    const { error } = await supabase.from('posts').delete().eq('id', post.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    await supabase.rpc('log_admin_action', {
      _action: 'post_deleted_admin',
      _target_type: 'post',
      _target_id: post.id,
    });
    toast.success('Post removido');
    setShowDeleteConfirm(false);
    refresh();
  };

  const canAdminDelete = (isAdmin || isModerator) && !isOwner;

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="bg-card border border-primary/15 hover:border-primary/30 transition-colors rounded-xl p-4 space-y-3 shadow-[0_1px_0_0_hsl(var(--primary)/0.04)]">
      {post.repost_of && (
        <div className="flex items-center gap-1 text-xs text-muted-foreground -mt-1 mb-1">
          <Repeat2 className="w-3 h-3" />
          <span>{post.authorName} repostou de {post.repostAuthorName || 'usuário'}</span>
        </div>
      )}

      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <Avatar name={post.authorName} avatar={post.authorAvatar} onClick={() => navigate(`/user/${post.user_id}`)} />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-sm font-semibold text-foreground cursor-pointer hover:underline" onClick={() => navigate(`/user/${post.user_id}`)}>
                {post.authorName}
              </p>
              <RoleBadge userId={post.user_id} />
            </div>
            <p className="text-xs text-muted-foreground">
              {post.authorRole}
              {post.authorRole && ' · '}
              {post.status === 'pending' ? (
                <span className="inline-flex items-center gap-1 text-primary">
                  <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                  Publicando…
                </span>
              ) : (
                formatDistanceToNow(new Date(post.created_at), { locale: ptBR, addSuffix: true })
              )}
            </p>
          </div>
        </div>
        <EntityMenu targetType="post" targetId={post.id} ownerId={post.user_id} targetLabel={post.content.slice(0, 40)} />
      </div>

      <p className="text-sm text-foreground whitespace-pre-wrap leading-relaxed">{post.content}</p>

      {post.media && post.media.length > 0 && <PostMediaCarousel media={post.media} />}
      {!post.id.startsWith('tmp-') && <PollViewer postId={post.id} />}

      <div className="flex items-center gap-1 pt-1 border-t border-border">
        <button
          onClick={() => user && toggleLike(post.id)}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm transition-all ${liked ? 'text-destructive' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}
        >
          <Heart className={`w-4 h-4 ${liked ? 'fill-current' : ''}`} />
          <span>{post.likes}</span>
        </button>
        <button onClick={() => setShowComments(!showComments)} className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm text-muted-foreground hover:bg-muted hover:text-foreground transition-all">
          <MessageCircle className="w-4 h-4" />
          <span>{post.comments.length}</span>
        </button>
        <button
          onClick={handleRepost}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm transition-all ${reposted ? 'text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}
        >
          <Repeat2 className="w-4 h-4" />
          <span>{post.reposts}</span>
        </button>
        <button
          onClick={handleShare}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm text-muted-foreground hover:bg-muted hover:text-foreground transition-all ml-auto"
          aria-label="Compartilhar"
        >
          <Share2 className="w-4 h-4" />
        </button>
        {canAdminDelete && (
          <button
            onClick={() => setShowDeleteConfirm(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm text-destructive hover:bg-destructive/10 transition-all"
            title="Apagar post (moderação)"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>

      <AlertDialog open={showRepostConfirm} onOpenChange={setShowRepostConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar repost</AlertDialogTitle>
            <AlertDialogDescription>
              Deseja repostar este conteúdo de {post.authorName} no seu perfil?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmRepost}>Repostar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Apagar post (moderação)</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação é definitiva e ficará registrada no log de auditoria. Confirma?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleAdminDelete}>Apagar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AnimatePresence>
        {showComments && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="space-y-1 overflow-hidden">
            <div className="flex gap-2 mb-2">
              <Input
                value={commentText}
                onChange={(e) => setCommentText(e.target.value.slice(0, COMMENT_MAX_CHARS))}
                placeholder={`Escreva um comentário... (máx ${COMMENT_MAX_CHARS})`}
                className="text-sm"
                maxLength={COMMENT_MAX_CHARS}
                onKeyDown={(e) => e.key === 'Enter' && handleComment()}
              />
              <Button size="sm" variant="outline" onClick={() => setCommentGifOpen(true)} className="shrink-0" title="GIF">
                <Sparkles className="w-4 h-4" />
              </Button>
              <Button size="sm" onClick={() => handleComment()} className="shrink-0">
                <Send className="w-4 h-4" />
              </Button>
            </div>
            {post.comments.length > 0 ? (
              post.comments.map((c) => <CommentItem key={c.id} comment={c} postId={post.id} />)
            ) : (
              <p className="text-xs text-muted-foreground text-center py-3">Nenhum comentário ainda. Seja o primeiro!</p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      <GifPicker
        open={commentGifOpen}
        onClose={() => setCommentGifOpen(false)}
        onPick={(url) => handleComment(url)}
      />
    </motion.div>
  );
};

export default PostCard;
