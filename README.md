# KP

**Planejamento de projetos em gráfico de Gantt, gratuito, direto no navegador.**
Sem cadastro, sem servidor e sem instalar nada: <https://project.komuro.com.br>

*KP (Komuro Project) is a free, open-source Gantt planner that runs entirely in the browser. The interface is available in Portuguese, English, Spanish, Japanese and Chinese.*

![Gantt do KP](docs/gantt.png)

## Por que existe

Nem toda empresa oferece o MS Project, e o cronograma acaba virando uma planilha difícil de manter. O KP faz o essencial de um cronograma de verdade (dias úteis, dependências, grupos, marcos, responsáveis) e cabe em uma página que qualquer pessoa pode abrir.

## O que ele faz

**Cronograma**
- Tarefas com duração em dias úteis, progresso, cor e responsável.
- Dependências "começa depois de": mover uma tarefa reagenda as seguintes. Para ligar duas tarefas, arraste o ponto no fim de uma barra até a outra. Para desfazer, clique na seta e aperte Delete.
- Grupos que só reúnem tarefas; o início e o fim são calculados pelo que está dentro.
- Marcos (tarefas de duração 0).
- Sábados e domingos nunca contam; feriados são cadastrados por projeto.
- Arrastar e redimensionar barras, reordenar linhas e editar direto na lista (Atribuído para, Início, Dias e %).

**Dashboard**

![Dashboard do KP](docs/dashboard.png)

- Progresso realizado contra o planejado até hoje.
- Prazo, dias úteis decorridos e restantes.
- Tarefas atrasadas, as que começam nos próximos 14 dias e os marcos.
- Resumo por grupo e por pessoa.

**Arquivos**
- **Salvar / Abrir:** o projeto é um arquivo `.json` que fica no seu computador.
- **Importar Excel:** um `.xlsx` com uma tarefa por linha (colunas `id`, `Grupo`, `Tarefa`, `Atribuído para`, `Progresso`, `Início`, `Dias`, `idLink`; só `Tarefa` é obrigatória). Os títulos valem em qualquer um dos cinco idiomas, por exemplo `Task`, `Tarea`, `タスク` ou `任务`.
- **Exportar → HTML - Report:** um único arquivo com o dashboard e o Gantt, que abre em qualquer navegador, sem internet. Bom para mandar a quem não usa o KP.
- **Exportar → MS Project:** XML no formato MSPDI, com tarefas, datas, predecessoras, grupos, marcos, responsáveis e calendário.

**Conforto**
- Salvamento automático a cada X segundos (configurável), para não perder o trabalho se a página ou a internet caírem.
- Tema claro e escuro, largura dos dias, linhas compactas e colunas visíveis.
- Cinco idiomas, escolhidos nas configurações: Português (Brasil), English, Español, 日本語 e 中文. Na primeira visita o KP segue o idioma do navegador.

## Privacidade

O KP não tem servidor, banco de dados, login nem rastreamento. Nada do que você digita sai do seu navegador:

- o projeto vive na memória da página e no arquivo `.json` que você salva;
- o salvamento automático usa o armazenamento do próprio navegador (`localStorage`) e, no Chrome e no Edge, também o arquivo aberto;
- as preferências de aparência ficam no navegador, não no arquivo.

## Faça o seu

O KP é um site estático. Você pode copiar o repositório, mudar o que quiser e publicar onde preferir, sem custo.

```bash
git clone https://github.com/komuro-dev/komuro-project.git
```

```bash
npm install
```

```bash
npm run dev
```

Para publicar, gere os arquivos e sirva a pasta `dist/` em qualquer hospedagem de site estático (Vercel, Netlify, GitHub Pages, um servidor próprio):

```bash
npm run build
```

Na Vercel basta importar o repositório; ela reconhece o Vite sozinha e não precisa de nenhuma variável de ambiente.

## Por dentro

React, TypeScript, Vite, Tailwind, componentes [shadcn/ui](https://ui.shadcn.com) e o Gantt do [ReUI](https://reui.io).

| Onde | O quê |
|---|---|
| `src/lib/schedule.ts` | Dias úteis, dependências e datas calculadas |
| `src/lib/storage.ts` | Formato do arquivo `.json`, abrir, salvar e salvamento automático |
| `src/lib/import-excel.ts` | Importação da planilha |
| `src/lib/mspdi.ts` | Exportação para MS Project |
| `src/lib/dashboard.ts` | Números do dashboard |
| `src/lib/i18n.ts` e `src/lib/locales/` | Idiomas: o texto em português é a chave; cada arquivo traduz para um idioma |
| `src/components/report.tsx` | Relatório HTML |
| `src/components/reui/gantt/` | Gantt do ReUI, com pequenos ajustes marcados com `KP:` |
| `src/App.tsx` | A tela principal |

Os testes cobrem a lógica em `src/lib`:

```bash
npm test
```

## Contribuir

Sugestões, correções e novas ideias são bem-vindas: abra uma [issue](https://github.com/komuro-dev/komuro-project/issues) ou um pull request. Se a mudança mexe em datas ou em algum formato de arquivo, inclua um teste.

## Licença

[MIT](LICENSE). Use, copie, modifique e distribua à vontade, inclusive para fazer o seu próprio.
