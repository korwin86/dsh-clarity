# dsh-clarity

An understanding-gate plugin for DeepSeek Harness: a “circuit breaker” before the work
begins. The assistant first restates the task in its own words and asks “Did I get it
right?”, and only after your explicit yes gets access to tools that change files, run
commands, or spawn subagents.

![Clarity waiting for confirmation](docs/preview-unconfirmed.png)
![Clarity confirmed](docs/preview-confirmed.png)

[English](#english) · [Русский](#русский)

## English

### Why

Long tasks often go off track because of a single misunderstood word. Clarity forces the
understanding to be fixed before the first change in the project: it is cheaper to fix a
summary than to roll back half an hour of work.

### Install

- **Web UI / Desktop:** open **Plugins** → **Add plugin** and point to the `dsh-clarity`
  folder (clone or download this repository), or enter the exact package name
  `dsh-clarity` once the package is published.
- **Through your agent:** the `plugin_manager` tool installs a bundle from its directory
  (`install_bundle`).
- **CLI:** `dsh plugin --profile <profile> <pnpm args>` forwards pnpm into the profile
  directory, e.g. `dsh plugin --profile default add github:korwin86/dsh-clarity`.

### How it looks

The composer shows a mode switch and a red/green confirmation toggle:

- **Clarity: ON / OFF** — the mode is enabled for this chat.
- **Red toggle “Not confirmed”** — the assistant sees only reading and search. Writing,
  the terminal, and subagents are blocked.
- **Green toggle “Confirmed”** — the understanding is fixed, work proceeds as usual.
- Clicking the toggle confirms understanding manually or revokes the confirmation so a
  new task can be agreed on.

The mode switch and the confirmation are stored separately for each chat and survive an
application restart.

### Tools before confirmation (run_code / PTC)

Until confirmation the allowed-tool list is read-only by default. In code-mode sessions
the plugin also parses `run_code` programs and applies the same gate to mutating calls
inside them.

### Subagents

By default Clarity is **not** applied to subagents: a delegated agent cannot get the
confirmation from the user by itself and risks getting stuck. If needed, enable
“Apply to subagents” in the plugin settings.

### Settings

- **Enable in new sessions** (`defaultEnabled`) — the default value for new chats.
- **Apply to subagents** (`applyToSubagents`) — whether to extend the mode to delegated
  tasks.
- **Wake the assistant after confirmation** (`continueOnApprove`) — start work right
  after the toggle click, without waiting for a new message.
- **Allowed tools list** (`allowList`) — by default `read`, `glob`, `grep`,
  `web_search`, `web_fetch`, `ask_user_question`.

### Commands

- `/clarity-toggle` — enable or disable the mode in the current chat.
- `/clarity-approve` — confirm understanding (same as the green toggle or the
  `confirm_understanding` tool).
- `/clarity-reset` — revoke the confirmation and return to the waiting state.

### confirm_understanding

The assistant calls this tool to fix its restatement of the task. Nothing mutates until
you confirm: via the toggle, `/clarity-approve`, or your answer in the chat.

## Русский

### Зачем

Длинные задачи часто уезжают не туда из-за одного неверно понятого слова. Clarity
заставляет зафиксировать понимание до первого изменения в проекте: дешевле поправить
резюме, чем откатывать полчаса работы.

### Установка

- **Web UI / Desktop:** откройте **Plugins** → **Add plugin** и укажите папку
  `dsh-clarity` (клон или архив этого репозитория), либо точное имя пакета `dsh-clarity`,
  когда пакет опубликован.
- **Через ассистента:** инструмент `plugin_manager` ставит бандл из его каталога
  (`install_bundle`).
- **CLI:** `dsh plugin --profile <профиль> <аргументы pnpm>` форвардит pnpm в каталог
  профиля, например `dsh plugin --profile default add github:korwin86/dsh-clarity`.

### Как выглядит

В поле ввода появляется переключатель режима и красный/зелёный тумблер подтверждения:

- **Clarity: ВКЛ / ВЫКЛ** — режим включён в этом чате.
- **Красный тумблер «Не подтверждено»** — ассистент видит только чтение и поиск. Запись,
  терминал и субагенты заблокированы.
- **Зелёный тумблер «Подтверждено»** — понимание зафиксировано, работа идёт как обычно.
- Нажатие на тумблер подтверждает понимание вручную или снимает подтверждение, чтобы
  согласовать новую задачу.

Переключатель режима и подтверждение хранятся отдельно для каждого чата и переживают
перезапуск приложения.

### Инструменты до подтверждения (run_code / PTC)

До подтверждения список разрешённых инструментов по умолчанию только для чтения. В
сессиях code-mode плагин также парсит программы `run_code` и накладывает тот же гейт на
мутирующие вызовы внутри них.

### Субагенты

По умолчанию Clarity **не** применяется к субагентам: делегированный агент не может сам
получить подтверждение от пользователя и рискует застрять. Если нужно, включите
«Применять к субагентам» в настройках плагина.

### Настройки

- **Включать в новых сессиях** (`defaultEnabled`) — значение по умолчанию для новых чатов.
- **Применять к субагентам** (`applyToSubagents`) — распространять ли режим на
  делегированные задачи.
- **Будить ассистента после подтверждения** (`continueOnApprove`) — сразу начинать работу
  после нажатия на тумблер, не дожидаясь нового сообщения.
- **Список разрешённых инструментов** (`allowList`) — по умолчанию `read`, `glob`, `grep`,
  `web_search`, `web_fetch`, `ask_user_question`.

### Команды

- `/clarity-toggle` — включить или выключить режим в текущем чате.
- `/clarity-approve` — подтвердить понимание (то же, что зелёный тумблер или инструмент
  `confirm_understanding`).
- `/clarity-reset` — снять подтверждение и вернуться в режим ожидания.

### confirm_understanding

Ассистент вызывает этот инструмент, чтобы зафиксировать свой пересказ задачи. Ничего не
меняется, пока вы не подтвердите: тумблером, `/clarity-approve` или ответом в чате.