import React, { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { usePosts } from '@/contexts/PostsContext';
import { useNavigate } from 'react-router-dom';
import PostCard from '@/components/PostCard';
import BottomNav from '@/components/BottomNav';
import AppHeader from '@/components/AppHeader';
import RoleBadge from '@/components/RoleBadge';
import ProfileLinksDisplay from '@/components/ProfileLinksDisplay';
import { Button } from '@/components/ui/button';
import { Settings, Edit3, MapPin, Building2, Calendar, FileText } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';

const Profile = () => {
  const { user, profile, logout } = useAuth();
  const { posts } = usePosts();
  const navigate = useNavigate();
  const [tab, setTab] = useState<'posts' | 'documents' | 'reposts'>('posts');

  if (!user || !profile) return null;

  const hasDoc = (p: any) => Array.isArray(p?.media) && p.media.some((m: any) => m?.type === 'document');
  const ownPosts = posts.filter((p) => p.user_id === user.id && !p.repost_of);
  const userPosts = ownPosts.filter((p) => !hasDoc(p));
  const userDocuments = ownPosts.filter((p) => hasDoc(p));
  const userReposts = posts.filter((p) => p.user_id === user.id && p.repost_of);
  const displayPosts =
    tab === 'posts' ? userPosts :
    tab === 'documents' ? userDocuments :
    userReposts;

  return (
    <div className="min-h-screen bg-background pb-20">
      <AppHeader
        title="Perfil"
        rightSlot={
          <>
            <button onClick={() => navigate('/plans')} className="text-muted-foreground hover:text-foreground p-1.5" title="Meus Planos">
              <FileText className="w-5 h-5" />
            </button>
            <button onClick={() => navigate('/edit-profile')} className="text-muted-foreground hover:text-foreground p-1.5">
              <Edit3 className="w-5 h-5" />
            </button>
            <button onClick={() => navigate('/settings')} className="text-muted-foreground hover:text-foreground p-1.5">
              <Settings className="w-5 h-5" />
            </button>
          </>
        }
      />

      <div className="max-w-lg mx-auto">
        <div className="bg-card border-b border-border p-6 text-center">
          <div className="w-20 h-20 rounded-full bg-primary flex items-center justify-center text-2xl font-bold text-primary-foreground mx-auto mb-3 overflow-hidden">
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
          </div>
          <div className="flex items-center justify-center gap-2 flex-wrap">
            <h2 className="text-lg font-display font-bold text-foreground">{profile.name}</h2>
            <RoleBadge userId={user.id} size="md" />
          </div>
          <p className="text-sm text-muted-foreground">{profile.role}</p>
          {profile.bio && <p className="text-sm text-foreground mt-2">{profile.bio}</p>}
          <ProfileLinksDisplay userId={user.id} />

          <div className="flex items-center justify-center gap-6 mt-4 text-sm">
            <div>
              <span className="font-bold text-foreground">{ownPosts.length}</span>
              <span className="text-muted-foreground ml-1">posts</span>
            </div>
            <button onClick={() => navigate(`/follows/${user.id}?tab=followers`)} className="hover:underline">
              <span className="font-bold text-foreground">{profile.followers}</span>
              <span className="text-muted-foreground ml-1">seguidores</span>
            </button>
            <button onClick={() => navigate(`/follows/${user.id}?tab=following`)} className="hover:underline">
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
            <div className="flex items-center gap-1">
              <Calendar className="w-3 h-3" /> Entrou {formatDistanceToNow(new Date(profile.created_at), { locale: ptBR, addSuffix: true })}
            </div>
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

        <div className="px-4 pb-4">
          <Button variant="outline" onClick={async () => { await logout(); navigate('/login'); }} className="w-full text-destructive">
            Sair da conta
          </Button>
        </div>
      </div>
      <BottomNav />
    </div>
  );
};

export default Profile;
