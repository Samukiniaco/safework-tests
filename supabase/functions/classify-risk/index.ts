// Classifies a workplace risk using Lovable AI.
// Input: { type: string, description: string, location?: string }
// Output: { severity: 'Baixo'|'Médio'|'Alto'|'Crítico', probability: 'Rara'|'Improvável'|'Possível'|'Provável'|'Quase Certa', classification: string, rationale: string }

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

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

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const systemPrompt = `Você é um especialista em Segurança e Saúde do Trabalho (SST) brasileiro, com foco em Análise Preliminar de Risco (APR), PGR e NRs do MTE. Classifique riscos ocupacionais com rigor técnico baseado nas Normas Regulamentadoras.

Severidade (consequência potencial):
- Baixo: lesão sem afastamento, primeiros socorros
- Médio: lesão com afastamento curto, sem sequelas
- Alto: lesão grave, afastamento longo, possíveis sequelas
- Crítico: morte, invalidez permanente, múltiplas vítimas

Probabilidade (chance de ocorrência):
- Rara: improvável em condições normais
- Improvável: pode ocorrer em circunstâncias excepcionais
- Possível: pode ocorrer ocasionalmente
- Provável: ocorre frequentemente
- Quase Certa: inevitável sem controles

Classificação final pela matriz 4x5: Tolerável, Moderado, Substancial, ou Intolerável.`;

    const userText = `Classifique este risco:\nTipo: ${type}\nDescrição: ${description}\nLocal: ${location || "não informado"}${photo_url ? "\nUma foto do ambiente foi anexada — analise visualmente para refinar severidade e probabilidade." : ""}`;
    const userContent: any = photo_url
      ? [
          { type: "text", text: userText },
          { type: "image_url", image_url: { url: photo_url } },
        ]
      : userText;

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: photo_url ? "google/gemini-2.5-pro" : "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userContent },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "classify_risk",
              description: "Retorna a classificação do risco ocupacional",
              parameters: {
                type: "object",
                properties: {
                  severity: { type: "string", enum: ["Baixo", "Médio", "Alto", "Crítico"] },
                  probability: { type: "string", enum: ["Rara", "Improvável", "Possível", "Provável", "Quase Certa"] },
                  classification: { type: "string", enum: ["Tolerável", "Moderado", "Substancial", "Intolerável"] },
                  rationale: { type: "string", description: "Justificativa técnica curta (1-2 frases)" },
                },
                required: ["severity", "probability", "classification", "rationale"],
                additionalProperties: false,
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "classify_risk" } },
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      console.error("AI gateway error:", response.status, text);
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Limite de requisições atingido. Tente novamente em instantes." }), {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "Créditos esgotados. Adicione créditos em Settings → Workspace → Usage." }), {
          status: 402,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ error: "AI gateway error" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const data = await response.json();
    const toolCall = data.choices?.[0]?.message?.tool_calls?.[0];
    if (!toolCall) throw new Error("No tool call returned");
    const result = JSON.parse(toolCall.function.arguments);

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("classify-risk error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
