# Metas com Amigos

Site: https://metasaipae.vercel.app (publicado pela Vercel a cada push na branch `main`).

App web (PWA) de metas para usar com os amigos: heatmap estilo GitHub, gráficos, análise automática, grupos com convite, metas ocultas e feed com fotos.

**Stack:** React + Vite, Supabase (login Google, banco Postgres, armazenamento de fotos), Recharts.

## 0. Ver a demonstração (sem configurar nada)

```bash
npm install
npm run demo      # dados fictícios salvos só no navegador
```

## 1. Criar o projeto no Supabase (grátis)

1. Crie uma conta em https://supabase.com e clique em **New project**.
2. No menu **SQL Editor**, cole todo o conteúdo de `supabase/schema.sql` e clique em **Run**.
3. Em **Project Settings → API**, copie a **Project URL** e a chave **anon public**.

## 2. Ativar o login com Google

1. Acesse https://console.cloud.google.com, crie um projeto e vá em **APIs e serviços → Credenciais**.
2. Configure a **Tela de consentimento OAuth** (tipo Externo, só nome do app e seu e-mail).
3. **Criar credenciais → ID do cliente OAuth → Aplicativo da Web**.
   - Em **URIs de redirecionamento autorizados**, coloque:
     `https://SEU-PROJETO.supabase.co/auth/v1/callback`
4. Copie o **Client ID** e o **Client Secret**.
5. No Supabase: **Authentication → Sign In / Providers → Google**, ative e cole os dois valores.
6. No Supabase: **Authentication → URL Configuration**:
   - **Site URL**: o endereço onde o app vai ficar (ex.: `https://metas-amigos.vercel.app`)
   - **Redirect URLs**: adicione também `http://localhost:5173` para testar no seu PC.

## 3. Rodar no seu computador

```bash
cp .env.example .env      # e preencha com a URL e a chave anon do passo 1
npm install
npm run dev               # abre em http://localhost:5173
```

## 4. Publicar (Vercel, grátis)

1. Suba esta pasta para um repositório no GitHub.
2. Em https://vercel.com, **Add New → Project**, escolha o repositório.
3. Em **Environment Variables**, adicione `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
4. **Deploy**. Depois, volte ao passo 2.6 e coloque o endereço da Vercel no Site URL.

(Netlify também funciona: o arquivo `public/_redirects` já está pronto.)

## 5. Instalar como app no celular

- **Android (Chrome):** abra o site → menu ⋮ → **Instalar app**.
- **iPhone (Safari):** abra o site → botão Compartilhar → **Adicionar à Tela de Início**.

## Como adicionar um novo tipo de meta

Todos os tipos ficam em `src/lib/goalTypes.js`. Cada tipo diz:
- `input`: `toggle` (feito/não feito) ou `amount` (quantidade com botões +).
- `dailyTarget`: quanto precisa por dia para o dia contar como completo.
- `period`: `day` (avaliada por dia) ou `week` (avaliada por semana).
- `evolve` / `reduce`: como a meta sobe ou desce quando o app propõe evolução.

Basta adicionar uma nova entrada nesse objeto; formulário, heatmap, gráficos e análise já usam essas regras.

## Relógio Amazfit Bip 6

O app do relógio fica em [`relogio-amazfit/`](relogio-amazfit/README.md). Ele precisa da migração `supabase/migrations/018_relogio.sql` e do card **Configurações → Relógio** do app web.
