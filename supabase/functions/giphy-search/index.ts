const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    const q = url.searchParams.get('q')?.trim() || '';
    const offset = Number(url.searchParams.get('offset') || '0');
    const limit = Math.min(Number(url.searchParams.get('limit') || '24'), 50);

    const apiKey = Deno.env.get('GIPHY_API_KEY');
    if (!apiKey) {
      return new Response(JSON.stringify({ error: 'GIPHY_API_KEY missing' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const endpoint = q
      ? 'https://api.giphy.com/v1/gifs/search'
      : 'https://api.giphy.com/v1/gifs/trending';

    const params = new URLSearchParams({
      api_key: apiKey,
      limit: String(limit),
      offset: String(offset),
      rating: 'pg-13',
      lang: 'pt',
    });
    if (q) params.set('q', q);

    const res = await fetch(`${endpoint}?${params}`);
    if (!res.ok) {
      const body = await res.text();
      return new Response(JSON.stringify({ error: 'giphy_failed', detail: body }), {
        status: 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const data = await res.json();
    const results = (data.data || []).map((g: any) => ({
      id: g.id,
      title: g.title || '',
      preview: g.images?.fixed_width_small?.url || g.images?.preview_gif?.url || g.images?.fixed_width?.url,
      full: g.images?.original?.url,
    })).filter((r: any) => r.preview && r.full);

    const next = (data.pagination?.offset || 0) + (data.pagination?.count || 0);
    const total = data.pagination?.total_count || 0;
    return new Response(JSON.stringify({ results, next, hasMore: next < total }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});