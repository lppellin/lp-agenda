# Tarefas: Suporte a Dia Inteiro e Repetição

## Objetivo
Permitir que lembretes de itens (`TaskItem`) possam ser marcados como **Dia inteiro** (em tarefas e projetos) e que **tarefas** (`isProject === false`) tenham suporte a **Repetição**, com avanço automático para a próxima ocorrência ao concluir e projeção das ocorrências futuras no **Calendário** e na **Home (Próximos dias)**.

## Escopo e não-escopo
- **Inclui:**
  - Novos campos em `TaskItem` (`shared/types.ts`): `reminderAllDay`, `recurrence` e `recurrenceEnd`.
  - Migration `migrations/0007_task_allday_recurrence.sql` no D1 e persistência/leitura no Worker (`worker/index.ts`) com fallback seguro para bancos sem a migration aplicada.
  - Suporte a tarefas de **Dia inteiro** no cron de Web Push (`worker/index.ts`), disparando às `09:00` locais da data agendada.
  - Controles no `ItemModal`:
    - Switch **Dia inteiro** dentro da seção **Lembrete** (quando ativo), disponível para tarefas e projetos.
    - Seletor **Repetição** e campo opcional **Termina em** dentro da seção **Lembrete** (quando ativo), visíveis **apenas para tarefas** (`!draft.isProject`). Alternar para Projeto limpa `recurrence` (`'none'`) e `recurrenceEnd` (`''`).
  - Motor de recorrência e datas compartilhado (`src/utils/recurrence.ts` e `src/utils/dates.ts`) reutilizando as regras já existentes de `CalendarEvent`.
  - Avanço automático de `reminderAt` para a próxima ocorrência ao concluir uma tarefa recorrente (`toggleItemCompleted` e transição de conclusão em `saveItem`).
  - Projeção de ocorrências futuras de tarefas recorrentes no **Calendário** e em **Próximos dias** na **Home**, além de exibição de **Dia inteiro** e ícone de repetição (`<Repeat />`) nos cards de tarefas (`TasksView`, `KanbanView`, `RightFocusPanel`, `HomeView`, `CalendarView`).
  - Testes unitários automatizados em `tests/recurrence.test.ts` (via `node --experimental-strip-types --test`).
- **Não inclui:**
  - Repetição em **projetos** (`isProject === true`).
  - Série virtual com edição por escopo (`single` / `following` / `all`) ou array de exceções (`recurrenceExceptions`) em tarefas.
  - Reset automático de checklists ao avançar ocorrência (projetos não têm repetição).
  - Múltiplos lembretes ou intervalo personalizado arbitrário (ex.: "a cada 3 dias").

## Decisões definidas

### 1. Modelo de Dados e Persistência
- **`shared/types.ts` (`TaskItem`)**:
  - `reminderAllDay?: boolean;`
  - `recurrence?: RecurrenceFreq;`
  - `recurrenceEnd?: string;` (data inclusiva `YYYY-MM-DD`, opcional)
- **Migration `migrations/0007_task_allday_recurrence.sql`**:
  - `ALTER TABLE items ADD COLUMN reminder_all_day INTEGER NOT NULL DEFAULT 0;`
  - `ALTER TABLE items ADD COLUMN recurrence TEXT NOT NULL DEFAULT 'none';`
  - `ALTER TABLE items ADD COLUMN recurrence_end TEXT NOT NULL DEFAULT '';`
- **Worker (`worker/index.ts`)**:
  - `loadSnapshot`: mapeia `reminderAllDay: Boolean(row.reminder_all_day)`, `recurrence: (row.recurrence || 'none')`, `recurrenceEnd: row.recurrence_end ? String(row.recurrence_end) : ''`. Se `isProject` for verdadeiro, normaliza `recurrence` para `'none'` e `recurrenceEnd` para `''`.
  - `POST /api/items` e `PUT /api/items/:id`: gravam `reminder_all_day`, `recurrence` (forçando `'none'` quando `isProject`) e `recurrence_end` (forçando `''` quando `isProject`), com fallback para `INSERT`/`UPDATE` sem as colunas novas caso a migration 0007 ainda não tenha sido aplicada.
  - **Push Cron (`scheduled`)**:
    - Seleciona itens pendentes com `reminder_enabled = 1 AND reminder_sent = 0` cujo momento de disparo local foi atingido:
      - Quando `reminder_all_day = 0`: `reminder_at <= nowLocalIso`.
      - Quando `reminder_all_day = 1`: `(substr(reminder_at, 1, 10) || 'T09:00') <= nowLocalIso`.
    - Ao avançar uma tarefa recorrente via `PUT /api/items/:id`, o endpoint já redefine `reminder_sent = 0`, habilitando a notificação da próxima ocorrência.

### 2. Regras de "Dia inteiro" em Tarefas
- **Representação de `reminderAt`**:
  - Mesmo com `reminderAllDay = true`, `reminderAt` continua armazenado no formato `YYYY-MM-DDTHH:mm` (preservando a última hora selecionada ou `09:00` por padrão) para que desativar **Dia inteiro** restaure um horário válido sem perda de estado.
- **Status (`getReminderStatus` em `src/utils/dates.ts`)**:
  - Se `item.reminderAllDay` for `true`:
    - Retorna `'overdue'` quando `reminderAt.slice(0, 10) < toDateStr(now)`.
    - Nunca retorna `'past-time'` durante o próprio dia do lembrete.
