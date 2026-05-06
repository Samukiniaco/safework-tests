// Expands a single risk into the full set of PGR/NR-1 sections using Lovable AI.
// Caches results in pgr_section_cache by SHA-256 hash of (type|description|location).
// Input: { type, description, location?, photo_url? }
// Output: { sections: { sources, exposure, existing_controls, recommended_epi,
//   action_plan, schedule, responsible, monitoring, training, legal_refs } }

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

async function sha256Hex(input: string): Promise<string> {
  const buf = new TextEncoder().encode(input);
  const hash = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { type, description, location, photo_url } = await req.json();
    if (!type || !description) {
      return new Response(JSON.stringify({ error: "type and description are required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE);

    // Cache lookup (skip cache when a photo is provided — visual context is unique)
    const cacheKeyInput = `${type}||${description}||${location || ""}`;
    const hash = await sha256Hex(cacheKeyInput);

    if (!photo_url) {
      const { data: cached } = await admin
        .from("pgr_section_cache")
        .select("sections")
        .eq("risk_hash", hash)
        .maybeSingle();
      if (cached?.sections) {
        return new Response(JSON.stringify({ sections: cached.sections, cached: true }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    const systemPrompt = `Você é um especialista em SST brasileiro (NRs do MTE). Para cada risco ocupacional informado, gere o conteúdo detalhado das seções do PGR (NR-1) com linguagem técnica, objetiva e em português do Brasil. Cite as NRs aplicáveis.`;

    const userText = `Risco:\nTipo: ${type}\nDescrição: ${description}\nLocal: ${location || "não informado"}${photo_url ? "\nUma foto do ambiente foi anexada — analise-a para complementar a avaliação (EPC visíveis, sinalização, organização, condições reais)." : ""}`;

    const userContent: any = photo_url
      ? [
          { type: "text", text: userText },
          { type: "image_url", image_url: { url: photo_url } },
        ]
      : userText;

    const aiResp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: photo_url ? "google/gemini-2.5-pro" : "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userContent },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "expand_pgr",
              description: "Retorna seções detalhadas do PGR para um risco específico",
              parameters: {
                type: "object",
                properties: {
                  sources: { type: "string", description: "Fontes geradoras do risco (equipamentos, processos, agentes)" },
                  exposure: { type: "string", description: "Caracterização da exposição (frequência, duração, intensidade, número de trabalhadores)" },
                  existing_controls: { type: "string", description: "Controles existentes observados ou esperados (EPC, administrativos)" },
                  recommended_epi: { type: "string", description: "EPIs recomendados conforme NR-6 (CA quando aplicável)" },
                  action_plan: { type: "string", description: "Plano de ação detalhado: hierarquia de controles (eliminação > substituição > engenharia > administrativo > EPI)" },
                  schedule: { type: "string", description: "Cronograma sugerido com prazos por etapa" },
                  responsible: { type: "string", description: "Responsáveis sugeridos (SESMT, gestor da área, RH, CIPA)" },
                  monitoring: { type: "string", description: "Indicadores e periodicidade de monitoramento (medições, exames, auditorias)" },
                  training: { type: "string", description: "Treinamentos obrigatórios e periodicidade" },
                  legal_refs: { type: "string", description: "NRs e demais normas técnicas aplicáveis" },
                },
                required: [
                  "sources","exposure","existing_controls","recommended_epi",
                  "action_plan","schedule","responsible","monitoring","training","legal_refs",
                ],
                additionalProperties: false,
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "expand_pgr" } },
      }),
    });

    if (!aiResp.ok) {
      const text = await aiResp.text();
      console.error("AI gateway error:", aiResp.status, text);
      if (aiResp.status === 429) {
        return new Response(JSON.stringify({ error: "Limite de requisições atingido. Tente novamente em instantes." }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (aiResp.status === 402) {
        return new Response(JSON.stringify({ error: "Créditos esgotados. Adicione créditos em Settings → Workspace → Usage." }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ error: "AI gateway error" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const data = await aiResp.json();
    const toolCall = data.choices?.[0]?.message?.tool_calls?.[0];
    if (!toolCall) throw new Error("No tool call returned");
    const sections = JSON.parse(toolCall.function.arguments);

    // Persist cache (best-effort, only when no photo)
    if (!photo_url) {
      await admin
        .from("pgr_section_cache")
        .upsert({ risk_hash: hash, sections }, { onConflict: "risk_hash" });
    }

    return new Response(JSON.stringify({ sections, cached: false }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("expand-risk-pgr error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});