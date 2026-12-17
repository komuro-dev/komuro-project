# Komuro Project (KP)

Planejamento de projetos em gráfico de Gantt, gratuito, direto no navegador: <https://project.komuro.com.br>

- Sem cadastro e sem servidor: o projeto fica só no seu computador.
- Tarefas com duração em dias úteis, grupos, marcos (duração 0) e dependências ("começa depois de").
- Sábados e domingos não contam; feriados são configuráveis e ficam gravados no arquivo do projeto.
- Salvamento automático no navegador a cada X segundos (configurável) e, no Chrome/Edge, também no próprio arquivo aberto.
- "Salvar" gera um arquivo `.json`; "Abrir" carrega esse arquivo de volta.
- "Exportar para MS Project (.xml)" gera um arquivo MSPDI com tarefas, datas, progresso, predecessoras, grupos, marcos e o calendário (fins de semana e feriados). É só exportação: o site reabre apenas o `.json`.
- Tema claro e escuro.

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
