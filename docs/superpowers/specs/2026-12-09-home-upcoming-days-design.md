# Home: Agenda de hoje + Próximos dias

## Objetivo
Expandir a tela inicial (`HomeView`) para exibir, abaixo da **Agenda de hoje**, um bloco **Próximos dias** com janela configurável de **3 ou 7 dias**, permitindo antecipar compromissos próximos sem sair da Home nem poluir a tela com dias vazios.

## Escopo e não-escopo
- **Inclui:** bloco "Próximos dias" na Home, seletor `3 dias | 7 dias` persistido em `localStorage` (padrão `7`), agrupamento por dia (de amanhã até `+N` dias), exibindo eventos e tarefas com lembrete com a mesma linha/interação da agenda de hoje.
- **Não inclui:** alteração no painel lateral `Acompanhamento`, no `CalendarView`, na API/banco D1 ou exibição de dias sem compromissos.
- **Anti-objetivo:** transformar a Home em um calendário completo ou alongar a rolagem com dias vazios.

## Abordagens consideradas
1. **Agrupado por dia, ocultando dias vazios (escolhida):** mantém a Home enxuta e escaneável mesmo no horizonte de 7 dias; exibe um estado vazio único caso nenhum dia do período tenha itens.
2. **Listar todos os dias do período, inclusive vazios:** facilita ver janelas livres, mas polui e alonga a rolagem em 7 dias.

## Decisões definidas
- **Horizonte:** seletor segmentado (`3 dias` / `7 dias`) usando `.segmented` e `.segmented-btn`, com padrão inicial em **7 dias** e persistência em `localStorage` (`lp_agenda_home_upcoming_days`).
- **Conteúdo:** mesmos critérios da Agenda de hoje (`events` pela data + `items` com `reminderEnabled && reminderAt` na data), ordenados com eventos de dia inteiro primeiro e depois por horário.
- **Cabeçalho de cada dia:** `Amanhã · <DiaSem>, <DD> <Mês>` para `+1` dia e `<DiaSem>, <DD> <Mês>` para os demais, ocultando dias sem itens.
- **Estado vazio:** mensagem discreta no bloco quando não houver eventos ou lembretes nos próximos `N` dias.

## A critério da implementação
- Extração de helper puro para montar/agrupar entradas por data e formatar rótulo de dia em `HomeView.tsx` (ou `dates.ts` se reutilizável).
- Acessibilidade do controle segmentado (`role="group"` / `aria-label` e `aria-pressed` nos botões).
