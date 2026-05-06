import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useNotifications } from '@/contexts/NotificationContext';
import BottomNav from '@/components/BottomNav';
import { Bell, Heart, MessageCircle, Repeat2, UserPlus, X, Megaphone, FilePlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { toast } from 'sonner';

const iconMap: Record<string, any> = {
  like: Heart,
  comment: MessageCircle,
  repost: Repeat2,
  follow: UserPlus,
  announcement_like: Heart,
  announcement_comment: MessageCircle,
  announcement_repost: Megaphone,
  post_from_following: FilePlus,
};

const colorMap: Record<string, string> = {
  like: 'text-destructive bg-destructive/10',
  comment: 'text-primary bg-primary/10',
  repost: 'text-accent bg-accent/10',
  follow: 'text-primary bg-primary/10',
  announcement_like: 'text-destructive bg-destructive/10',
  announcement_comment: 'text-primary bg-primary/10',
  announcement_repost: 'text-accent bg-accent/10',
  post_from_following: 'text-primary bg-primary/10',
};

const Avatar = ({ name, avatar }: { name: string; avatar?: string }) => {
  if (avatar) return <img src={avatar} alt={name} className="w-9 h-9 rounded-full object-cover" />;
  return (
    <div className="w-9 h-9 rounded-full bg-primary flex items-center justify-center font-semibold text-primary-foreground text-xs">
      {(name || '?').charAt(0).toUpperCase()}
    </div>
  );
};

const Notifications = () => {
  const navigate = useNavigate();
  const { notifications, markAsRead, markAllRead, removeNotification, loading } = useNotifications();

  const handleClick = (n: typeof notifications[number]) => {
    markAsRead(n.id);
    if (n.type === 'follow') {
      navigate(`/user/${n.actor_id}`);
    } else if (n.type === 'post_from_following' && n.post_id) {
      navigate(`/post/${n.post_id}`);
    } else if (n.post_id && (n.type === 'like' || n.type === 'comment' || n.type === 'repost')) {
      navigate(`/post/${n.post_id}`);
    }
  };

  return (
    <div className="min-h-screen bg-background pb-20">
      <header className="sticky top-0 bg-card border-b border-border z-40 px-4 h-14 flex items-center justify-between">
        <h1 className="font-display font-semibold text-foreground">Notificações</h1>
        <Button variant="ghost" size="sm" onClick={markAllRead} className="text-xs">
          Marcar todas como lidas
        </Button>
      </header>
      <div className="max-w-lg mx-auto">
        {loading ? (
          <p className="text-center py-12 text-sm text-muted-foreground">Carregando...</p>
        ) : (
          notifications.map(n => {
            const Icon = iconMap[n.type];
            return (
              <div
                key={n.id}
                className={`w-full flex items-center gap-3 px-4 py-3 border-b border-border text-left transition-colors ${
                  n.read ? 'bg-card' : 'bg-primary/5'
                } hover:bg-muted`}
              >
                <button onClick={() => handleClick(n)} className="flex-1 min-w-0 flex items-center gap-3 text-left">
                  <div className="relative shrink-0">
                    <Avatar name={n.actorName} avatar={n.actorAvatar} />
                    <div className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full flex items-center justify-center ${colorMap[n.type]} border-2 border-card`}>
                      <Icon className="w-3 h-3" />
                    </div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-foreground">
                      <span className="font-medium">{n.actorName}</span>{' '}
                      <span className="text-muted-foreground">{n.message}</span>
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {formatDistanceToNow(new Date(n.created_at), { locale: ptBR, addSuffix: true })}
                    </p>
                  </div>
                </button>
                {!n.read && <div className="w-2 h-2 rounded-full bg-primary shrink-0" />}
                <button
                  onClick={async (e) => {
                    e.stopPropagation();
                    try {
                      await removeNotification(n.id);
                      toast.success('Notificação removida');
                    } catch {
                      toast.error('Falha ao remover');
                    }
                  }}
                  className="shrink-0 p-1.5 text-muted-foreground hover:text-destructive rounded-full hover:bg-destructive/10"
                  aria-label="Remover notificação"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            );
          })
        )}
        {!loading && notifications.length === 0 && (
          <div className="text-center py-16 text-muted-foreground">
            <Bell className="w-8 h-8 mx-auto mb-2 opacity-50" />
            <p className="text-sm">Nenhuma notificação</p>
          </div>
        )}
      </div>
      <BottomNav />
    </div>
  );
};

export default Notifications;
