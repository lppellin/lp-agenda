# LP Agenda

Aplicativo unificado de **Agenda**, **Tarefas/Projetos** e **Quadro Kanban** inspirado em **Google Agenda**, **Apple Reminders** e **Trello**, hospedado **100% na Cloudflare** (Workers + Static Assets + D1 SQLite) e instalável como **PWA** em celulares (Android e iOS).

## Funcionalidades

- **Home**: exibe a **Agenda de hoje** (eventos + tarefas com lembrete em ordem cronológica) com atalhos **`+ Evento`** e **`+ Tarefa`** e painel lateral de **Acompanhamento** (Atrasadas e Em andamento) expandido por padrão.
- **Calendário**: visões **Mês**, **Semana** (7 dias em sequência horizontal rolável, sem horários vazios) e **Dia** (lista cronológica compacta, sem horários vazios), exibindo eventos e tarefas com lembrete integrados.
- **Tarefas e Projetos**: listas inteligentes (*Hoje*, *Agendados*, *Todos*, *Projetos*, *Concluídos*) + criação de **listas personalizadas**. Ao marcar **"Ativar como Projeto"** no modal, ele se expande com **checklists**, **comentários** e **etiquetas** estilo Trello.
- **Markdown**: formatação com negrito, itálico, tachado, código, listas e checkboxes interativos clicáveis.
- **Quadro Kanban**: colunas personalizáveis (criar, editar nome/cor, excluir) e arrastar-e-soltar (*drag & drop*).
- **Pesquisa Global (`Ctrl+K` / `Cmd+K`)**: busca em toda a conta (eventos, tarefas, projetos, checklists, comentários, listas e colunas).
- **Nova Aba (`Ctrl+Click` / Botão do Meio)**: rotas reais com `<Link>` permitindo abrir qualquer tela, lista, tarefa, projeto ou evento diretamente em uma nova aba.
- **PWA Mobile**: manifesto e Service Worker prontos para instalar direto pelo navegador (*Compartilhar → Adicionar à Tela de Início* no iOS ou *Instalar aplicativo* no Android).

## Desenvolvimento Local

```bash
npm install
npm run db:migrate:local
```

Em dois terminais:
```bash
# Terminal 1 — API Cloudflare Workers + D1 local (http://127.0.0.1:8787)
npm run dev:worker

# Terminal 2 — Frontend Vite React (http://localhost:5173)
npm run dev
```

*(Se rodar apenas `npm run dev` sem o Worker, o app funciona automaticamente em modo local com `localStorage`.)*

## Deploy na Cloudflare (100% Cloudflare)

1. Crie o banco D1 na sua conta Cloudflare:
   ```bash
   npx wrangler d1 create lp-agenda-db
   ```
2. Copie o `database_id` retornado para o arquivo `wrangler.jsonc`.
3. Aplique as migrations SQLite no D1 remoto:
   ```bash
   npm run db:migrate:remote
   ```
4. Configure as chaves **VAPID** para habilitar notificações Web Push (iOS PWA, Android e Desktop):
   ```bash
   npm run push:vapid
   ```
   - **Localmente:** cole `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `VAPID_SUBJECT` em `.dev.vars` (já ignorado pelo Git).
   - **Produção (Cloudflare):** cadastre os segredos com `npx wrangler secret put VAPID_PUBLIC_KEY`, `npx wrangler secret put VAPID_PRIVATE_KEY` e `npx wrangler secret put VAPID_SUBJECT`.
5. Faça o build e deploy único (Frontend PWA + API + Cron Trigger):
   ```bash
   npm run deploy
   ```

## Modo Demonstração (Portfólio — Sandbox no Navegador)

O projeto possui um ambiente **Demo** isolado com dados de teste variados (projetos com checklists e comentários, tarefas atrasadas/hoje/agendadas/concluídas e eventos recorrentes/multi-dias). O visitante pode criar, editar, arrastar e excluir livremente — tudo fica salvo apenas no `localStorage` do navegador (`lp_agenda_demo_v1`), com opção de **Restaurar dados de exemplo** no menu do app:

- **Rodar localmente:** `npm run dev:demo` (ou acesse `/?demo=1` no ambiente local).
- **Deploy separado na Cloudflare (conta gratuita):**
  ```bash
  npm run deploy:demo
  ```
  Isso publica um Worker independente chamado `lp-agenda-demo` (sem conexão com o banco D1 de produção e com todas as rotas de escrita bloqueadas na API e na interface).

> **Nota para iPhone / iPad (iOS 16.4+):** o Safari só permite notificações Web Push depois que o usuário adiciona o LP Agenda à Tela de Início (*Compartilhar → Adicionar à Tela de Início*) e abre o app pelo ícone instalado.
