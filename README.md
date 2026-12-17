# Komuro Project (KP)

Planejamento de projetos em gráfico de Gantt, gratuito, direto no navegador: <https://project.komuro.com.br>

- Sem cadastro e sem servidor: o projeto fica só no seu computador.
- Tarefas com duração em dias úteis, marcos (duração 0) e dependências ("começa depois de").
- Grupos ("Novo grupo") só reúnem tarefas: o início e o fim são calculados pelo que está dentro. No `.json` são tarefas com `"group": true`; no XML do MS Project saem como tarefas de resumo.
- Sábados e domingos não contam; feriados são configuráveis e ficam gravados no arquivo do projeto.
- Salvamento automático no navegador a cada X segundos (configurável) e, no Chrome/Edge, também no próprio arquivo aberto.
- "Salvar" gera um arquivo `.json`; "Abrir" carrega esse arquivo de volta.
- Cada tarefa pode ter um responsável ("Atribuído para"); os nomes já usados no projeto aparecem como sugestão.
- "Importar Excel" lê um `.xlsx` com uma tarefa por linha (colunas `id`, `Grupo`, `Tarefa`, `Atribuído para`, `Progresso`, `Início`, `Dias`, `idLink`; só `Tarefa` é obrigatória; sem `Início`, a tarefa começa na data da importação). Qualquer erro cancela a importação inteira.
- "Exportar para MS Project (.xml)" gera um arquivo MSPDI com tarefas, datas, progresso, predecessoras, grupos, marcos, responsáveis e o calendário (fins de semana e feriados). É só exportação: o site reabre apenas o `.json`.
- Edição direto na linha: clique em Atribuído para, Início, Dias ou % para alterar sem abrir a tarefa.
- Dashboard com o resumo para o gerente do projeto: progresso realizado e planejado, prazo, tarefas atrasadas, próximas tarefas, marcos, grupos e pessoas.
- Exportação em HTML: um único arquivo, com o dashboard e o Gantt, que abre em qualquer navegador sem precisar do site.
- Tema claro e escuro, e uma tela de configurações (engrenagem) para a aparência: largura dos dias, linhas compactas, colunas visíveis, setas de ligação e mais. As preferências ficam guardadas no navegador.

## Desenvolvimento

```bash
npm install
npm run dev
```

```bash
npm test
```

```bash
npm run build
```

Feito com React, Vite, Tailwind e o Gantt do [ReUI](https://reui.io). A lógica de dias úteis está em `src/lib/schedule.ts`.

## Licença

MIT
