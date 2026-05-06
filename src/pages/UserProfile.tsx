import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { usePosts } from '@/contexts/PostsContext';
import { useFollows } from '@/contexts/FollowContext';
import PostCard from '@/components/PostCard';
import BottomNav from '@/components/BottomNav';
import AppHeader from '@/components/AppHeader';
import RoleBadge from '@/components/RoleBadge';
import EntityMenu from '@/components/EntityMenu';
import ProfileLinksDisplay from '@/components/ProfileLinksDisplay';
import { Button } from '@/components/ui/button';
import { Building2, MapPin, Calendar } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { supabase } from '@/integrations/supabase/client';
import { useAnnouncements } from '@/contexts/AnnouncementsContext';
import StoryViewer from '@/components/StoryViewer';

interface PublicProfile {
  user_id: string;
  name: string;
  avatar: string;
  role: string;
  bio: string;
  company: string;
  company_address: string;
  created_at: string;
  followers: number;
  following: number;
}

const UserProfile = () => {
  const { userId } = useParams<{ userId: string }>();
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();
  const { posts } = usePosts();
  const { isFollowing, toggleFollow } = useFollows();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'posts' | 'documents' | 'reposts'>('posts');
  const { byUser } = useAnnouncements();
  const [storyOpen, setStoryOpen] = useState(false);
  const userStories = userId ? (byUser.get(userId) || []) : [];

  useEffect(() => {
    if (!userId) return;
    if (userId === currentUser?.id) {
      navigate('/profile', { replace: true });
      return;
    }
    setLoading(true);
    supabase
      .from('profiles')
      .select('user_id, name, avatar, avatar_crop, role, bio, company, company_address, created_at, followers, following')
      .eq('user_id', userId)
      .maybeSingle()
      .then(({ data }) => {
        setProfile(data as PublicProfile | null);
        setLoading(false);
      });
  }, [userId, currentUser, navigate]);

  // Re-read profile counts when follow state changes
  const following = userId ? isFollowing(userId) : false;
  useEffect(() => {
    if (!userId || !profile) return;
    supabase
      .from('profiles')
      .select('followers, following')
      .eq('user_id', userId)
      .maybeSingle()
      .then(({ data }) => {
        if (data) setProfile((p) => p ? { ...p, followers: data.followers, following: data.following } : p);
      });
  }, [following, userId]);

  const hasDoc = (p: any) => Array.isArray(p?.media) && p.media.some((m: any) => m?.type === 'document');
  const userPosts = posts.filter((p) => p.user_id === userId);
  const ownPosts = userPosts.filter((p) => !p.repost_of);
  const regularPosts = ownPosts.filter((p) => !hasDoc(p));
  const userDocuments = ownPosts.filter((p) => hasDoc(p));
  const userReposts = userPosts.filter((p) => p.repost_of);
  const displayPosts =
    tab === 'posts' ? regularPosts :
    tab === 'documents' ? userDocuments :
    userReposts;

  if (loading) {
    return (
      <div className="min-h-screen bg-background pb-20 flex items-center justify-center">
        <p className="text-sm text-muted-foreground">Carregando perfil...</p>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-background pb-20">
        <AppHeader title="Perfil" showBack />
        <div className="text-center py-16 text-muted-foreground">
          <p>Usuário não encontrado.</p>
        </div>
        <BottomNav />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-20">
      <AppHeader
        title={profile.name}
        showBack
        rightSlot={userId ? <EntityMenu targetType="profile" targetId={userId} ownerId={userId} targetLabel={profile.name} /> : undefined}
      />

      <div className="max-w-lg mx-auto">
        <div className="bg-card border-b border-border p-6 text-center">
          <button
            onClick={() => userStories.length > 0 && setStoryOpen(true)}
            disabled={userStories.length === 0}
            className={`w-20 h-20 rounded-full bg-primary flex items-center justify-center text-2xl font-bold text-primary-foreground mx-auto mb-3 overflow-hidden ${userStories.length > 0 ? 'ring-2 ring-offset-2 ring-offset-card ring-primary cursor-pointer' : ''}`}
          >
            {profile.avatar ? (
              <img
                src={profile.avatar}
                alt={profile.name}
                className="w-20 h-20 rounded-full overflow-hidden"
                style={(profile as any).avatar_crop ? {
                  objectFit: 'cover',
                  objectPosition: `${50 + (profile as any).avatar_crop.offsetX}% ${50 + (profile as any).avatar_crop.offsetY}%`,
                  transform: `scale(${(profile as any).avatar_crop.zoom})`,
                  transformOrigin: 'center',
                } : { objectFit: 'cover' }}
              />
            ) : (
              profile.name.charAt(0).toUpperCase()
            )}
          </button>
          <div className="flex items-center justify-center gap-2 flex-wrap">
            <h2 className="text-lg font-display font-bold text-foreground">{profile.name}</h2>
            {userId && <RoleBadge userId={userId} size="md" />}
          </div>
          <p className="text-sm text-muted-foreground">{profile.role}</p>
          {profile.bio && <p className="text-sm text-foreground mt-2">{profile.bio}</p>}
          {userId && <ProfileLinksDisplay userId={userId} />}

          {currentUser && userId && (
            <Button
              size="sm"
              variant={following ? 'outline' : 'default'}
              onClick={() => toggleFollow(userId)}
              className="mt-3"
            >
              {following ? 'Seguindo' : 'Seguir'}
            </Button>
          )}

          <div className="flex items-center justify-center gap-6 mt-4 text-sm">
            <div>
              <span className="font-bold text-foreground">{ownPosts.length}</span>
              <span className="text-muted-foreground ml-1">posts</span>
            </div>
            <button onClick={() => navigate(`/follows/${userId}?tab=followers`)} className="hover:underline">
              <span className="font-bold text-foreground">{profile.followers}</span>
              <span className="text-muted-foreground ml-1">seguidores</span>
            </button>
            <button onClick={() => navigate(`/follows/${userId}?tab=following`)} className="hover:underline">
              <span className="font-bold text-foreground">{profile.following}</span>
              <span className="text-muted-foreground ml-1">seguindo</span>
            </button>
          </div>

          <div className="flex flex-col items-center gap-1 mt-4 text-xs text-muted-foreground">
            {profile.company && (
              <div className="flex items-center gap-1">
                <Building2 className="w-3 h-3" /> {profile.company}
              </div>
            )}
            {profile.company_address && (
              <div className="flex items-center gap-1">
                <MapPin className="w-3 h-3" /> {profile.company_address}
              </div>
            )}
            {profile.created_at && (
              <div className="flex items-center gap-1">
                <Calendar className="w-3 h-3" /> Entrou {formatDistanceToNow(new Date(profile.created_at), { locale: ptBR, addSuffix: true })}
              </div>
            )}
          </div>
        </div>

        <div className="flex border-b border-border">
          <button
            onClick={() => setTab('posts')}
            className={`flex-1 py-3 text-sm font-medium text-center transition-colors ${tab === 'posts' ? 'text-primary border-b-2 border-primary' : 'text-muted-foreground'}`}
          >
            Posts
          </button>
          <button
            onClick={() => setTab('documents')}
            className={`flex-1 py-3 text-sm font-medium text-center transition-colors ${tab === 'documents' ? 'text-primary border-b-2 border-primary' : 'text-muted-foreground'}`}
          >
            Documentos
          </button>
          <button
            onClick={() => setTab('reposts')}
            className={`flex-1 py-3 text-sm font-medium text-center transition-colors ${tab === 'reposts' ? 'text-primary border-b-2 border-primary' : 'text-muted-foreground'}`}
          >
            Reposts
          </button>
        </div>

        <div className="p-4 space-y-4">
          {displayPosts.length > 0 ? (
            displayPosts.map((p) => <PostCard key={p.id} post={p} />)
          ) : (
            <p className="text-center text-muted-foreground text-sm py-8">
              Nenhum {tab === 'posts' ? 'post' : tab === 'documents' ? 'documento' : 'repost'} ainda
            </p>
          )}
        </div>
      </div>
      <BottomNav />
      <StoryViewer open={storyOpen} announcements={userStories} onClose={() => setStoryOpen(false)} />
    </div>
  );
};

export default UserProfile;
