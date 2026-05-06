import React, { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useFollows } from '@/contexts/FollowContext';
import { useAnnouncements, Announcement } from '@/contexts/AnnouncementsContext';
import { Plus } from 'lucide-react';
import StoryViewer from './StoryViewer';
import CreateAnnouncement from './CreateAnnouncement';

/**
 * Horizontal row of avatars (stories ring) shown at the top of the feed.
 * - Shows the current user's "Seu aviso" (with + when none) first.
 * - Then shows followed users that have active announcements.
 */
const StoryRing: React.FC = () => {
  const { user, profile } = useAuth();
  const { followingIds } = useFollows();
  const { byUser } = useAnnouncements();
  const [composerOpen, setComposerOpen] = useState(false);
  const [viewerFor, setViewerFor] = useState<Announcement[] | null>(null);

  if (!user) return null;

  const myStories = byUser.get(user.id) || [];
  const followedWithStories = Array.from(byUser.entries())
    .filter(([uid]) => uid !== user.id && followingIds.has(uid));

  const Bubble: React.FC<{
    name: string; avatar?: string; hasStories: boolean; isMine?: boolean;
    onClick: () => void;
  }> = ({ name, avatar, hasStories, isMine, onClick }) => (
    <button onClick={onClick} className="flex flex-col items-center gap-1 shrink-0 w-16">
      <span
        className={`relative w-14 h-14 rounded-full flex items-center justify-center ${
          hasStories ? 'p-[2px] bg-gradient-to-tr from-primary to-accent' : 'border border-border bg-card'
        }`}
      >
        <span className="w-full h-full rounded-full bg-background flex items-center justify-center overflow-hidden">
          {avatar ? (
            <img src={avatar} alt={name} className="w-full h-full object-cover rounded-full" />
          ) : (
            <span className="text-sm font-bold text-foreground">{(name || '?').charAt(0).toUpperCase()}</span>
          )}
        </span>
        {isMine && !hasStories && (
          <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-primary text-primary-foreground border-2 border-background flex items-center justify-center">
            <Plus className="w-3 h-3" />
          </span>
        )}
      </span>
      <span className="text-[10px] text-foreground truncate w-full text-center">
        {isMine ? (hasStories ? 'Seu aviso' : 'Adicionar') : name.split(' ')[0]}
      </span>
    </button>
  );

  return (
    <>
      <div className="bg-card border border-primary/15 rounded-xl p-3 overflow-x-auto">
        <div className="flex items-center gap-3">
          {myStories.length > 0 && (
            <button
              onClick={() => setComposerOpen(true)}
              className="flex flex-col items-center gap-1 shrink-0 w-16"
              aria-label="Adicionar aviso"
            >
              <span className="w-14 h-14 rounded-full border-2 border-dashed border-primary/50 bg-card flex items-center justify-center">
                <Plus className="w-5 h-5 text-primary" />
              </span>
              <span className="text-[10px] text-foreground truncate w-full text-center">Novo</span>
            </button>
          )}
          <Bubble
            name="Você"
            avatar={profile?.avatar}
            hasStories={myStories.length > 0}
            isMine
            onClick={() => myStories.length > 0 ? setViewerFor(myStories) : setComposerOpen(true)}
          />
          {followedWithStories.map(([uid, list]) => (
            <Bubble
              key={uid}
              name={list[0].authorName || 'Usuário'}
              avatar={list[0].authorAvatar}
              hasStories
              onClick={() => setViewerFor(list)}
            />
          ))}
          {followedWithStories.length === 0 && myStories.length === 0 && (
            <span className="text-xs text-muted-foreground px-2">
              Nenhum aviso no momento. Toque em "Adicionar" para publicar um.
            </span>
          )}
        </div>
      </div>
      <CreateAnnouncement open={composerOpen} onClose={() => setComposerOpen(false)} />
      <StoryViewer
        open={!!viewerFor}
        announcements={viewerFor || []}
        onClose={() => setViewerFor(null)}
      />
    </>
  );
};

export default StoryRing;