import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePosts } from '@/contexts/PostsContext';
import PostCard from '@/components/PostCard';
import BottomNav from '@/components/BottomNav';
import { Input } from '@/components/ui/input';
import { Search as SearchIcon } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

interface UserResult {
  user_id: string;
  name: string;
  avatar: string;
  role: string;
}

const SearchPage = () => {
  const { posts } = usePosts();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [allProfiles, setAllProfiles] = useState<UserResult[]>([]);

  useEffect(() => {
    supabase
      .from('profiles')
      .select('user_id, name, avatar, role')
      .then(({ data }) => setAllProfiles((data as UserResult[]) || []));
  }, []);

  const q = query.trim().toLowerCase();

  const filteredUsers = q ? allProfiles.filter((u) => u.name.toLowerCase().includes(q)) : [];
  const filteredPosts = q
    ? posts.filter((p) => p.content.toLowerCase().includes(q) || p.authorName.toLowerCase().includes(q))
    : [];

  return (
    <div className="min-h-screen bg-background pb-20">
      <header className="sticky top-0 bg-card border-b border-border z-40 px-4 h-14 flex items-center gap-3">
        <SearchIcon className="w-5 h-5 text-muted-foreground shrink-0" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar posts, pessoas..."
          className="border-0 bg-transparent focus-visible:ring-0 px-0"
          autoFocus
        />
      </header>
      <div className="max-w-lg mx-auto p-4 space-y-4">
        {q && filteredUsers.length === 0 && filteredPosts.length === 0 && (
          <p className="text-center text-muted-foreground py-8 text-sm">Nenhum resultado para "{query}"</p>
        )}
        {!q && (
          <div className="text-center py-16 text-muted-foreground">
            <SearchIcon className="w-8 h-8 mx-auto mb-2 opacity-50" />
            <p className="text-sm">Pesquise posts e pessoas</p>
          </div>
        )}

        {filteredUsers.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Pessoas</h3>
            {filteredUsers.map((u) => (
              <button
                key={u.user_id}
                onClick={() => navigate(`/user/${u.user_id}`)}
                className="flex items-center gap-3 w-full p-3 rounded-lg bg-card border border-border hover:bg-muted transition-colors text-left"
              >
                <div className="w-10 h-10 rounded-full bg-primary flex items-center justify-center text-sm font-semibold text-primary-foreground overflow-hidden">
                  {u.avatar ? <img src={u.avatar} alt={u.name} className="w-10 h-10 rounded-full object-cover" /> : u.name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">{u.name}</p>
                  {u.role && <p className="text-xs text-muted-foreground">{u.role}</p>}
                </div>
              </button>
            ))}
          </div>
        )}

        {filteredPosts.length > 0 && (
          <div className="space-y-4">
            {filteredUsers.length > 0 && <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Posts</h3>}
            {filteredPosts.map((p) => <PostCard key={p.id} post={p} />)}
          </div>
        )}
      </div>
      <BottomNav />
    </div>
  );
};

export default SearchPage;
