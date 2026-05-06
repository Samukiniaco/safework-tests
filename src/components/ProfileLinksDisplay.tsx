import React, { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { faviconUrl, hostnameOf } from '@/lib/safeUrl';

interface Props {
  userId: string;
}

interface Row {
  id: string;
  label: string;
  url: string;
  verified: boolean;
  verdict: string | null;
}

const ProfileLinksDisplay: React.FC<Props> = ({ userId }) => {
  const [links, setLinks] = useState<Row[]>([]);

  useEffect(() => {
    if (!userId) return;
    supabase
      .from('profile_links')
      .select('id, label, url, verified, verdict')
      .eq('user_id', userId)
      .order('position', { ascending: true })
      .then(({ data }) => {
        const safe = (data || []).filter((l: any) => l.verified && l.verdict === 'SAFE');
        setLinks(safe as Row[]);
      });
  }, [userId]);

  if (links.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center justify-center gap-1.5 mt-3">
      {links.map((l) => (
        <a
          key={l.id}
          href={l.url}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-muted text-xs text-foreground hover:bg-primary/10 hover:text-primary transition-colors"
        >
          <img src={faviconUrl(l.url)} alt="" className="w-3.5 h-3.5 rounded-sm" />
          <span className="max-w-[12rem] truncate">{l.label || hostnameOf(l.url)}</span>
        </a>
      ))}
    </div>
  );
};

export default ProfileLinksDisplay;