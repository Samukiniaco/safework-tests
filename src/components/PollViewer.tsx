import React, { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { BarChart3, CheckCircle2, Clock } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { toast } from '@/hooks/use-toast';

interface PollRow {
  id: string;
  post_id: string;
  question: string;
  options: { id: string; text: string }[];
  closes_at: string;
  show_results: boolean;
}

interface PollViewerProps {
  postId: string;
}

const PollViewer: React.FC<PollViewerProps> = ({ postId }) => {
  const { user } = useAuth();
  const [poll, setPoll] = useState<PollRow | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [myVote, setMyVote] = useState<string | null>(null);
  const [voting, setVoting] = useState(false);

  const load = useCallback(async () => {
    const { data: p } = await supabase
      .from('polls' as any)
      .select('*')
      .eq('post_id', postId)
      .maybeSingle();
    if (!p) return;
    setPoll(p as any);
    const { data: votes } = await supabase
      .from('poll_votes' as any)
      .select('option_id, user_id')
      .eq('poll_id', (p as any).id);
    const next: Record<string, number> = {};
    let mine: string | null = null;
    (votes || []).forEach((v: any) => {
      next[v.option_id] = (next[v.option_id] || 0) + 1;
      if (user && v.user_id === user.id) mine = v.option_id;
    });
    setCounts(next);
    setMyVote(mine);
  }, [postId, user]);

  useEffect(() => { load(); }, [load]);

  if (!poll) return null;

  const closed = new Date(poll.closes_at).getTime() < Date.now();
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  // Voting is allowed whenever the poll is open and the user hasn't voted yet,
  // regardless of whether results are visible. `show_results` only controls
  // whether the live percentages are revealed before the poll closes.
  const hasVoted = !!myVote;
  const canVote = !!user && !hasVoted && !closed;
  const showResults = hasVoted || closed || poll.show_results;

  const vote = async (optionId: string) => {
    if (!user || myVote || closed) return;
    setVoting(true);
    setMyVote(optionId);
    setCounts((prev) => ({ ...prev, [optionId]: (prev[optionId] || 0) + 1 }));
    const { error } = await supabase.from('poll_votes' as any).insert({
      poll_id: poll.id, user_id: user.id, option_id: optionId,
    });
    if (error) {
      setMyVote(null);
      setCounts((prev) => ({ ...prev, [optionId]: Math.max((prev[optionId] || 1) - 1, 0) }));
      console.error('[poll vote error]', error);
      toast({
        title: 'Não foi possível votar',
        description: error.message || 'Tente novamente.',
        variant: 'destructive',
      });
    }
    setVoting(false);
  };

  return (
    <div className="border border-primary/25 rounded-lg p-3 space-y-2 bg-primary/5">
      <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <BarChart3 className="w-4 h-4 text-primary" />
        {poll.question}
      </div>
      <div className="space-y-1.5">
        {poll.options.map((opt) => {
          const count = counts[opt.id] || 0;
          const pct = total > 0 ? Math.round((count / total) * 100) : 0;
          const isMine = myVote === opt.id;
          // If the user can still vote, render a clickable button — even when
          // results are visible, overlay the percentage bar inside the button.
          if (canVote) {
            return (
              <button
                key={opt.id}
                onClick={() => vote(opt.id)}
                disabled={voting}
                className="relative w-full text-left rounded-md border border-primary/40 bg-card hover:bg-primary/10 transition-colors disabled:opacity-60 overflow-hidden"
              >
                {showResults && (
                  <div
                    className="absolute inset-y-0 left-0 bg-primary/15 pointer-events-none"
                    style={{ width: `${pct}%` }}
                  />
                )}
                <div className="relative flex items-center justify-between px-3 py-1.5 text-sm">
                  <span className="text-foreground">{opt.text}</span>
                  {showResults && (
                    <span className="text-xs font-medium text-muted-foreground">{pct}% · {count}</span>
                  )}
                </div>
              </button>
            );
          }
          if (showResults) {
            return (
              <div key={opt.id} className="relative">
                <div className="relative w-full rounded-md border border-border overflow-hidden">
                  <div
                    className={`absolute inset-y-0 left-0 ${isMine ? 'bg-primary/30' : 'bg-muted'}`}
                    style={{ width: `${pct}%` }}
                  />
                  <div className="relative flex items-center justify-between px-3 py-1.5 text-sm">
                    <span className="flex items-center gap-1.5 text-foreground">
                      {isMine && <CheckCircle2 className="w-3.5 h-3.5 text-primary" />}
                      {opt.text}
                    </span>
                    <span className="text-xs font-medium text-muted-foreground">{pct}% · {count}</span>
                  </div>
                </div>
              </div>
            );
          }
          return (
            <button
              key={opt.id}
              onClick={() => vote(opt.id)}
              disabled={voting || !user}
              className="w-full text-left px-3 py-1.5 rounded-md border border-primary/40 bg-card hover:bg-primary/10 text-sm text-foreground transition-colors disabled:opacity-60"
            >
              {opt.text}
            </button>
          );
        })}
      </div>
      <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1">
        <span>{total} voto{total === 1 ? '' : 's'}</span>
        <span className="flex items-center gap-1">
          <Clock className="w-3 h-3" />
          {closed
            ? 'Encerrada'
            : `Termina ${formatDistanceToNow(new Date(poll.closes_at), { locale: ptBR, addSuffix: true })}`}
        </span>
      </div>
    </div>
  );
};

export default PollViewer;
