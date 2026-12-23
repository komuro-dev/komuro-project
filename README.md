# KP

**Planejamento de projetos em gráfico de Gantt, gratuito, direto no navegador.**
Sem cadastro, sem servidor e sem instalar nada: <https://project.komuro.com.br>

*KP (Komuro Project) is a free, open-source Gantt planner that runs entirely in the browser. The interface is available in Portuguese, English, Spanish, Japanese and Chinese.*

![Gantt do KP](docs/gantt.png)

## Por que existe

Nem toda empresa oferece o MS Project, e o cronograma acaba virando uma planilha difícil de manter. O KP faz o essencial de um cronograma de verdade (dias úteis, dependências, grupos, marcos, responsáveis) e cabe em uma página que qualquer pessoa pode abrir.

E se mesmo assim você não se sentir seguro e quiser continuar no Excel, tudo bem, a gente não julga: o KP exporta o cronograma como um Gantt em planilha, com fórmulas e tudo, para você seguir trabalhando por lá. 😄

## O que ele faz

**Cronograma**
- Tarefas com duração em dias úteis, progresso, cor e responsável.
- Dependências "começa depois de": mover uma tarefa reagenda as seguintes. Para ligar duas tarefas, arraste o ponto no fim de uma barra até a outra. Para desfazer, clique na seta e aperte Delete.
- Grupos que só reúnem tarefas; o início, o fim e o % concluído são calculados pelo que está dentro (tarefas mais longas pesam mais). Ao abrir um projeto, os grupos vêm fechados; abra só o que for usar.
- Marcos (tarefas de duração 0).
- Sábados e domingos nunca contam; feriados são cadastrados por projeto.
- **Folgas por pessoa:** um dia sem trabalho pode valer só para uma pessoa (férias, licença); ele é pulado apenas nas tarefas atribuídas a ela. Para vários dias seguidos (férias, licença), basta informar o primeiro e o último dia.
- **Linha de base:** guarde o plano de hoje e acompanhe o que mudou. O plano guardado aparece atrás das barras, a coluna "Desvio" mostra quantos dias úteis o fim de cada tarefa andou, e o dashboard compara o fim do projeto.
- **Vários projetos em um arquivo:** cada projeto é uma aba, e todos ficam no mesmo `.json`, com os mesmos feriados e folgas. Arquivos antigos, de um projeto só, continuam abrindo. O dashboard mostra o arquivo inteiro, dividido por projeto, ou um projeto por vez.
- Arrastar e redimensionar barras, reordenar linhas e editar direto na lista (Atribuído para, Início, Dias e %).

**Dashboard**

![Dashboard do KP](docs/dashboard.png)

- Progresso realizado contra o planejado até hoje.
- Prazo, dias úteis decorridos e restantes.
- Resumo por grupo e por pessoa. Cada grupo abre para mostrar os subgrupos e as tarefas de dentro.

**Novidades**
- O sino no canto do cabeçalho abre a linha do tempo das publicações, separada em novas funções e correções. Funções novas saem uma vez por semana; correções, assim que ficam prontas. Um ponto vermelho e o sino balançando avisam quando há publicação que você ainda não viu.
- Resumo por grupo e por pessoa.

