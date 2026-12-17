# Ajustes de modal, checklists, comentários e toasts — Plano

> Para executar: usar `executing-plans` (execução inline na `main`, sem worktree, conforme pedido).

**Objetivo:** aplicar quatro ajustes de interface sem alterar dados existentes.

**Abordagem:** remover o progresso duplicado do cabeçalho, ocultar o autor "Você", encurtar o toast comum para 2s e permitir Markdown nos itens de checklist com renderização inline.

## Tarefas

- [x] 1. Adicionar testes para renderização inline de Markdown, visibilidade de autor e tempo do toast; rodar e ver falhar.
- [x] 2. Remover a pílula de progresso do cabeçalho do modal de projeto e estilos órfãos.
- [x] 3. Remover a exibição do autor de todos os comentários, mantendo horário e ações.
- [x] 4. Alterar o tempo de sumiço automático de toasts comuns para 2000ms.
- [x] 5. Habilitar atalhos de formatação Markdown na edição de itens de checklist e renderizar a formatação inline.
- [x] 6. Rodar suíte de testes, typecheck e build; revisar diff final.
