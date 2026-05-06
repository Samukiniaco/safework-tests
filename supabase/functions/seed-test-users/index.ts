// One-shot endpoint to create real test users in Supabase Auth.
// Idempotent: skips users that already exist.
// Call once (e.g. from the login page "Seed test users" button or via curl).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const TEST_USERS = [
  {
    email: "maria@healthwork.dev",
    password: "healthwork123",
    name: "Maria Silva",
    role: "Engenheira de Segurança",
    company: "Construtora Alfa LTDA",
    cnpj: "12.345.678/0001-90",
    cnae: "4120-4/00",
    company_address: "Av. Paulista, 1000 - São Paulo/SP",
    company_phone: "(11) 3000-1000",
    bio: "Especialista em SST com 10 anos de experiência em construção civil.",
  },
  {
    email: "carlos@healthwork.dev",
    password: "healthwork123",
    name: "Carlos Oliveira",
    role: "Técnico de Segurança",
    company: "Indústria Beta S/A",
    cnpj: "98.765.432/0001-10",
    cnae: "2511-0/00",
    company_address: "Rua Industrial, 500 - Guarulhos/SP",
    company_phone: "(11) 4000-2000",
    bio: "Técnico em SST focado em prevenção de acidentes industriais.",
  },
  {
    email: "ana@healthwork.dev",
    password: "healthwork123",
    name: "Ana Costa",
    role: "Bombeira Civil",
    company: "Hospital Saúde Total",
    cnpj: "11.222.333/0001-44",
    cnae: "8610-1/01",
    company_address: "Rua das Flores, 200 - Campinas/SP",
    company_phone: "(19) 3000-3000",
    bio: "Bombeira civil especializada em planos de emergência hospitalar.",
  },
];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(SUPABASE_URL, SERVICE_ROLE);

    const results: Array<{ email: string; status: string }> = [];

    for (const u of TEST_USERS) {
      const { data: existing } = await admin.auth.admin.listUsers();
      const found = existing?.users.find((x) => x.email === u.email);
      if (found) {
        results.push({ email: u.email, status: "already exists" });
        continue;
      }
      const { error } = await admin.auth.admin.createUser({
        email: u.email,
        password: u.password,
        email_confirm: true, // pre-confirmed so they can log in immediately
        user_metadata: {
          name: u.name,
          role: u.role,
          company: u.company,
          cnpj: u.cnpj,
          cnae: u.cnae,
          company_address: u.company_address,
          company_phone: u.company_phone,
          bio: u.bio,
        },
      });
      if (error) {
        results.push({ email: u.email, status: `error: ${error.message}` });
      } else {
        results.push({ email: u.email, status: "created" });
      }
    }

    return new Response(JSON.stringify({ users: results, credentials: TEST_USERS.map((u) => ({ email: u.email, password: u.password })) }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("seed-test-users error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
