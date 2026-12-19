# dsh-clarity

An understanding-gate plugin for DeepSeek Harness: a “circuit breaker” before the work
begins. The assistant first restates the task in its own words and asks “Did I get it
right?”, and only after your explicit yes gets access to tools that change files, run
commands, or spawn subagents.

Плагин для DeepSeek Harness — гейт подтверждения понимания: «автоматический выключатель»
перед началом работы. Ассистент сначала пересказывает задачу своими словами и спрашивает:
«Я всё понял правильно?», и только после твоего явного «да» получает доступ к инструментам,
которые меняют файлы, запускают команды или вызывают субагентов.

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

### Compatibility with billion-context

Until you confirm, Clarity only lets through the tools on the **allow list** (default:
`read`, `glob`, `grep`, `web_search`, `web_fetch`, `ask_user_question`, plus
`confirm_understanding` itself). The billion-context context-management tools —
`compress`, `decompress`, `search_context`, `acp_status`, `acp_cache`,
`acp_read_original_image` — are **not** on that default list, so before confirmation they
are locked like any other tool outside the allow list.

To keep context management available while Clarity waits:

- **One click (recommended):** open **Settings → Clarity**, find the built-in
  **billion-context** group under *Groups*, and press **Add all**. Its six tools are
  merged into the allow list and work before confirmation.
- **Manually:** add each tool name to the allow list in the same card.

After you confirm, the gate lifts and every tool runs regardless of the list. The group is
only a convenience template — the allow list stays the single source of truth for what is
permitted.

### Subagents

By default Clarity is **not** applied to subagents: a delegated agent cannot get the
confirmation from the user by itself and risks getting stuck. If needed, enable
“Apply to subagents” in **Settings → Clarity**.

### Settings

Open **Settings → Clarity** (a sidebar item; the plugin page shows only this README);
changes are saved as soon as you make them.

- **Enable in new sessions** (`defaultEnabled`) — the default value for new chats.
- **Apply to subagents** (`applyToSubagents`) — whether to extend the mode to delegated
  tasks.
- **Wake the assistant after confirmation** (`continueOnApprove`) — start work right
  after the toggle click, without waiting for a new message.
- **Allowed tools list** (`allowList`) — the tools reachable before confirmation; by
  default `read`, `glob`, `grep`, `web_search`, `web_fetch`, `ask_user_question`. Add or
  remove tools by name.
- **Groups** — named templates of tool sets. Two are built in: **Default** (the read-only
  six) and **billion-context** (the six context-management tools). **Add all** merges a
  group's tools into the allow list, **Remove all** takes them back out. You can create,
  rename, and delete your own groups, and add or remove tools inside any group.

**Where the values live.** The settings are part of the plugin configuration in your DSH
profile — not inside the package — so they survive reinstalling or upgrading `dsh-clarity`:
the package files are replaced, the profile configuration is not. Advanced users can edit
the same values directly in the profile configuration (YAML) instead of the UI.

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

### Совместимость с billion-context

Пока вы не подтвердили задачу, Clarity пропускает только инструменты из **списка
разрешённых** (allowList; по умолчанию `read`, `glob`, `grep`, `web_search`, `web_fetch`,
`ask_user_question`, плюс сам `confirm_understanding`). Инструменты контекст-менеджмента
billion-context — `compress`, `decompress`, `search_context`, `acp_status`, `acp_cache`,
`acp_read_original_image` — в этот список по умолчанию **не входят**, поэтому до
подтверждения они блокируются как любой инструмент вне allowList.

Чтобы контекст-менеджмент оставался доступен, пока Clarity ждёт подтверждения:

- **В один клик (рекомендуется):** откройте **Настройки → Clarity**, найдите встроенную
  группу **billion-context** в разделе *Группы* и нажмите **Add all**. её шесть
  инструментов добавятся в allowList и будут работать до подтверждения.
- **Вручную:** допишите каждый инструмент в allowList в той же карточке.

После подтверждения гейт снимается и работают все инструменты независимо от списка.
Группа — лишь удобный шаблон; единым источником прав по-прежнему остаётся allowList.

### Субагенты

По умолчанию Clarity **не** применяется к субагентам: делегированный агент не может сам
получить подтверждение от пользователя и рискует застрять. Если нужно, включите
«Применять к субагентам» в **Настройки → Clarity**.

### Настройки

Откройте **Настройки → Clarity** (пункт боковика; страница плагина показывает только
этот README); изменения сохраняются сразу.

- **Включать в новых сессиях** (`defaultEnabled`) — значение по умолчанию для новых чатов.
- **Применять к субагентам** (`applyToSubagents`) — распространять ли режим на
  делегированные задачи.
- **Будить ассистента после подтверждения** (`continueOnApprove`) — сразу начинать работу
  после нажатия на тумблер, не дожидаясь нового сообщения.
- **Список разрешённых инструментов** (`allowList`) — инструменты, доступные до
  подтверждения; по умолчанию `read`, `glob`, `grep`, `web_search`, `web_fetch`,
  `ask_user_question`. Добавляйте и убирайте инструменты по имени.
- **Группы** — именованные наборы инструментов. Встроены две: **Default** (шесть
  только-для-чтения) и **billion-context** (шесть инструментов контекст-менеджмента).
  **Add all** добавляет инструменты группы в allowList, **Remove all** убирает их обратно.
  Свои группы можно создавать, переименовывать и удалять, а также добавлять и убирать
  инструменты в любой группе.

**Где хранятся значения.** Настройки — часть конфигурации плагина в вашем профиле DSH, а
не внутри пакета, поэтому они переживают переустановку или обновление `dsh-clarity`:
файлы пакета заменяются, а конфигурация профиля — нет. Продвинутые пользователи могут
править те же значения напрямую в конфигурации профиля (YAML) вместо UI.

### Команды

- `/clarity-toggle` — включить или выключить режим в текущем чате.
- `/clarity-approve` — подтвердить понимание (то же, что зелёный тумблер или инструмент
  `confirm_understanding`).
- `/clarity-reset` — снять подтверждение и вернуться в режим ожидания.

### confirm_understanding

Ассистент вызывает этот инструмент, чтобы зафиксировать свой пересказ задачи. Ничего не
меняется, пока вы не подтвердите: тумблером, `/clarity-approve` или ответом в чате.
