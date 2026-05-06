import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import BottomNav from '@/components/BottomNav';
import { useFollows } from '@/contexts/FollowContext';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';

interface Profile {
  user_id: string;
  name: string;
  avatar: string;
  role: string;
}

const Avatar = ({ name, avatar }: { name: string; avatar?: string }) => {
  if (avatar) return <img src={avatar} alt={name} className="w-10 h-10 rounded-full object-cover" />;
  return (
    <div className="w-10 h-10 rounded-full bg-primary flex items-center justify-center font-semibold text-primary-foreground text-sm">
      {(name || '?').charAt(0).toUpperCase()}
    </div>
  );
};

const FollowList = () => {
  const { userId } = useParams<{ userId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const tab = (searchParams.get('tab') || 'followers') as 'followers' | 'following';
  const { getFollowers, getFollowing, isFollowing, toggleFollow } = useFollows();
  const { user: currentUser } = useAuth();
  const [items, setItems] = useState<Profile[]>([]);
  const [ownerName, setOwnerName] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userId) return;
    setLoading(true);
    const loader = tab === 'followers' ? getFollowers : getFollowing;
    Promise.all([
      loader(userId),
      supabase.from('profiles').select('name').eq('user_id', userId).maybeSingle(),
    ]).then(([list, ownerRes]) => {
      setItems(list);
      setOwnerName(ownerRes.data?.name || '');
      setLoading(false);
    });
  }, [userId, tab, getFollowers, getFollowing]);

  return (
    <div className="min-h-screen bg-background pb-20">
      <header className="sticky top-0 bg-card border-b border-border z-40 px-4 h-14 flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex flex-col">
          <h1 className="font-display font-semibold text-foreground text-sm leading-tight">{ownerName}</h1>
          <span className="text-xs text-muted-foreground">{tab === 'followers' ? 'Seguidores' : 'Seguindo'}</span>
        </div>
      </header>

      <div className="flex border-b border-border max-w-lg mx-auto">
        <button
          onClick={() => navigate(`/follows/${userId}?tab=followers`, { replace: true })}
          className={`flex-1 py-3 text-sm font-medium ${tab === 'followers' ? 'text-primary border-b-2 border-primary' : 'text-muted-foreground'}`}
        >
          Seguidores
        </button>
        <button
          onClick={() => navigate(`/follows/${userId}?tab=following`, { replace: true })}
          className={`flex-1 py-3 text-sm font-medium ${tab === 'following' ? 'text-primary border-b-2 border-primary' : 'text-muted-foreground'}`}
        >
          Seguindo
        </button>
      </div>

      <div className="max-w-lg mx-auto">
        {loading ? (
          <p className="text-center py-12 text-muted-foreground text-sm">Carregando...</p>
        ) : items.length === 0 ? (
          <p className="text-center py-12 text-muted-foreground text-sm">
            {tab === 'followers' ? 'Nenhum seguidor ainda' : 'Não está seguindo ninguém'}
          </p>
        ) : (
          items.map((p) => (
            <div key={p.user_id} className="flex items-center gap-3 px-4 py-3 border-b border-border">
              <button onClick={() => navigate(`/user/${p.user_id}`)}>
                <Avatar name={p.name} avatar={p.avatar} />
              </button>
              <button onClick={() => navigate(`/user/${p.user_id}`)} className="flex-1 min-w-0 text-left">
                <p className="text-sm font-medium text-foreground truncate">{p.name}</p>
                <p className="text-xs text-muted-foreground truncate">{p.role}</p>
              </button>
              {currentUser && currentUser.id !== p.user_id && (
                <Button
                  size="sm"
                  variant={isFollowing(p.user_id) ? 'outline' : 'default'}
                  onClick={() => toggleFollow(p.user_id)}
                >
                  {isFollowing(p.user_id) ? 'Seguindo' : 'Seguir'}
                </Button>
              )}
            </div>
          ))
        )}
      </div>
      <BottomNav />
    </div>
  );
};

export default FollowList;
