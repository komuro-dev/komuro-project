import type { Language } from './i18n'

// Fixed instructions the person pastes into an AI chat next to their own saved .json.
// Static on purpose: nothing from the open project ever goes into this text.
// The pt-BR text is repeated in README.md (a test keeps the two equal).
export const AI_PROMPTS: Record<Language, string> = {
  "pt-BR": `Você vai editar um projeto do KP (Komuro Project), um planejador de cronogramas em Gantt. O projeto é o arquivo .json que anexei a esta conversa. Faça nele as alterações que eu pedir nesta conversa e devolva o projeto completo.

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
- Se o meu pedido não estiver claro, pergunte antes de alterar.`,
  en: `You are going to edit a project from KP (Komuro Project), a Gantt schedule planner. The project is the .json file I attached to this conversation. Make the changes I ask for in this conversation and return the complete project.

File format (the values below are only an example of the format, they are not my project):

{
  "app": "komuro-project",
  "version": 2,
  "projects": [
    {
      "name": "Project name",
      "tasks": [
        { "id": "1", "name": "A group", "start": "2026-01-05", "duration": 0, "progress": 0, "deps": [], "group": true },
        { "id": "2", "name": "A task", "start": "2026-01-05", "duration": 5, "progress": 40, "deps": [], "parentId": "1", "assignee": "Ana", "color": "#3b82f6" },
        { "id": "3", "name": "A milestone", "start": "2026-01-05", "duration": 0, "progress": 0, "deps": ["2"], "parentId": "1" }
      ]
    }
  ],
  "holidays": [
    { "date": "2026-01-01", "name": "A holiday" }
  ]
}

The file may hold several projects in "projects" (each one is a tab in KP), each with "name" and "tasks". Ids and "deps" only count inside the same project, and the holidays apply to all of them. Return every project, even the ones that did not change. A project may also have "baseline", the baseline kept by KP: return that field exactly as it came.

Fields of each item in "tasks":
- "id": unique text that identifies the item. Keep the ids that already exist; for new items, create ids that are not in use yet.
- "name": name of the task, milestone or group.
- "start": earliest date the task may start, in YYYY-MM-DD format. Required in every item, groups included.
- "duration": duration in working days, a whole number from 0 to 10000. Duration 0 is a milestone.
- "progress": percent complete, a whole number from 0 to 100.
- "inactive": optional. true keeps the task in the list but out of the plan: it is never late, pushes nothing after it and is left out of the numbers of its group and of the dashboard. On a group it covers everything inside. Keep it as it came; change it only when asked.
- "delay": optional. Working days of delay past the planned end, a whole number from 0 to 10000. KP recalculates it by itself while the task is below 100%; keep what is already in the file and do not make up values.
- "deps": list of the ids of the tasks that must finish before this one starts (finish-to-start link). Use [] when there are none.
- "parentId": optional. Id of the group the item is in. Only a group can be a "parentId".
- "assignee": optional. Name of the person responsible.
- "color": optional. Bar color in #rrggbb format.
- "group": optional. Use true for a group. A group only gathers tasks: its start and end are calculated from what is inside it, it has no "deps" and it cannot appear in the "deps" of another task.

Calendar rules:
- Saturdays and Sundays never count as working days.
- "holidays" lists the holidays, which do not count either. Each one has "date" (YYYY-MM-DD) and "name", and may have "person" (the same name used in "assignee"): then it is that person's day off only, skipped just in their tasks. It may also have "until" (YYYY-MM-DD), the last day when the holiday or day off lasts several days in a row.
- KP calculates the real start and end dates by itself from "start", "duration", "deps" and the calendar. Do not include end dates.

How to answer:
- Return the complete project, with every task and every holiday, not only what changed.
- Return it as a valid .json file, preferably as a file to download; if that is not possible, in a single code block containing only the JSON.
- Keep "app" and "version" exactly as they are.
- Do not invent fields that are not described here and do not change the format.
- Do not create dependencies in a loop (A depends on B and B depends on A).
- If my request is not clear, ask before changing anything.`,
  es: `Vas a editar un proyecto de KP (Komuro Project), un planificador de cronogramas en Gantt. El proyecto es el archivo .json que adjunté a esta conversación. Haz en él los cambios que yo pida en esta conversación y devuelve el proyecto completo.

Formato del archivo (los valores de abajo son solo un ejemplo del formato, no son mi proyecto):

{
  "app": "komuro-project",
  "version": 2,
  "projects": [
    {
      "name": "Nombre del proyecto",
      "tasks": [
        { "id": "1", "name": "Un grupo", "start": "2026-01-05", "duration": 0, "progress": 0, "deps": [], "group": true },
        { "id": "2", "name": "Una tarea", "start": "2026-01-05", "duration": 5, "progress": 40, "deps": [], "parentId": "1", "assignee": "Ana", "color": "#3b82f6" },
        { "id": "3", "name": "Un hito", "start": "2026-01-05", "duration": 0, "progress": 0, "deps": ["2"], "parentId": "1" }
      ]
    }
  ],
  "holidays": [
    { "date": "2026-01-01", "name": "Un festivo" }
  ]
}

El archivo puede tener varios proyectos en "projects" (cada uno es una pestaña de KP), cada uno con "name" y "tasks". Los ids y los "deps" solo valen dentro del mismo proyecto, y los festivos valen para todos. Devuelve todos los proyectos, incluso los que no cambiaron. Un proyecto también puede tener "baseline", la línea base guardada por KP: devuelve ese campo exactamente como vino.

Campos de cada elemento de "tasks":
- "id": texto único que identifica el elemento. Conserva los ids que ya existen; para elementos nuevos, crea ids que todavía no estén en uso.
- "name": nombre de la tarea, del hito o del grupo.
- "start": fecha más temprana en que la tarea puede empezar, en formato AAAA-MM-DD. Obligatorio en todos los elementos, incluidos los grupos.
- "duration": duración en días hábiles, número entero de 0 a 10000. Duración 0 es un hito.
- "progress": porcentaje completado, número entero de 0 a 100.
- "inactive": opcional. true deja la tarea en la lista pero fuera del plan: no cuenta retraso, no empuja las siguientes y no entra en los números del grupo ni del panel. En un grupo, vale para todo lo que contiene. Consérvalo como vino; cámbialo solo si se pide.
- "delay": opcional. Días hábiles de retraso más allá del fin planificado, número entero de 0 a 10000. KP lo recalcula solo mientras la tarea no está al 100%; conserva lo que ya esté en el archivo y no inventes valores.
- "deps": lista de ids de las tareas que deben terminar antes de que esta empiece (vínculo fin-a-inicio). Usa [] cuando no haya ninguna.
- "parentId": opcional. Id del grupo en el que está el elemento. Solo un grupo puede ser "parentId".
- "assignee": opcional. Nombre de la persona responsable.
- "color": opcional. Color de la barra en formato #rrggbb.
- "group": opcional. Usa true para un grupo. El grupo solo reúne tareas: su inicio y su fin se calculan a partir de lo que contiene, no tiene "deps" y no puede aparecer en los "deps" de otra tarea.

Reglas del calendario:
- Los sábados y domingos nunca cuentan como días hábiles.
- "holidays" lista los festivos, que tampoco cuentan. Cada uno tiene "date" (AAAA-MM-DD) y "name", y puede tener "person" (el mismo nombre usado en "assignee"): entonces es un día libre solo de esa persona, que se salta únicamente en sus tareas. También puede tener "until" (AAAA-MM-DD), el último día cuando el festivo o el día libre dura varios días seguidos.
- KP calcula por sí mismo las fechas reales de inicio y de fin a partir de "start", "duration", "deps" y el calendario. No incluyas fechas de fin.

Cómo responder:
- Devuelve el proyecto completo, con todas las tareas y todos los festivos, y no solo lo que cambió.
- Devuélvelo como un archivo .json válido, de preferencia como archivo para descargar; si no es posible, en un único bloque de código que contenga solo el JSON.
- Conserva "app" y "version" exactamente como están.
- No inventes campos que no estén descritos aquí y no cambies el formato.
- No crees dependencias en ciclo (A depende de B y B depende de A).
- Si mi petición no está clara, pregunta antes de modificar.`,
  ja: `これから、ガントチャートの工程管理ツール KP（Komuro Project）のプロジェクトを編集してもらいます。プロジェクトは、この会話に添付した .json ファイルです。この会話で私が依頼する変更を加え、プロジェクト全体を返してください。

ファイルの形式（以下の値は形式の例であり、私のプロジェクトではありません）：

{
  "app": "komuro-project",
  "version": 2,
  "projects": [
    {
      "name": "プロジェクト名",
      "tasks": [
        { "id": "1", "name": "グループ", "start": "2026-01-05", "duration": 0, "progress": 0, "deps": [], "group": true },
        { "id": "2", "name": "タスク", "start": "2026-01-05", "duration": 5, "progress": 40, "deps": [], "parentId": "1", "assignee": "Ana", "color": "#3b82f6" },
        { "id": "3", "name": "マイルストーン", "start": "2026-01-05", "duration": 0, "progress": 0, "deps": ["2"], "parentId": "1" }
      ]
    }
  ],
  "holidays": [
    { "date": "2026-01-01", "name": "祝日" }
  ]
}

ファイルは "projects" に複数のプロジェクト（それぞれが KP のタブ）を持つことができ、各プロジェクトに "name" と "tasks" があります。id と "deps" は同じプロジェクトの中でのみ有効で、祝日はすべてのプロジェクトに適用されます。変更していないプロジェクトも含め、すべてのプロジェクトを返してください。 プロジェクトには KP が保存したベースライン "baseline" がある場合もあります。そのフィールドは受け取ったとおりに返してください。

"tasks" の各項目のフィールド：
- "id"：項目を識別する一意の文字列。既存の id はそのまま残し、新しい項目にはまだ使われていない id を付けてください。
- "name"：タスク、マイルストーン、またはグループの名前。
- "start"：タスクを開始できる最も早い日付。形式は YYYY-MM-DD。グループを含むすべての項目で必須です。
- "duration"：稼働日数。0 から 10000 までの整数。0 はマイルストーンです。
- "progress"：進捗率。0 から 100 までの整数。
- "inactive"：省略可。true のタスクは一覧に残りますが計画の対象外です。遅延として数えず、後続タスクを押さず、グループやダッシュボードの数値にも含まれません。グループに付けると中身すべてに適用されます。元の値をそのまま残し、依頼があったときだけ変更してください
- "delay"：省略可。計画上の終了日を過ぎた遅延の営業日数。0 から 10000 までの整数。タスクが 100% 未満の間は KP が自動で再計算します。ファイルにある値はそのまま残し、値を作り出さないでください。
- "deps"：このタスクの開始前に終了している必要があるタスクの id の一覧（終了→開始の依存関係）。ない場合は [] にします。
- "parentId"：任意。項目が属するグループの id。"parentId" にできるのはグループだけです。
- "assignee"：任意。担当者の名前。
- "color"：任意。バーの色。形式は #rrggbb。
- "group"：任意。グループの場合は true にします。グループはタスクをまとめるだけです。開始日と終了日は中の項目から計算され、"deps" は持たず、他のタスクの "deps" に入れることもできません。

カレンダーのルール：
- 土曜日と日曜日は稼働日に数えません。
- "holidays" は祝日の一覧で、祝日も稼働日に数えません。それぞれ "date"（YYYY-MM-DD）と "name" を持ちます。"person"（"assignee" と同じ名前）がある場合はその人だけの休みで、その人のタスクでのみスキップされます。 祝日や休みが数日続く場合は、最終日を示す "until"（YYYY-MM-DD）を持つこともできます。
- 実際の開始日と終了日は、KP が "start"、"duration"、"deps" とカレンダーから自動で計算します。終了日は含めないでください。

回答の方法：
- 変更した部分だけでなく、すべてのタスクとすべての祝日を含むプロジェクト全体を返してください。
- 有効な .json ファイルとして返してください。できればダウンロードできるファイルで、難しい場合は JSON だけを含む 1 つのコードブロックで返してください。
- "app" と "version" はそのまま変更しないでください。
- ここに書かれていないフィールドを作らず、形式も変えないでください。
- 循環する依存関係（A が B に依存し、B が A に依存する）を作らないでください。
- 依頼の内容がはっきりしない場合は、変更する前に質問してください。`,
  zh: `你将编辑一个 KP（Komuro Project）项目，KP 是一个甘特图进度计划工具。项目就是我附在本次对话中的 .json 文件。请按我在本次对话中的要求修改它，并返回完整的项目。

文件格式（下面的值只是格式示例，不是我的项目）：

{
  "app": "komuro-project",
  "version": 2,
  "projects": [
    {
      "name": "项目名称",
      "tasks": [
        { "id": "1", "name": "一个分组", "start": "2026-01-05", "duration": 0, "progress": 0, "deps": [], "group": true },
        { "id": "2", "name": "一个任务", "start": "2026-01-05", "duration": 5, "progress": 40, "deps": [], "parentId": "1", "assignee": "Ana", "color": "#3b82f6" },
        { "id": "3", "name": "一个里程碑", "start": "2026-01-05", "duration": 0, "progress": 0, "deps": ["2"], "parentId": "1" }
      ]
    }
  ],
  "holidays": [
    { "date": "2026-01-01", "name": "一个节假日" }
  ]
}

文件可以在 "projects" 中包含多个项目（每个项目是 KP 中的一个标签页），每个项目都有 "name" 和 "tasks"。id 和 "deps" 只在同一个项目内有效，节假日对所有项目生效。请返回所有项目，包括没有改动的项目。 项目还可能有 "baseline"，即 KP 保存的基准计划：请原样返回该字段。

"tasks" 中每一项的字段：
- "id"：标识该项的唯一文本。保留已有的 id；新增的项请使用尚未被占用的 id。
- "name"：任务、里程碑或分组的名称。
- "start"：任务最早可以开始的日期，格式为 YYYY-MM-DD。所有项都必须有，包括分组。
- "duration"：工期，以工作日计，0 到 10000 的整数。工期为 0 表示里程碑。
- "progress"：完成百分比，0 到 100 的整数。
- "inactive"：可选。true 表示任务保留在列表中但不计入计划：不计延误，不推后续任务，也不计入分组和仪表盘的数字。用于分组时，对其中所有内容生效。请保持原样，仅在被要求时修改。
- "delay"：可选。超过计划结束日的延误工作日数，0 到 10000 的整数。任务未达到 100% 时由 KP 自动重新计算；请保留文件中已有的值，不要编造。
- "deps"：必须在本任务开始之前完成的任务的 id 列表（完成—开始关系）。没有时写 []。
- "parentId"：可选。该项所属分组的 id。只有分组可以作为 "parentId"。
- "assignee"：可选。负责人的姓名。
- "color"：可选。条形的颜色，格式为 #rrggbb。
- "group"：可选。分组请写 true。分组只用来归集任务：它的开始和结束日期由其中的内容计算得出，它没有 "deps"，也不能出现在其他任务的 "deps" 中。

日历规则：
- 星期六和星期日永远不算工作日。
- "holidays" 列出节假日，节假日同样不算工作日。每一项包含 "date"（YYYY-MM-DD）和 "name"，还可以有 "person"（与 "assignee" 使用的名字相同）：这时它只是该人的休息日，只在该人的任务中跳过。 节假日或休息日连续多天时，还可以有 "until"（YYYY-MM-DD），表示最后一天。
- 实际的开始和结束日期由 KP 根据 "start"、"duration"、"deps" 和日历自动计算。不要写入结束日期。

回答方式：
- 返回完整的项目，包含所有任务和所有节假日，而不是只返回有改动的部分。
- 以有效的 .json 文件返回，最好是可下载的文件；如果做不到，请放在一个只包含 JSON 的代码块中。
- "app" 和 "version" 保持原样。
- 不要添加这里没有说明的字段，也不要改变格式。
- 不要创建循环依赖（A 依赖 B，同时 B 依赖 A）。
- 如果我的要求不清楚，请先提问再修改。`,
}
