import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePosts } from '@/contexts/PostsContext';
import { useAuth } from '@/contexts/AuthContext';
import PostCard from '@/components/PostCard';
import BottomNav from '@/components/BottomNav';
import AppHeader from '@/components/AppHeader';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { useFeedRanking } from '@/hooks/useFeedRanking';
import SuggestedFollows from '@/components/SuggestedFollows';
import StoryRing from '@/components/StoryRing';

const Feed = () => {
  const { posts, loading } = usePosts();
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState<'for_you' | 'following'>('for_you');

  // Force onboarding for users (e.g. Google sign-in) that didn't complete it
  useEffect(() => {
    if (profile && !profile.onboarding_completed) {
      navigate('/register', { replace: true });
    }
  }, [profile, navigate]);

  const ranking = useFeedRanking(user?.id, tab);

  const ordered = useMemo(() => {
    if (!ranking || ranking.length === 0) {
      // Fallback: chronological
      if (tab === 'following') return [];
      return posts;
    }
    const scoreMap = new Map(ranking.map((r) => [r.id, r.score]));
    return posts
      .filter((p) => scoreMap.has(p.id))
      .sort((a, b) => (scoreMap.get(b.id) ?? 0) - (scoreMap.get(a.id) ?? 0));
  }, [posts, ranking, tab]);

  // Render posts with suggestion blocks injected every 5 posts (mobile-only)
  const renderFeed = (list: typeof ordered) => {
    const out: React.ReactNode[] = [];
    list.forEach((post, idx) => {
      out.push(<PostCard key={post.id} post={post} />);
      if ((idx + 1) % 5 === 0) {
        out.push(<SuggestedFollows key={`sug-${tab}-${idx}`} variant="inline" seed={`${tab}-${idx}`} />);
      }
    });
    return out;
  };

  return (
    <div className="min-h-screen bg-background pb-20">
      <AppHeader showLogo />
      <div className="mx-auto p-4 max-w-[64rem] lg:grid lg:grid-cols-[minmax(0,42rem)_18rem] lg:gap-6 lg:items-start lg:justify-center">
        <div className="max-w-lg mx-auto w-full space-y-4 lg:mx-0 lg:max-w-none lg:w-[42rem]">
          <StoryRing />
          <Tabs value={tab} onValueChange={(v) => setTab(v as 'for_you' | 'following')}>
            <TabsList className="grid w-full grid-cols-2 bg-primary/5 border border-primary/15">
              <TabsTrigger
                value="for_you"
                className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
              >
                Para você
              </TabsTrigger>
              <TabsTrigger
                value="following"
                className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
              >
                Seguindo
              </TabsTrigger>
            </TabsList>
            <TabsContent value="for_you" className="space-y-4 mt-4">
              {renderFeed(ordered)}
              {!loading && ordered.length === 0 && (
                <div className="text-center py-16 text-muted-foreground">
                  <p>Nenhum post ainda. Seja o primeiro a compartilhar!</p>
                </div>
              )}
            </TabsContent>
            <TabsContent value="following" className="space-y-4 mt-4">
              {renderFeed(ordered)}
              {!loading && ordered.length === 0 && (
                <div className="text-center py-16 text-muted-foreground">
                  <p>Você ainda não segue ninguém.</p>
                  <p className="text-sm mt-1">Use a busca para encontrar pessoas e seguir.</p>
                </div>
              )}
            </TabsContent>
          </Tabs>
        </div>
        <aside className="hidden lg:block">
          <div className="sticky top-20 space-y-4">
            <SuggestedFollows variant="sidebar" seed={`sidebar-${tab}`} limit={5} />
          </div>
        </aside>
      </div>
      <BottomNav />
    </div>
  );
};

export default Feed;