**Arquivos**
- **Salvar / Abrir:** o projeto é um arquivo `.json` que fica no seu computador. "Abrir" também aceita um relatório HTML exportado pelo KP: o projeto que vai dentro dele abre como uma cópia, para editar e salvar como `.json`.
- **Duplicar:** copia uma tarefa, ou um grupo com tudo o que está dentro, mantendo as ligações entre as cópias.
- **Inativa:** uma tarefa, um grupo ou um subgrupo pode ficar na lista sem contar no plano: não gera atraso, não empurra as seguintes e fica fora dos números do grupo e do Dashboard. Em um grupo, vale para tudo o que está dentro. Vai para o MS Project como tarefa inativa.
- **Botão direito:** menu na linha, na barra e na seta de ligação, com as ações mais usadas (concluir, virar marco ou tarefa, atribuir, mover de grupo, cor, deslocar datas, duplicar, excluir).
- **Várias linhas de uma vez:** Ctrl+clique soma, Shift+clique pega o intervalo. Com a seleção dá para concluir, atribuir, mover, criar um grupo com ela, mudar a cor, deslocar as datas em dias úteis, duplicar e excluir.
- **Várias tarefas de uma vez:** na janela de nova tarefa, um botão abre uma caixa para digitar ou colar um nome por linha; cada linha vira uma tarefa. Começar a linha com `>>` abre um grupo e com `>>>` põe a tarefa dentro dele.
- **Dias de atraso:** a tarefa que passa do fim planejado sem chegar a 100% ganha dias de atraso, calculados a cada abertura. A barra mostra o atraso em vermelho, o grupo soma, e as tarefas seguintes são empurradas. Ao concluir, o número fica como registro.
- **Filtros na lista:** um campo sob cada coluna (tarefa, pessoa, início, fim, dias e %) para achar o que interessa em projetos grandes. O filtro de nome pode procurar em tudo, só nos grupos ou só nas tarefas.
- **Datas digitadas dia primeiro:** `7`, `07/03` ou `07/03/26`, com ou sem barras (`0703`, `070326`, `07032026`); o que faltar vem da data de hoje.
- **Exportar para Excel:** um `.xlsx` no formato do Gantt em planilha, com as barras desenhadas por formatação condicional e as datas como fórmulas (`WORKDAY` sobre a aba de feriados, seguindo as predecessoras). Mudar um início, uma duração ou um feriado no Excel recalcula o resto.
- **Importar Excel:** um `.xlsx` com uma tarefa por linha (colunas `id`, `Grupo`, `Tarefa`, `Atribuído para`, `Progresso`, `Início`, `Dias`, `idLink`; só `Tarefa` é obrigatória). Os títulos valem em qualquer um dos cinco idiomas, por exemplo `Task`, `Tarea`, `タスク` ou `任务`.
- **Usar com IA:** um prompt pronto para colar no ChatGPT, Claude ou Gemini junto com o seu `.json`; o arquivo que a IA devolve é importado de volta ([detalhes](#usar-com-ia)).
- **Exportar → HTML - Report:** um único arquivo que abre em qualquer navegador, sem internet e sem o site: é o próprio KP em modo somente leitura, congelado na data da exportação (a data fica em destaque no topo), com o dashboard, o Gantt, os filtros, o zoom e os grupos, mas sem nada que altere o projeto. Bom para mandar a quem não usa o KP.
- **Exportar → MS Project:** XML no formato MSPDI, com tarefas, datas, predecessoras, grupos, marcos, responsáveis e calendário.

**Conforto**
- Salvamento automático a cada X segundos (configurável), para não perder o trabalho se a página ou a internet caírem.
- Tema claro e escuro, largura dos dias, linhas compactas e colunas visíveis.
- Cinco idiomas, escolhidos nas configurações: Português (Brasil), English, Español, 日本語 e 中文. Na primeira visita o KP segue o idioma do navegador.

## Usar com IA

O botão **Usar com IA** mostra um prompt fixo para você colar no ChatGPT, no Claude ou no Gemini, junto com o `.json` que você mesmo salvou com "Salvar". Depois é só trazer de volta o `.json` que a IA devolveu.

- O KP não envia nada para nenhuma IA e não gera arquivo para ela: quem copia o prompt e anexa o arquivo é você.
- O prompt é só instrução, igual para todo mundo, e nunca contém dados do projeto.
- O arquivo devolvido passa pela mesma validação do "Abrir"; se for inválido, nada muda no projeto.
- Não envie para a IA arquivos de origem desconhecida.

Este é o texto exato que o site mostra em português (as versões em inglês, espanhol, japonês e chinês estão em [`src/lib/ai-prompt.ts`](src/lib/ai-prompt.ts)):

```text
Você vai editar um projeto do KP (Komuro Project), um planejador de cronogramas em Gantt. O projeto é o arquivo .json que anexei a esta conversa. Faça nele as alterações que eu pedir nesta conversa e devolva o projeto completo.

Formato do arquivo (os valores abaixo são só um exemplo do formato, não são o meu projeto):

{
  "app": "komuro-project",
  "version": 2,
  "projects": [
    {
      "name": "Nome do projeto",
      "tasks": [
        { "id": "1", "name": "Um grupo", "start": "2026-01-05", "duration": 0, "progress": 0, "deps": [], "group": true },
        { "id": "2", "name": "Uma tarefa", "start": "2026-01-05", "duration": 5, "progress": 40, "deps": [], "parentId": "1", "assignee": "Ana", "color": "#3b82f6" },
        { "id": "3", "name": "Um marco", "start": "2026-01-05", "duration": 0, "progress": 0, "deps": ["2"], "parentId": "1" }
      ]
    }
  ],
  "holidays": [
    { "date": "2026-01-01", "name": "Um feriado" }
  ]
}

O arquivo pode ter vários projetos em "projects" (cada um é uma aba do KP), cada um com "name" e "tasks". Os ids e os "deps" valem só dentro do mesmo projeto, e os feriados valem para todos. Devolva todos os projetos, mesmo os que não mudaram. Um projeto pode ter também "baseline", a linha de base guardada pelo KP: devolva esse campo exatamente como veio.

Campos de cada item de "tasks":
- "id": texto único que identifica o item. Mantenha os ids que já existem; para itens novos, crie ids que ainda não estejam em uso.
- "name": nome da tarefa, do marco ou do grupo.
- "start": data mais cedo em que a tarefa pode começar, no formato AAAA-MM-DD. Obrigatório em todos os itens, inclusive nos grupos.
- "duration": duração em dias úteis, número inteiro de 0 a 10000. Duração 0 é um marco.
- "progress": percentual concluído, número inteiro de 0 a 100.
- "inactive": opcional. true deixa a tarefa na lista mas fora do plano: não conta atraso, não empurra as seguintes e não entra nos números do grupo e do dashboard. Em um grupo, vale para tudo o que está dentro. Mantenha como veio; só mude se for pedido.
- "delay": opcional. Dias úteis de atraso além do fim planejado, número inteiro de 0 a 10000. O KP recalcula esse valor sozinho enquanto a tarefa não está em 100%; mantenha o que já estiver no arquivo e não invente valores.
- "deps": lista de ids das tarefas que precisam terminar antes desta começar (ligação término-a-início). Use [] quando não houver.
- "parentId": opcional. Id do grupo em que o item fica. Só um grupo pode ser "parentId".
- "assignee": opcional. Nome da pessoa responsável.
- "color": opcional. Cor da barra no formato #rrggbb.
- "group": opcional. Use true para um grupo. O grupo só reúne tarefas: o início e o fim dele são calculados pelo que está dentro, ele não tem "deps" e não pode aparecer nos "deps" de outra tarefa.

Regras do calendário:
- Sábados e domingos nunca contam como dias úteis.
- "holidays" lista os feriados, que também não contam. Cada um tem "date" (AAAA-MM-DD) e "name", e pode ter "person" (o mesmo nome usado em "assignee"): aí é uma folga só dessa pessoa, pulada apenas nas tarefas dela. Pode ter também "until" (AAAA-MM-DD), o último dia quando o feriado ou a folga dura vários dias seguidos.
- O KP calcula sozinho as datas reais de início e de fim a partir de "start", "duration", "deps" e do calendário. Não inclua datas de fim.

Como responder:
- Devolva o projeto completo, com todas as tarefas e todos os feriados, e não só o que mudou.
- Devolva como um arquivo .json válido, de preferência como arquivo para baixar; se não for possível, em um único bloco de código contendo apenas o JSON.
- Mantenha "app" e "version" exatamente como estão.
- Não invente campos que não estão descritos aqui e não mude o formato.
- Não crie dependências em ciclo (A depende de B e B depende de A).
- Se o meu pedido não estiver claro, pergunte antes de alterar.
```

## Privacidade

O KP não tem servidor, banco de dados, login nem rastreamento. Nada do que você digita sai do seu navegador:

- o projeto vive na memória da página e no arquivo `.json` que você salva;
- o salvamento automático usa o armazenamento do próprio navegador (`localStorage`) e, no Chrome e no Edge, também o arquivo aberto;
- as preferências de aparência ficam no navegador, não no arquivo.

## Segurança

- **Arquivos são tratados como não confiáveis.** Todo `.json`, relatório `.html` ou planilha que você abre passa por validação: datas fora de 1900 a 2200, mais de 5 mil tarefas ou estruturas feitas para travar a página são recusadas.
- **Nada do arquivo vira código.** Nomes de tarefas, pessoas e feriados são sempre exibidos como texto, no site e nas exportações.
- **O site só executa os próprios arquivos** (Content-Security-Policy em `vercel.json`) e não pode ser embutido em outra página.
- **O relatório HTML é fechado:** só roda os scripts com que foi exportado e não consegue acessar a rede.

Achou uma falha? Abra uma issue no repositório.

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
| `index.html`, `public/robots.txt`, `public/sitemap.xml`, `public/og.png` | O que buscadores e prévias de link leem (troque o domínio se publicar o seu) |
| `src/lib/import-excel.ts` | Importação da planilha |
| `src/lib/releases.ts` | Histórico de publicações mostrado em "Novidades" |
| `src/lib/excel-export.ts` | Exportação para Excel, com fórmulas |
| `src/lib/filter.ts` | Filtros da lista e leitura das datas digitadas |
| `src/lib/ai-prompt.ts` e `src/components/ai-dialog.tsx` | Usar com IA: o prompt fixo e a janela |
| `src/lib/mspdi.ts` | Exportação para MS Project |
| `src/lib/dashboard.ts` | Números do dashboard |
| `src/lib/i18n.ts` e `src/lib/locales/` | Idiomas: o texto em português é a chave; cada arquivo traduz para um idioma |
| `src/lib/report.ts` | Relatório HTML (o app em um arquivo só, somente leitura) |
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