- **Formatação (`formatReminderShort` em `src/utils/dates.ts`)**:
  - Recebe segundo parâmetro opcional `allDay = false`.
  - Quando `allDay === true`, formata como `"Hoje · Dia inteiro"`, `"Amanhã · Dia inteiro"`, `"Ontem · Dia inteiro"` ou `"DD/MM · Dia inteiro"`.
- **Ordenação e Exibição**:
  - Em `CalendarView` e `HomeView`, `AgendaEntry` / `CalEntry` com `kind: 'task'` passam a usar `allDay: Boolean(task.reminderAllDay)` e `time: task.reminderAllDay ? '00:00' : task.reminderAt.slice(11, 16) || '09:00'`.
  - Tarefas de dia inteiro são ordenadas junto aos eventos de dia inteiro (abaixo dos feriados e acima dos itens com horário).
  - Na `HomeView`, a coluna esquerda da linha exibe `"Dia todo"` quando `entry.allDay` for `true`.
  - Em `tracking.ts`, `TasksView` e `KanbanView`, itens de dia inteiro comparam no início do dia (`YYYY-MM-DDT00:00`) ao ordenar cronologicamente com itens com horário no mesmo dia.

### 3. Regras de "Repetição" Exclusiva de Tarefas
- **Restrição estrita a Tarefas (`!item.isProject`)**:
  - No `ItemModal`, a seção de **Repetição** só é renderizada quando `draft.reminderEnabled && !draft.isProject`.
  - Se o usuário alternar o tipo de Tarefa para Projeto (`handleToggleProject(true)`), ou ao salvar com `draft.isProject === true`, `recurrence` é redefinido para `'none'` e `recurrenceEnd` para `''`.
- **Motor compartilhado (`src/utils/recurrence.ts`)**:
  - Extrai função pura `matchesRecurrenceDate(startDateStr, targetDateStr, freq, recurrenceEnd?, exceptions?)` usada por `eventStartsOnDate` e pelas funções de tarefas.
  - `getNextOccurrenceDateStr(currentDateStr, freq, recurrenceEnd?)`: avança a partir de `currentDateStr` (estritamente posterior) conforme `freq` (`daily`, `weekdays`, `weekly`, `biweekly`, `monthly`, `yearly`), respeitando último dia do mês em `monthly`/`yearly` e retornando `null` se ultrapassar `recurrenceEnd`.
  - `expandTasksForDate(items, dateStr)`:
    - Na data exata de `item.reminderAt.slice(0, 10)` (com `item.reminderEnabled && item.reminderAt`): inclui a tarefa com `isProjectedOccurrence: false` (aparecendo pendente ou concluída).
    - Para datas **estritamente posteriores** (`dateStr > currentDate`) quando `!item.completed && !item.isProject && item.reminderEnabled && item.reminderAt && item.recurrence && item.recurrence !== 'none'`: se `matchesRecurrenceDate(currentDate, dateStr, item.recurrence, item.recurrenceEnd)` for verdadeiro, inclui com `isProjectedOccurrence: true` e `occurrenceDate: dateStr`.
- **Conclusão de Tarefa Recorrente (`WorkspaceContext.tsx`)**:
  - Helper central `resolveTaskCompletion(current, targetCompleted, kanbanColumns)`:
    - Se `targetCompleted === true`, `!current.isProject`, `current.reminderEnabled`, `current.reminderAt` válido e `current.recurrence && current.recurrence !== 'none'`:
      - Calcula `nextDate = getNextOccurrenceDateStr(currentDate, current.recurrence, current.recurrenceEnd)`.
      - Se `nextDate` existir: retorna `{ ...current, completed: false, reminderAt: `${nextDate}T${currentTime}` }` (mantendo a `kanbanColumnId` atual) e sinaliza que houve avanço para a data `nextDate`.
      - Se `nextDate` for `null` (atingiu ou passou de `recurrenceEnd`): conclui normalmente (`completed: true`, movendo para `col_done` se houver).
  - Aplicado em `toggleItemCompleted` (mostrando toast `"Próxima ocorrência em DD/MM"` com ação **Desfazer**) e também caso uma tarefa recorrente seja marcada como concluída diretamente dentro do `ItemModal` (`saveItem`).
- **Comportamento das Ocorrências Projetadas no Calendário e Home**:
  - Exibem ícone `<Repeat />` ao lado do título.
  - Clicar no título abre o `ItemModal` da tarefa original.
  - Em ocorrências projetadas (`isProjectedOccurrence: true`), não exibem checkbox interativo de concluir para evitar confundir o usuário ao clicar em uma data futura (a conclusão é feita na ocorrência atual).

### 4. Verificação
- **Testes unitários (`tests/recurrence.test.ts`)**:
  - Correspondência de datas (`daily`, `weekdays`, `weekly`, `biweekly`, `monthly` em dias 31/29, `yearly` em 29/02, `recurrenceEnd`).
  - `getNextOccurrenceDateStr` com e sem `recurrenceEnd`.
  - `expandTasksForDate` (ocorrência atual vs projeções futuras; não projeta quando concluída ou quando `isProject === true`).
  - `getReminderStatus` e `formatReminderShort` para `reminderAllDay: true` vs `false`.
  - Avanço de tarefa recorrente na conclusão (avança data quando há próxima ocorrência; conclui definitivamente após `recurrenceEnd`; ignora repetição em projetos).
- **Build**: `npm run build` (`typecheck` de cliente + worker + bundle Vite).
