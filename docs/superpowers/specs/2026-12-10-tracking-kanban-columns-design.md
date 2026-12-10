# Acompanhamento: Colunas dinâmicas do Kanban

## Objetivo
Permitir ver o planejamento atual e futuro ao lado do Calendário (e das demais telas) pelo painel lateral **Acompanhamento**, exibindo blocos dinâmicos correspondentes às colunas do Kanban escolhidas pelo usuário — sem depender de nomes fixos de coluna e sem misturar tarefas que não pertencem à coluna.

## Escopo e não-escopo
- **Inclui:**
  - Campo `showInTracking` em `KanbanColumn` persistido no Cloudflare D1 (migration `0006_kanban_column_tracking.sql`), no seed e no modo local.
  - Seletor rápido de colunas acompanhadas (popover com checkboxes) no cabeçalho do painel **Acompanhamento**.
  - Opção "Mostrar no Acompanhamento" ao criar ou editar uma coluna no **Quadro Kanban**.
  - Renderização de um bloco por coluna acompanhada (na ordem do quadro, usando o nome e a cor da coluna) no `RightFocusPanel` (desktop e drawer mobile) e no `MobileHomeTrackingBlock` da Home.
  - Filtragem estrita: cada bloco de coluna mostra apenas itens **não concluídos**, **não atrasados** e pertencentes àquela coluna.
- **Não inclui:** barra lateral separada exclusiva para o Calendário, reordenação de blocos independente da ordem do Kanban ou mudança na regra de **Atrasadas**.
- **Anti-objetivo:** depender de comparação por texto no nome da coluna (ex.: *"andamento"*, *"revis"*) ou puxar projetos/lembretes soltos fora da coluna para dentro dos blocos de coluna.

## Abordagens consideradas
1. **Colunas acompanhadas salvas no D1 (`kanban_columns.show_in_tracking`) — escolhida:** sincroniza entre computador e celular, acompanha renomeações automaticamente e permite alternar tanto pelo painel **Acompanhamento** quanto ao editar a coluna no Kanban. Exige aplicar uma migration simples no D1.
2. **Preferência local em `localStorage`:** dispensa migration no banco, mas não sincroniza a escolha entre dispositivos.

## Decisões definidas
- **Banco e tipos:**
  - Migration `migrations/0006_kanban_column_tracking.sql` adiciona `show_in_tracking INTEGER NOT NULL DEFAULT 0` em `kanban_columns` e ativa (`1`) para as colunas padrão `col_todo` e `col_doing` (e fallback por nome *"a fazer"* / *"em andamento"* caso tenham outro ID).
  - `KanbanColumn` em `shared/types.ts` ganha `showInTracking: boolean`.
  - Endpoints `POST /api/columns` e `PUT /api/columns/:id` no Worker passam a persistir `show_in_tracking`, e `GET /api/bootstrap` retorna o campo convertido em booleano.
- **Bloco Atrasadas:** permanece fixo no topo do **Acompanhamento**, listando qualquer item vencido (independente da coluna do Kanban).
- **Blocos de coluna:**
  - Cada coluna com `showInTracking === true` vira um bloco no **Acompanhamento**, na ordem de `kanbanColumns`, usando o `name` e `color` da coluna.
  - Cada bloco lista somente itens `!completed && !isOverdue(item) && item.kanbanColumnId === col.id`, ordenados por lembrete mais próximo, depois projetos, depois `kanbanPosition`.
  - Se nenhuma coluna estiver marcada, o painel exibe um estado discreto com botão para escolher colunas.
- **Controles de configuração:**
  - Botão de configuração no cabeçalho do **Acompanhamento** abre um popover com checkboxes para marcar/desmarcar cada coluna do Kanban imediatamente.
  - Modal de criar/editar coluna no Kanban inclui checkbox "Mostrar no Acompanhamento" (desmarcado por padrão ao criar coluna nova).
- **Resumo recolhido e Mobile:** o resumo recolhido do painel desktop e o `MobileHomeTrackingBlock` da Home exibem a contagem de atrasadas e das colunas acompanhadas.

## A critério da implementação
- Ocultar a tag de nome da coluna dentro dos cards que já estão exibidos no bloco da própria coluna (mantendo-a nos cards de **Atrasadas**).
- Acessibilidade e interações do popover (fechamento com `Escape` e clique fora, `aria-expanded`, `aria-label`).
- Preservação do `showInTracking` nas operações de undo/redo de colunas no `WorkspaceContext`.
