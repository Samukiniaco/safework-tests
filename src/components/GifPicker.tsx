import React, { useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Loader2, Search, Upload } from 'lucide-react';
import { toast } from 'sonner';

interface GiphyGif {
  id: string;
  title: string;
  preview: string;
  full: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  onPick: (url: string) => void;
  /** Maximum file size for upload tab, in bytes */
  maxFileSize?: number;
}

const GifPicker: React.FC<Props> = ({ open, onClose, onPick, maxFileSize = 10 * 1024 * 1024 }) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GiphyGif[]>([]);
  const [next, setNext] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<'giphy' | 'upload'>('giphy');
  const fileRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<number | null>(null);

  const fetchGifs = async (q: string, append = false, offset = 0) => {
    setLoading(true);
    try {
      const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/giphy-search?q=${encodeURIComponent(q)}&offset=${offset}`;
      const r = await fetch(url, {
        headers: { Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}` },
      });
      const body = await r.json();
      if (body?.error) throw new Error(body.error);
      const list: GiphyGif[] = body?.results || [];
      setResults((prev) => (append ? [...prev, ...list] : list));
      setNext(body?.next || 0);
      setHasMore(!!body?.hasMore);
    } catch (e: any) {
      toast.error(e?.message || 'Falha ao buscar GIFs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => fetchGifs(query, false, 0), 300);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, open]);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (f.type !== 'image/gif') {
      toast.error('Selecione um arquivo .gif');
      return;
    }
    if (f.size > maxFileSize) {
      toast.error(`Arquivo muito grande (máx ${Math.round(maxFileSize / 1024 / 1024)}MB)`);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      onPick(reader.result as string);
      onClose();
    };
    reader.readAsDataURL(f);
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-lg max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Escolher GIF</DialogTitle>
        </DialogHeader>
        <Tabs value={tab} onValueChange={(v) => setTab(v as any)} className="flex-1 flex flex-col min-h-0">
          <TabsList className="grid grid-cols-2 w-full">
            <TabsTrigger value="giphy"><Search className="w-3.5 h-3.5 mr-1" /> GIPHY</TabsTrigger>
            <TabsTrigger value="upload"><Upload className="w-3.5 h-3.5 mr-1" /> Upload</TabsTrigger>
          </TabsList>

          <TabsContent value="giphy" className="flex-1 flex flex-col min-h-0 mt-3">
            <Input
              autoFocus
              placeholder="Buscar GIFs..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <div className="flex-1 overflow-y-auto mt-3 -mx-1 px-1">
              {loading && results.length === 0 ? (
                <div className="flex items-center justify-center py-12 text-muted-foreground">
                  <Loader2 className="w-5 h-5 animate-spin" />
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-1.5">
                    {results.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => { onPick(g.full); onClose(); }}
                        className="aspect-square rounded-md overflow-hidden bg-muted hover:ring-2 hover:ring-primary transition-all"
                      >
                        <img src={g.preview} alt={g.title} className="w-full h-full object-cover" loading="lazy" />
                      </button>
                    ))}
                  </div>
                  {results.length === 0 && !loading && (
                    <p className="text-sm text-muted-foreground text-center py-8">Nenhum GIF encontrado</p>
                  )}
                  {hasMore && results.length > 0 && (
                    <div className="flex justify-center mt-3">
                      <Button size="sm" variant="outline" disabled={loading} onClick={() => fetchGifs(query, true, next)}>
                        {loading ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Carregar mais'}
                      </Button>
                    </div>
                  )}
                </>
              )}
            </div>
            <p className="text-[10px] text-muted-foreground text-center mt-2">Powered by GIPHY</p>
          </TabsContent>

          <TabsContent value="upload" className="mt-3">
            <div className="border-2 border-dashed border-border rounded-lg p-8 text-center">
              <Upload className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
              <p className="text-sm text-foreground mb-1">Envie um arquivo .gif</p>
              <p className="text-xs text-muted-foreground mb-3">Máximo {Math.round(maxFileSize / 1024 / 1024)}MB</p>
              <Button onClick={() => fileRef.current?.click()}>Selecionar arquivo</Button>
              <input ref={fileRef} type="file" accept="image/gif" className="hidden" onChange={handleFile} />
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
};

export default GifPicker;