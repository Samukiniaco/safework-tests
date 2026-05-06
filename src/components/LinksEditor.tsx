import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Plus, Trash2, ShieldCheck, ShieldAlert, Shield, Loader2, Link2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { isValidHttpUrl, normalizeUrl, faviconUrl, hostnameOf } from '@/lib/safeUrl';

interface ProfileLink {
  id?: string;
  label: string;
  url: string;
  verified: boolean;
  verdict: string | null;
  checked_at: string | null;
  position: number;
  _new?: boolean;
  _dirty?: boolean;
}

const MAX_LINKS = 5;
const VERDICT_TTL_DAYS = 7;

const VerdictBadge: React.FC<{ link: ProfileLink }> = ({ link }) => {
  if (!link.checked_at) {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground">
        <Shield className="w-3 h-3" /> não verificado
      </span>
    );
  }
  if (link.verdict === 'SAFE' && link.verified) {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full bg-success/10 text-success">
        <ShieldCheck className="w-3 h-3" /> seguro
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full bg-destructive/10 text-destructive">
      <ShieldAlert className="w-3 h-3" /> {link.verdict || 'inseguro'}
    </span>
  );
};

const LinksEditor: React.FC = () => {
  const { user } = useAuth();
  const [links, setLinks] = useState<ProfileLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);

  const reloadLinks = async () => {
    if (!user) return;
    const { data } = await supabase
      .from('profile_links')
      .select('*')
      .eq('user_id', user.id)
      .order('position', { ascending: true });
    setLinks((data || []).map((l: any) => ({ ...l }) as ProfileLink));
  };

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    reloadLinks().finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const update = (i: number, patch: Partial<ProfileLink>) => {
    setLinks((prev) => prev.map((l, idx) => (idx === i ? { ...l, ...patch, _dirty: true } : l)));
  };

  const add = () => {
    if (links.length >= MAX_LINKS) {
      toast.error(`Máximo de ${MAX_LINKS} links`);
      return;
    }
    setLinks((prev) => [
      ...prev,
      {
        label: '',
        url: '',
        verified: false,
        verdict: null,
        checked_at: null,
        position: prev.length,
        _new: true,
        _dirty: true,
      },
    ]);
  };

  const remove = async (i: number) => {
    const link = links[i];
    if (link.id) {
      const { error } = await supabase.from('profile_links').delete().eq('id', link.id).eq('user_id', user?.id || '');
      if (error) return toast.error(error.message);
    }
    setLinks((prev) => prev.filter((_, idx) => idx !== i));
    toast.success('Link removido');
  };

  const validateLinks = (source: ProfileLink[]) => {
    for (const l of source) {
      if (!l.label.trim() || !l.url.trim()) {
        toast.error('Preencha rótulo e URL de todos os links');
        return false;
      }
      if (!isValidHttpUrl(l.url)) {
        toast.error(`URL inválida: ${l.url}`);
        return false;
      }
    }
    return true;
  };

  const persistLinks = async (source: ProfileLink[]) => {
    if (!user) return;
    for (const link of source.map((l, idx) => ({ ...l, position: idx }))) {
      const payload: any = {
        user_id: user.id,
        label: link.label.trim(),
        url: normalizeUrl(link.url),
        verified: Boolean(link.verified),
        verdict: link.verdict,
        checked_at: link.checked_at,
        position: link.position,
      };
      if (link.id) {
        const { error } = await supabase.from('profile_links').update(payload).eq('id', link.id).eq('user_id', user.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('profile_links').insert(payload);
        if (error) throw error;
      }
    }
    await reloadLinks();
  };

  const checkAll = async () => {
    if (!user || !validateLinks(links)) return;
    const toCheck = links
      .map((l, i) => ({ l, i }))
      .filter(({ l }) => {
        if (!isValidHttpUrl(l.url)) return false;
        if (!l.checked_at) return true;
        const ageDays = (Date.now() - new Date(l.checked_at).getTime()) / 86400000;
        return l._dirty || ageDays > VERDICT_TTL_DAYS;
      });
    if (toCheck.length === 0) {
      toast.info('Tudo já verificado recentemente');
      return;
    }
    setChecking(true);
    try {
      const { data, error } = await supabase.functions.invoke('check-url-safety', {
        body: { urls: toCheck.map(({ l }) => normalizeUrl(l.url)) },
      });
      if (error || data?.error) throw new Error(data?.error || error?.message || 'Falha ao verificar');
      const verdicts: { url: string; verdict: string; safe: boolean }[] = data.verdicts || [];
      const now = new Date().toISOString();
      const updatedLinks = links.map((l) => {
        const normalized = normalizeUrl(l.url);
        const match = verdicts.find((v) => v.url === normalized);
        if (!match) return { ...l, url: normalized };
        return {
          ...l,
          url: normalized,
          verdict: match.verdict,
          verified: match.safe,
          checked_at: now,
          _dirty: true,
        };
      });
      setLinks(updatedLinks);
      await persistLinks(updatedLinks);
      toast.success('Links verificados e salvos');
    } catch (e: any) {
      toast.error(e?.message || 'Erro');
    } finally {
      setChecking(false);
    }
  };

  const saveAll = async () => {
    if (!user || !validateLinks(links)) return;
    try {
      await persistLinks(links);
      toast.success('Links salvos');
    } catch (error: any) {
      toast.error(error?.message || 'Erro ao salvar links');
    }
  };

  if (loading) return <p className="text-sm text-muted-foreground">Carregando...</p>;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <Label className="flex items-center gap-1.5"><Link2 className="w-4 h-4" /> Links do perfil ({links.length}/{MAX_LINKS})</Label>
        <div className="flex gap-1.5">
          <Button size="sm" variant="outline" onClick={checkAll} disabled={checking || links.length === 0}>
            {checking ? <Loader2 className="w-3 h-3 animate-spin" /> : <ShieldCheck className="w-3 h-3 mr-1" />}
            Verificar
          </Button>
          <Button size="sm" variant="outline" onClick={saveAll} disabled={links.length === 0}>
            Salvar links
          </Button>
        </div>
      </div>

      {links.length === 0 && (
        <p className="text-xs text-muted-foreground text-center py-3 border border-dashed border-border rounded-lg">
          Adicione até {MAX_LINKS} links (site da empresa, portfólio, redes...).
        </p>
      )}

      {links.map((l, i) => (
        <div key={l.id || i} className="border border-border rounded-lg p-3 space-y-2 bg-muted/30">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {l.url && isValidHttpUrl(l.url) && (
                <img src={faviconUrl(l.url)} alt="" className="w-4 h-4 rounded shrink-0" />
              )}
              <span className="text-xs text-muted-foreground truncate">{l.url ? hostnameOf(l.url) : 'Novo link'}</span>
              <VerdictBadge link={l} />
            </div>
            <button onClick={() => remove(i)} className="text-muted-foreground hover:text-destructive p-1">
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
          <Input
            value={l.label}
            onChange={(e) => update(i, { label: e.target.value })}
            placeholder="Rótulo (ex: Site da empresa)"
            maxLength={50}
          />
          <Input
            value={l.url}
            onChange={(e) => update(i, { url: e.target.value, verdict: null, checked_at: null, verified: false })}
            placeholder="https://..."
            type="url"
          />
        </div>
      ))}

      <Button variant="outline" size="sm" onClick={add} disabled={links.length >= MAX_LINKS} className="w-full">
        <Plus className="w-3.5 h-3.5 mr-1" /> Adicionar link
      </Button>

      <p className="text-[10px] text-muted-foreground">
        URLs inseguras não são exibidas publicamente. Ao verificar, o status é salvo automaticamente.
      </p>
    </div>
  );
};

export default LinksEditor;
