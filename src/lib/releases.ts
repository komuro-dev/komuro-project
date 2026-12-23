// What each publication brought, newest first: the "Novidades" window shows this list.
// Written for the people who use KP, in Portuguese; the other languages are in src/lib/locales.
// A new publication goes at the top, with its texts added to every locale (the i18n test fails otherwise).
// Every new feature and every fix adds its line here in the same change, never later.
export interface Release {
  /** The day it was published, YYYY-MM-DD. */
  date: string
  features: string[]
  fixes: string[]
}

export const RELEASES: Release[] = [
  {
    date: "2026-12-23",
    features: [
      "A coluna % mostra o progresso de cada grupo, calculado pelas tarefas de dentro.",
      "No Dashboard, cada grupo abre para mostrar os subgrupos e as tarefas de dentro.",
      "Janela “Novidades”: o sino no canto mostra o que mudou em cada publicação e avisa quando há algo novo.",
      "Botão direito em uma linha, em uma barra ou em uma seta abre um menu com as ações.",
      "Seleção de várias linhas (Ctrl+clique, Shift+clique ou a caixinha) para agir em lote: atribuir, mover, agrupar, adiar, colorir, duplicar e excluir.",
      "Inativa: uma tarefa, um grupo ou um subgrupo pode ficar na lista sem contar no plano (tecla I). Vai para o MS Project como tarefa inativa.",
      "Novo seletor de cores, com cinco cores prontas e a opção de escolher outra.",
      "Cada filtro tem um “x” para limpar com um clique.",
      "O KP lembra a largura do painel da lista entre uma visita e outra.",
      "Os projetos abrem com os grupos fechados: arquivos grandes ficam bem mais leves.",
    ],
    fixes: [
      "Em uma coluna muito estreita, as datas e os números não passam mais por cima da coluna ao lado.",
    ],
  },
  {
    date: "2026-12-19",
    features: [
      "Dias de atraso: a tarefa atrasada estica até hoje, aparece em vermelho e empurra as seguintes.",
      "Folgas por pessoa e folgas de vários dias seguidos.",
      "Vários projetos no mesmo arquivo, em abas, com um Dashboard do arquivo inteiro.",
      "Linha de base: guarde o plano de hoje e veja depois o quanto ele mudou.",
      "O relatório HTML ficou interativo, somente leitura e congelado na data de exportação.",
      "“Abrir” também aceita um relatório HTML exportado pelo KP.",
    ],
    fixes: [
      "Revisão de segurança: arquivos feitos para travar a página agora são recusados.",
      "Projetos muito atrasados ficaram mais rápidos de calcular.",
    ],
  },
  {
    date: "2026-12-18",
    features: [
      "Ligue tarefas arrastando o ponto no fim da barra; clique em uma seta e apague com Delete.",
      "Janela “Usar com IA”, com um prompt pronto para copiar.",
      "Exportação para Excel, com o Gantt e as fórmulas.",
      "Filtros sob as colunas da lista.",
      "Duplicar uma tarefa ou um grupo inteiro.",
      "Adicionar várias tarefas de uma vez, com >> para grupo e >>> para tarefa dentro dele.",
      "Chave “É um marco” na janela de tarefa.",
      "Datas digitadas com o dia primeiro, com ou sem barras.",
    ],
    fixes: [
      "A planilha exportada abre no Excel sem aviso de reparo.",
      "Datas digitadas não são mais lidas como mês/dia em navegadores em inglês.",
    ],
  },
  {
    date: "2026-12-17",
    features: [
      "Lançamento do KP: Gantt com tarefas, grupos, marcos e dependências, contando só dias úteis e os feriados que você cadastrar.",
      "Salvamento automático no navegador e arquivo .json para abrir de novo.",
      "Importação de planilha do Excel e campo “Atribuído para”.",
      "Exportação para MS Project e relatório em HTML.",
      "Dashboard com progresso, prazo, atrasos e pessoas.",
      "Edição direto na linha, colunas redimensionáveis e botões para abrir e fechar todos os grupos.",
      "Configurações de aparência, tema escuro e interface em cinco idiomas.",
    ],
    fixes: [
      "A janela de tarefa não estoura mais com nomes compridos.",
      "A lista de “Atribuído para” na linha mostra todas as pessoas.",
    ],
  },
]
