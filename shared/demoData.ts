import type { WorkspaceSnapshot } from './types';

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function offsetDateStr(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return toDateStr(d);
}

function offsetDateTimeISO(days: number, hour: number, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${toDateStr(d)}T${pad(hour)}:${pad(minute)}`;
}

function offsetCreatedISO(hoursAgo: number): string {
  return new Date(Date.now() - hoursAgo * 3600_000).toISOString();
}

export function createDemoSnapshot(): WorkspaceSnapshot {
  const nowHour = new Date().getHours();
  const upcomingTodayHour = Math.min(22, Math.max(9, nowHour + 2));
  const earlierTodayHour = Math.max(8, nowHour - 1);

  return {
    lists: [
      { id: 'demo_list_work', name: 'Trabalho & Produto', color: '#2563eb', position: 0 },
      { id: 'demo_list_eng', name: 'Engenharia', color: '#7c3aed', position: 1 },
      { id: 'demo_list_personal', name: 'Pessoal & Saúde', color: '#059669', position: 2 },
      { id: 'demo_list_study', name: 'Estudos & Leitura', color: '#d97706', position: 3 }
    ],
    kanbanColumns: [
      { id: 'col_todo', name: 'A Fazer', color: '#475569', position: 0, showInTracking: true, showInAgenda: false },
      { id: 'col_doing', name: 'Em Andamento', color: '#2563eb', position: 1, showInTracking: true, showInAgenda: true },
      { id: 'col_review', name: 'Em Revisão', color: '#d97706', position: 2, showInTracking: false, showInAgenda: false },
      { id: 'col_done', name: 'Concluído', color: '#059669', position: 3, showInTracking: false, showInAgenda: false }
    ],
    items: [
      {
        id: 'demo_proj_portal',
        title: 'Lançamento Portal do Cliente v2.4',
        description:
          '### Escopo da release\nEntrega do novo painel de acompanhamento em tempo real com **filtros avançados** e exportação em CSV.\n\n- [x] Definir contrato da API `/v2/reports`\n- [x] Implementar paginação por cursor\n- [ ] Validar métricas de Web Vitals em produção\n- ~~Suporte legado IE11~~ (descontinuado)',
        isProject: true,
        completed: false,
        starred: true,
        reminderEnabled: true,
        reminderAt: offsetDateTimeISO(0, upcomingTodayHour, 0),
        listId: 'demo_list_work',
        kanbanColumnId: 'col_doing',
        kanbanPosition: 0,
        checklists: [
          {
            id: 'demo_cl_1',
            title: 'Backend & Infraestrutura',
            items: [
              { id: 'demo_cli_1', text: 'Indices compostos no SQLite D1', done: true },
              { id: 'demo_cli_2', text: 'Rate limiting por token de sessão', done: true },
              { id: 'demo_cli_3', text: 'Logs estruturados de auditoria', done: false }
            ]
          },
          {
            id: 'demo_cl_2',
            title: 'Interface & QA',
            items: [
              { id: 'demo_cli_4', text: 'Testar responsividade mobile (375px)', done: true },
              { id: 'demo_cli_5', text: 'Revisar estados vazios e skeletons', done: false },
              { id: 'demo_cli_6', text: 'Publicar notas da versão', done: false }
            ]
          }
        ],
        comments: [
          {
            id: 'demo_cm_1',
            author: 'Lucas',
            text: 'Latência média das queries caiu para **18ms** após o índice novo.',
            createdAt: offsetCreatedISO(18)
          },
          {
            id: 'demo_cm_2',
            author: 'Mariana',
            text: 'Protótipo do fluxo de exportação aprovado pelo time de produto.',
            createdAt: offsetCreatedISO(4)
          }
        ],
        createdAt: offsetCreatedISO(120)
      },
      {
        id: 'demo_proj_edge',
        title: 'Migração para Edge Workers & D1',
        description:
          'Mover rotas críticas de leitura para a borda da **Cloudflare**, reduzindo TTFB global para menos de `50ms`.',
        isProject: true,
        completed: false,
        starred: true,
        reminderEnabled: true,
        reminderAt: offsetDateTimeISO(2, 11, 0),
        listId: 'demo_list_eng',
        kanbanColumnId: 'col_review',
        kanbanPosition: 0,
        checklists: [
          {
            id: 'demo_cl_3',
            title: 'Checklist de Migração',
            items: [
              { id: 'demo_cli_7', text: 'Schema D1 e migrations versionadas', done: true },
              { id: 'demo_cli_8', text: 'Busca full-text com FTS5', done: true },
              { id: 'demo_cli_9', text: 'Benchmark de carga com 10k req/min', done: false }
            ]
          }
        ],
        comments: [
          {
            id: 'demo_cm_3',
            author: 'Lucas',
            text: 'FTS5 validado com acentuação pt-BR. Falta apenas o teste de stress.',
            createdAt: offsetCreatedISO(9)
          }
        ],
        createdAt: offsetCreatedISO(160)
      },
      {
        id: 'demo_proj_ds',
        title: 'Design System & Tokens Acessíveis',
        description:
          'Padronizar tokens semânticos de cor, espaçamento e contraste **WCAG AA** para temas claro e escuro.',
        isProject: true,
        completed: false,
        starred: false,
        reminderEnabled: true,
        reminderAt: offsetDateTimeISO(5, 14, 0),
        listId: 'demo_list_work',
        kanbanColumnId: 'col_todo',
        kanbanPosition: 0,
        checklists: [
          {
            id: 'demo_cl_4',
            title: 'Fundamentos',
            items: [
              { id: 'demo_cli_10', text: 'Auditoria de contraste em botões secundários', done: true },
              { id: 'demo_cli_11', text: 'Documentar estados de foco por teclado', done: false },
              { id: 'demo_cli_12', text: 'Publicar guia no Storybook', done: false }
            ]
          }
        ],
        comments: [],
        createdAt: offsetCreatedISO(200)
      },
      {
        id: 'demo_proj_portfolio',
        title: 'Case Study & Portfólio Interativo',
        description:
          'Estruturar apresentação do projeto com ambiente **Modo Demonstração** somente leitura para visitantes.',
        isProject: true,
        completed: true,
        starred: true,
        reminderEnabled: false,
        reminderAt: '',
        listId: 'demo_list_work',
        kanbanColumnId: 'col_done',
        kanbanPosition: 0,
        checklists: [
          {
            id: 'demo_cl_5',
            title: 'Publicação',
            items: [
              { id: 'demo_cli_13', text: 'Capturar screenshots em tema claro e escuro', done: true },
              { id: 'demo_cli_14', text: 'Configurar ambiente demo isolado na Cloudflare', done: true }
            ]
          }
        ],
        comments: [
          {
            id: 'demo_cm_4',
            author: 'Lucas',
            text: 'Pronto para compartilhar com recrutadores e clientes.',
            createdAt: offsetCreatedISO(30)
          }
        ],
        createdAt: offsetCreatedISO(240)
      },
      {
        id: 'demo_task_overdue_1',
        title: 'Enviar proposta comercial — Acme Corp',
        description: 'Incluir cronograma de 6 semanas, escopo de integrações e SLA de suporte.',
        isProject: false,
        completed: false,
        starred: true,
        reminderEnabled: true,
        reminderAt: offsetDateTimeISO(-1, 16, 30),
        listId: 'demo_list_work',
        kanbanColumnId: 'col_review',
        kanbanPosition: 1,
        checklists: [],
        comments: [],
        createdAt: offsetCreatedISO(72)
      },
      {
        id: 'demo_task_overdue_2',
        title: 'Renovar certificado e DNSSEC do domínio',
        description: 'Verificar registros `CAA` e validade automática no painel.',
        isProject: false,
        completed: false,
        starred: false,
        reminderEnabled: true,
        reminderAt: offsetDateTimeISO(-2, 10, 0),
        listId: 'demo_list_eng',
        kanbanColumnId: 'col_todo',
        kanbanPosition: 1,
        checklists: [],
        comments: [],
        createdAt: offsetCreatedISO(96)
      },
      {
        id: 'demo_task_today_1',
        title: 'Revisar PR #142 — Autenticação OAuth',
        description: 'Conferir validação de `state`, PKCE e expiração de refresh token.',
        isProject: false,
        completed: false,
        starred: true,
        reminderEnabled: true,
        reminderAt: offsetDateTimeISO(0, earlierTodayHour, 30),
        listId: 'demo_list_eng',
        kanbanColumnId: 'col_review',
        kanbanPosition: 2,
        checklists: [],
        comments: [],
        createdAt: offsetCreatedISO(20)
      },
      {
        id: 'demo_task_today_2',
        title: 'Comprar café em grãos e filtro V60',
        description: 'Passar na torrefação perto do metrô no fim da tarde.',
        isProject: false,
        completed: false,
        starred: false,
        reminderEnabled: true,
        reminderAt: offsetDateTimeISO(0, Math.min(21, upcomingTodayHour + 1), 0),
        listId: 'demo_list_personal',
        kanbanColumnId: '',
        kanbanPosition: 0,
        checklists: [],
        comments: [],
        createdAt: offsetCreatedISO(8)
      },
      {
        id: 'demo_task_future_1',
        title: 'Preparar slides da Tech Talk: Edge SQLite',
        description: 'Montar demo ao vivo mostrando replicação e latência real.',
        isProject: false,
        completed: false,
        starred: false,
        reminderEnabled: true,
        reminderAt: offsetDateTimeISO(1, 15, 0),
        listId: 'demo_list_study',
        kanbanColumnId: 'col_doing',
        kanbanPosition: 1,
        checklists: [],
        comments: [],
        createdAt: offsetCreatedISO(48)
      },
      {
        id: 'demo_task_future_2',
        title: 'Consulta odontológica de rotina',
        description: 'Chegar 10 minutos antes na clínica.',
        isProject: false,
        completed: false,
        starred: false,
        reminderEnabled: true,
        reminderAt: offsetDateTimeISO(3, 9, 30),
        listId: 'demo_list_personal',
        kanbanColumnId: '',
        kanbanPosition: 0,
        checklists: [],
        comments: [],
        createdAt: offsetCreatedISO(55)
      },
      {
        id: 'demo_task_future_3',
        title: 'Backup mensal do servidor pessoal',
        description: 'Verificar integridade do snapshot criptografado.',
        isProject: false,
        completed: false,
        starred: false,
        reminderEnabled: true,
        reminderAt: offsetDateTimeISO(6, 20, 0),
        listId: 'demo_list_eng',
        kanbanColumnId: 'col_todo',
        kanbanPosition: 2,
        checklists: [],
        comments: [],
        createdAt: offsetCreatedISO(80)
      },
      {
        id: 'demo_task_backlog_1',
        title: 'Ler Designing Data-Intensive Applications (Cap. 7)',
        description: 'Fazer anotações sobre **isolamento de transações** e *write skew*.',
        isProject: false,
        completed: false,
        starred: false,
        reminderEnabled: false,
        reminderAt: '',
        listId: 'demo_list_study',
        kanbanColumnId: 'col_todo',
        kanbanPosition: 3,
        checklists: [],
        comments: [],
        createdAt: offsetCreatedISO(110)
      },
      {
        id: 'demo_task_done_1',
        title: 'Configurar pipeline CI/CD com typecheck',
        description: 'Rodar `tsc --noEmit` e build Vite automaticamente em cada pull request.',
        isProject: false,
        completed: true,
        starred: false,
        reminderEnabled: false,
        reminderAt: '',
        listId: 'demo_list_eng',
        kanbanColumnId: 'col_done',
        kanbanPosition: 1,
        checklists: [],
        comments: [],
        createdAt: offsetCreatedISO(140)
      },
      {
        id: 'demo_task_done_2',
        title: 'Corrida 5km no parque',
        description: 'Pace médio de 5:15/km — bom ritmo!',
        isProject: false,
        completed: true,
        starred: false,
        reminderEnabled: false,
        reminderAt: '',
        listId: 'demo_list_personal',
        kanbanColumnId: '',
        kanbanPosition: 0,
        checklists: [],
        comments: [],
        createdAt: offsetCreatedISO(36)
      }
    ],
    events: [
      {
        id: 'demo_ev_conf',
        title: 'Conferência DevCloud Brasil',
        description: 'Trilha de **Arquitetura Edge**, Serverless e Web Performance.',
        date: offsetDateStr(0),
        endDate: offsetDateStr(1),
        startTime: '09:00',
        endTime: '18:00',
        allDay: true,
        color: '#7c3aed',
        recurrence: 'none',
        starred: false
      },
      {
        id: 'demo_ev_daily',
        title: 'Daily Standup — Produto',
        description: 'Alinhamento rápido de **15 min**: bloqueios, entregas e prioridades do dia.',
        date: offsetDateStr(-4),
        startTime: '09:30',
        endTime: '09:50',
        allDay: false,
        color: '#2563eb',
        recurrence: 'weekdays',
        starred: false
      },
      {
        id: 'demo_ev_lunch',
        title: 'Almoço com time de Design',
        description: 'Conversar sobre os novos componentes do **Design System**.',
        date: offsetDateStr(0),
        startTime: '12:30',
        endTime: '13:30',
        allDay: false,
        color: '#0d9488',
        recurrence: 'none',
        starred: false
      },
      {
        id: 'demo_ev_arch',
        title: 'Review de Arquitetura',
        description: 'Revisão de escalabilidade do banco D1 e estratégia de cache no Service Worker.',
        date: offsetDateStr(0),
        startTime: '15:00',
        endTime: '16:00',
        allDay: false,
        color: '#4f46e5',
        recurrence: 'none',
        starred: false
      },
      {
        id: 'demo_ev_workout',
        title: 'Treino Funcional',
        description: 'Sessão de mobilidade e força.',
        date: offsetDateStr(1),
        startTime: '18:30',
        endTime: '19:30',
        allDay: false,
        color: '#059669',
        recurrence: 'weekly',
        starred: false
      },
      {
        id: 'demo_ev_1on1',
        title: '1:1 Liderança Técnica',
        description: 'Feedbacks da semana, metas trimestrais e plano de evolução.',
        date: offsetDateStr(2),
        startTime: '14:00',
        endTime: '14:45',
        allDay: false,
        color: '#ea580c',
        recurrence: 'weekly',
        starred: false
      },
      {
        id: 'demo_ev_retro',
        title: 'Retrospectiva da Sprint',
        description: 'O que funcionou bem, pontos de melhoria e ações para o próximo ciclo.',
        date: offsetDateStr(3),
        startTime: '16:00',
        endTime: '17:00',
        allDay: false,
        color: '#db2777',
        recurrence: 'biweekly',
        starred: false
      },
      {
        id: 'demo_ev_finance',
        title: 'Fechamento Financeiro Mensal',
        description: 'Revisar orçamento, investimentos e faturas recorrentes.',
        date: offsetDateStr(7),
        startTime: '10:00',
        endTime: '11:00',
        allDay: false,
        color: '#d97706',
        recurrence: 'monthly',
        starred: false
      },
      {
        id: 'demo_ev_hackathon',
        title: 'Hackathon Interno — IA & Produtividade',
        description: 'Prototipação de novos recursos experimentais em equipe.',
        date: offsetDateStr(10),
        endDate: offsetDateStr(12),
        startTime: '09:00',
        endTime: '19:00',
        allDay: true,
        color: '#e11d48',
        recurrence: 'none',
        starred: false
      },
      {
        id: 'demo_ev_workshop',
        title: 'Workshop de Acessibilidade Web',
        description: 'Práticas de ARIA, navegação por teclado e leitores de tela.',
        date: offsetDateStr(-2),
        startTime: '14:00',
        endTime: '16:30',
        allDay: false,
        color: '#0891b2',
        recurrence: 'none',
        starred: false
      }
    ]
  };
}
