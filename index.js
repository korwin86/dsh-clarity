// dsh-clarity — understanding gate.
//
// Per-session state { enabled, approved } is folded from command lifecycle
// events by a session projection. While enabled && !approved the agent only
// sees read tools plus `confirm_understanding`, and the "agree first" prompt is
// added to the system prompt.
//
// Important: every predicate handed to the tool registry (`guard`) must be
// synchronous and service-free. The host evaluates them while
// preparing a step, sometimes from an inactive context, where touching
// `ctx.sessions`/`ctx.agents` rejects with `inactive context`. State is read
// from the projection through the agent's own session object instead.

import Schema from '@deepseek-ai/schemastery';

const KEY = 'clarity';
const CMD_TOGGLE = 'clarity-toggle';
const CMD_APPROVE = 'clarity-approve';
const CMD_RESET = 'clarity-reset';
const CONFIRM_TOOL = 'confirm_understanding';

export const DEFAULT_ALLOW = Object.freeze(['read', 'glob', 'grep', 'web_search', 'web_fetch', 'ask_user_question']);

// PTC/code-mode exposes exactly one direct tool: the program entry
// (`run_code`). Blocking it unconditionally would lock the session out of
// `confirm_understanding`, which is only reachable from inside a program.
// The guard therefore inspects program text instead: read-only / confirm-only
// programs pass, programs that import node capability modules or call tools
// outside the allow list stay blocked.
const PTC_TOOL = 'run_code';
const PTC_ARG_KEYS = ['args', 'input', 'arguments', 'params', 'program', 'code', 'source', 'script'];
const PTC_BLOCKED_MODULES = Object.freeze([
  'fs', 'node:fs', 'child_process', 'node:child_process', 'os', 'node:os',
  'net', 'node:net', 'dns', 'node:dns', 'vm', 'node:vm',
  'worker_threads', 'node:worker_threads', 'readline', 'node:readline',
  'http', 'node:http', 'https', 'node:https', 'tls', 'node:tls',
  'dgram', 'node:dgram', 'cluster', 'node:cluster',
]);

// Schema-agnostic payload scan: every string reachable from the execution,
// skipping the session object (`agent`), which is not program text.
const collectProgramStrings = (value, depth = 0) => {
  if (depth > 6) return [];
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap((item) => collectProgramStrings(item, depth + 1));
  if (value && typeof value === 'object') {
    const out = [];
    for (const [key, item] of Object.entries(value)) {
      if (key === 'agent') continue;
      out.push(...collectProgramStrings(item, depth + 1));
    }
    return out;
  }
  return [];
};

// Returns human-readable violations of the locked-mode policy for a
// `run_code` execution; an empty array means "read-only / confirm-only".
// Exported for tests.
export const checkPtcProgram = (execution, allowedTools) => {
  const allowed = new Set([...(allowedTools || []), CONFIRM_TOOL]);
  const payload = {};
  for (const key of PTC_ARG_KEYS) {
    if (execution && execution[key] !== undefined) payload[key] = execution[key];
  }
  const strings = collectProgramStrings(Object.keys(payload).length > 0 ? payload : execution);
  const code = strings.join('\n');
  const reasons = [];
  for (const moduleName of PTC_BLOCKED_MODULES) {
    if (new RegExp("['\"`]" + moduleName + "['\"`]").test(code)) reasons.push("import/require '" + moduleName + "'");
  }
  const toolCall = /tools\s*(?:\.\s*([A-Za-z_][A-Za-z0-9_]*)|\[\s*['"]([A-Za-z_][A-Za-z0-9_]*)['"]\s*\])\s*\(/g;
  for (const match of code.matchAll(toolCall)) {
    const toolName = match[1] ?? match[2];
    if (!allowed.has(toolName)) reasons.push('вызов инструмента ' + toolName);
  }
  return reasons;
};

// Trim, drop empty/non-string entries and duplicates. Exported for tests.
export const normalizeAllowList = (raw) => {
  const list = Array.isArray(raw) ? raw : [];
  const cleaned = [];
  for (const item of list) {
    if (typeof item !== 'string') continue;
    const name = item.trim();
    if (name.length > 0 && !cleaned.includes(name)) cleaned.push(name);
  }
  return cleaned;
};

const ACTIVE_PROMPT = [
  'РЕЖИМ CLARITY: СНАЧАЛА ДОГОВОРИЛИСЬ — ПОТОМ ДЕЛАЕМ.',
  'Тебе запрещено делать предположения, додумывать недостающие детали или выбирать варианты «по умолчанию» для того, что пользователь не указал прямо и что не подтверждено файлами проекта.',
  '1. Если задача однозначна: кратко опиши цель, точный список действий и то, чего делать НЕ будешь, затем спроси: «Я всё понял правильно?».',
  '2. Если данных не хватает: сначала напиши понятую часть, затем отдельным списком перечисли все недостающие моменты (даже мелкие), по которым нельзя принять решение без додумывания, и попроси уточнить.',
  '3. Если пользователь внёс правки или ответил на вопросы: не начинай работу, обнови резюме задачи и снова спроси: «Теперь всё верно?».',
  `4. Вызывай инструмент \`${CONFIRM_TOOL}\` ТОЛЬКО после того, как пользователь явно подтвердил финальное резюме без новых правок.`,
  '5. Не обходи правила этого режима: если действие запрещено или для него нет разрешённого инструмента — не ищи обходные пути и не делай его через другие инструменты, их параметры или иные лазейки. Остановись, объясни, что нужно сделать, и спроси пользователя. Сомневаешься, разрешено ли действие, — считай, что запрещено, и спроси.',
  'До подтверждения доступны только инструменты чтения и поиска. Молчание пользователя — не подтверждение.',
].join('\n');

const APPROVED_PROMPT = [
  'РЕЖИМ CLARITY: ПОНИМАНИЕ ПОДТВЕРЖДЕНО.',
  'Пользователь подтвердил резюме задачи. Больше не задавай уточняющих вопросов и немедленно приступай к выполнению по согласованному плану.',
  'Если по ходу дела возникнет действительно блокирующая неизвестность — задай один короткий вопрос через `ask_user_question`, не угадывай.',
].join('\n');

const LOCKED_REASON = 'Clarity: понимание ещё не подтверждено. Инструменты записи, выполнения команд и субагентов заблокированы. '
  + 'Сначала согласуй с пользователем цель и план, дождись явного подтверждения и вызови confirm_understanding.';

export const name = 'dsh-clarity';

export const inject = ['agents', 'commands', 'sessionProjections', 'systemPrompt', 'tools'];

// Small per-Agent registry accepted by ctx.tools.include(registry). It follows
// the contract of the host's AgentToolRegistry: the unscoped view lists every
// registered tool, while a scoped view only lists the names added for that
// Agent. Keeping it local avoids making test imports depend on a host package.
const createPerAgentToolRegistry = () => {
  const entries = new Map();
  const added = new WeakMap();
  return {
    register(definition) {
      if (entries.has(definition.name)) throw new Error(`duplicate tool registration: ${definition.name}`);
      entries.set(definition.name, definition);
      return () => {
        if (entries.get(definition.name) === definition) entries.delete(definition.name);
      };
    },
    set(agent, names) {
      const unknown = names.filter((name) => !entries.has(name));
      if (unknown.length > 0) throw new Error(`cannot add unregistered tool(s) ${unknown.join(', ')} to an Agent`);
      added.set(agent, new Set(names));
    },
    get(toolName, scope) {
      if (scope !== undefined && added.get(scope)?.has(toolName) !== true) return undefined;
      return entries.get(toolName);
    },
    getAll(scope) {
      if (scope === undefined) return [...entries.values()];
      const names = added.get(scope);
      return names === undefined ? [] : [...entries.values()].filter((tool) => names.has(tool.name));
    },
  };
};

// The host builds the plugin's settings form from this schema and persists
// edits into the profile layer. Volatile fields update the live config.
export const Config = Schema.object({
  defaultEnabled: Schema.boolean()
    .default(true)
    .description('Включать Clarity в новых сессиях. Переключатель в чате меняет только текущую сессию.')
    .loose()
    .volatile(),
  applyToSubagents: Schema.boolean()
    .default(false)
    .description('Применять Clarity к субагентам (делегированным задачам). По умолчанию выключено, чтобы субагенты не застревали в ожидании подтверждения.')
    .loose()
    .volatile(),
  continueOnApprove: Schema.boolean()
    .default(true)
    .description('После подтверждения понимания сразу будить ассистента, чтобы он начал работу, а не ждал нового сообщения.')
    .loose()
    .volatile(),
  allowList: Schema.array(Schema.string())
    .description('Инструменты, доступные до подтверждения понимания. Пусто — набор только для чтения: read, glob, grep, web_search, web_fetch, ask_user_question.')
    .loose()
    .volatile(),
  groups: Schema.array(Schema.object({
    name: Schema.string().description('Название группы.'),
    tools: Schema.array(Schema.string()).description('Имена инструментов в группе.'),
  }))
    .default([
      { name: 'Default', tools: ['read', 'glob', 'grep', 'web_search', 'web_fetch', 'ask_user_question'] },
      { name: 'billion-context', tools: ['compress', 'decompress', 'search_context', 'acp_status', 'acp_cache', 'acp_read_original_image'] },
    ])
    .description('Именованные наборы инструментов для быстрой записи в allowList. Группа — шаблон; реальные права по-прежнему в allowList.')
    .loose()
    .volatile(),
}).loose();

// Volatile fields arrive as live references on newer hosts; plain values elsewhere.
const valueOf = (field) => (field && typeof field.get === 'function' ? field.get() : field);

export function apply(ctx, config) {
  const flag = (name, fallback) => {
    const raw = valueOf(config && config[name]);
    return typeof raw === 'boolean' ? raw : fallback;
  };
  const defaultEnabled = () => flag('defaultEnabled', true);
  const appliesToSubagents = () => flag('applyToSubagents', false);
  const allowList = () => {
    const list = normalizeAllowList(valueOf(config && config.allowList));
    // Unset or empty means "use the read-only defaults"; an empty allow list
    // would otherwise hide every tool, including reads.
    return list.length > 0 ? list : DEFAULT_ALLOW.slice();
  };

  const continueOnApprove = () => flag('continueOnApprove', true);

  let projection = null;
  let disposed = false;
  const agentCleanups = new Map();
  // The confirm tool is offered only to Agents that are currently locked.
  // A plain register() takes no per-agent condition in DSH 0.4, so the
  // provider uses the documented per-Agent registry and includes it once.
  const confirmTools = createPerAgentToolRegistry();
  // A restriction effect belongs to the agent's scope, not to this plugin
  // fiber. Keeping the disposers in a process-wide registry lets a reloaded or
  // disabled plugin lift masks left behind by its previous instance; otherwise
  // a disable/enable cycle while a chat is locked leaves that chat read-only
  // until the whole app restarts.
  const RESTRICTIONS_KEY = Symbol.for('dsh.clarity.restrictions.v1');
  const sharedRestrictions = () => {
    if (!globalThis[RESTRICTIONS_KEY]) globalThis[RESTRICTIONS_KEY] = new Map();
    return globalThis[RESTRICTIONS_KEY];
  };
  const dropRestriction = (id) => {
    const store = sharedRestrictions();
    const entry = store.get(id);
    if (!entry) return;
    store.delete(id);
    try { entry.dispose(); } catch { /* stale disposer */ }
  };

  const sessionIdOf = (agent) => {
    try {
      return (agent && agent.session && agent.session.id) || (agent && agent.id) || null;
    } catch {
      return null;
    }
  };

  const isSubagent = (agent) => {
    try {
      const header = agent && agent.session && agent.session.header;
      return !!header && header.origin === 'subagent';
    } catch {
      return false;
    }
  };

  const localState = () => ({ enabled: false, approved: false });

  const stateFor = (agent) => {
    const id = sessionIdOf(agent);
    if (!id) return localState();
    if (projection && agent && agent.session) {
      try {
        const state = projection.stateOf(agent.session);
        if (state && (state.enabled === null || typeof state.enabled === 'boolean') && typeof state.approved === 'boolean') {
          return state;
        }
      } catch { /* projection not ready for this session yet */ }
    }
    // Until the projection is readable do not guess "enabled": a premature lock
    // would hide tools in an already approved session.
    return localState();
  };

  const enabledFor = (agent) => {
    if (isSubagent(agent) && !appliesToSubagents()) return false;
    const state = stateFor(agent);
    return state.enabled === null || state.enabled === undefined ? defaultEnabled() : state.enabled === true;
  };
  const approvedFor = (agent) => stateFor(agent).approved === true;
  const lockedFor = (agent) => enabledFor(agent) && !approvedFor(agent);

  const promptText = (agent) => {
    if (!enabledFor(agent)) return '';
    return approvedFor(agent) ? APPROVED_PROMPT : ACTIVE_PROMPT;
  };

  const syncConfirmTool = (agent) => {
    if (!agent) return;
    try {
      confirmTools.set(agent, lockedFor(agent) ? [CONFIRM_TOOL] : []);
    } catch (error) {
      console.warn('dsh-clarity: confirm tool sync failed', error);
    }
  };

  // zod is not importable from a dependency-free bundle; the projection runtime
  // only needs schema.parse/safeParse round-tripping plain JSON state.
  const duckSchema = (validate) => ({
    parse: (value) => {
      validate(value);
      return value;
    },
    safeParse: (value) => {
      try {
        validate(value);
        return { success: true, data: value };
      } catch (error) {
        return { success: false, error };
      }
    },
  });

  const validateState = (value) => {
    const ok = value
      && typeof value === 'object'
      && typeof value.approved === 'boolean'
      && (value.enabled === null || typeof value.enabled === 'boolean');
    if (!ok) throw new Error('dsh-clarity: unexpected projection state');
  };

  // view() returns the same reference while its value is unchanged, so publication is suppressed.
  const viewCache = new WeakMap();
  const view = (state) => {
    const enabled = state.enabled === null || state.enabled === undefined ? defaultEnabled() : state.enabled === true;
    const cached = viewCache.get(state);
    if (cached && cached.enabled === enabled && cached.approved === state.approved) return cached;
    const next = Object.freeze({ enabled, approved: state.approved });
    viewCache.set(state, next);
    return next;
  };

  const commandNameOf = (data) => {
    if (!data || typeof data !== 'object') return undefined;
    for (const candidate of [data.name, data.commandName, data.command]) {
      if (typeof candidate === 'string' && candidate) {
        return candidate.trim().replace(/^\/+/, '').split(/\s+/)[0];
      }
    }
    if (typeof data.line === 'string' && data.line) {
      return data.line.trim().replace(/^\/+/, '').split(/\s+/)[0];
    }
    return undefined;
  };

  const definition = {
    key: KEY,
    stateVersion: 1,
    stateSchema: duckSchema(validateState),
    init: () => ({ enabled: null, approved: false }),
    apply: (state, event) => {
      if (event.type !== 'command/run') return state;
      const name = commandNameOf(event.data);
      if (name === CMD_TOGGLE) {
        const enabled = !(state.enabled === null || state.enabled === undefined ? defaultEnabled() : state.enabled);
        // Turning the mode on starts a fresh round: previous approval is void.
        const approved = enabled ? false : state.approved;
        return enabled === state.enabled && approved === state.approved ? state : { enabled, approved };
      }
      if (name === CMD_APPROVE) {
        return state.approved ? state : { enabled: state.enabled, approved: true };
      }
      if (name === CMD_RESET) {
        return state.approved ? { enabled: state.enabled, approved: false } : state;
      }
      return state;
    },
    wire: {
      viewSchema: duckSchema(() => {}),
      view,
      summary: false,
    },
  };

  // restrict() matches GLOBAL tool names and rejects the whole filter when one
  // advertised read tool is not a global registration. Heal such a filter with
  // the names the host itself reports in the error instead of leaving the
  // session unprotected.
  const knownFromRestrictError = (error) => {
    const message = (error && error.message) || '';
    const match = /known global tools:\s*([^.;]+)/i.exec(message);
    if (!match) return null;
    return match[1]
      .split(',')
      .map((part) => part.trim().replace(/^["'`\[]+|["'`\]]+$/g, ''))
      .filter(Boolean);
  };

  const resolveAllow = () => {
    // `confirm_understanding` is the escape hatch: the host's restriction masks
    // inherited global tools, so the confirm tool must stay inside the allow
    // list or a locked session could never be unlocked. Unknown names are
    // healed from the host's own error message inside `restrictAgent`.
    const desired = allowList().slice();
    if (!desired.includes(CONFIRM_TOOL)) desired.push(CONFIRM_TOOL);
    return desired.length > 0 ? desired : DEFAULT_ALLOW.slice();
  };

  const restrictAgent = (agent, allow) => {
    try {
      return agent.ctx.tools.restrict({ allow });
    } catch (error) {
      const known = knownFromRestrictError(error);
      const healed = known ? allow.filter((name) => known.includes(name)) : [];
      if (healed.length > 0 && healed.length < allow.length) {
        return agent.ctx.tools.restrict({ allow: healed });
      }
      throw error;
    }
  };

  const applyRestriction = (agent) => {
    const id = sessionIdOf(agent);
    if (!id || !agent || !agent.ctx) return;
    syncConfirmTool(agent);
    const store = sharedRestrictions();
    const current = store.get(id);
    if (!lockedFor(agent)) {
      dropRestriction(id);
      return;
    }
    const allow = resolveAllow();
    if (allow.length === 0) return;
    const signature = allow.slice().sort().join('\u0000');
    if (current && current.signature === signature) { return; }
    dropRestriction(id);
    try {
      const dispose = restrictAgent(agent, allow);
      store.set(id, {
        signature,
        dispose: typeof dispose === 'function' ? dispose : () => {},
      });
    } catch (error) {
      console.warn('dsh-clarity: tool restriction failed', error);
    }
  };

  const teardownAgent = (id) => {
    const cleanups = agentCleanups.get(id);
    if (cleanups) {
      agentCleanups.delete(id);
      for (const dispose of cleanups) {
        try { dispose(); } catch { /* already gone */ }
      }
    }
    dropRestriction(id);
  };

  const confirmToolDefinition = {
    name: CONFIRM_TOOL,
    description:
      'Вызывай ТОЛЬКО после того, как пользователь явно подтвердил финальное резюме задачи без новых правок. '
      + 'Фиксирует подтверждение и разблокирует остальные инструменты. Параметров нет.',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
    output: {
      schema: { type: 'object', properties: { message: { type: 'string' } }, required: ['message'] },
      render: (args, value) => [{ type: 'text', text: (value && value.message) ? value.message : 'Понимание зафиксировано.' }],
    },
    execute: async (args, exec) => {
      const agent = exec && exec.agent;
      if (!agent) return { message: 'dsh-clarity: нет агента, подтверждение не зафиксировано.' };
      if (!enabledFor(agent)) return { message: 'dsh-clarity: режим выключен, подтверждение не требуется.' };
      if (approvedFor(agent)) return { message: 'dsh-clarity: понимание уже подтверждено.' };
      try {
        const commandId = 'cmd-clarity-' + Date.now().toString(36);
        // Host-side this append is log-only (dsh-commands appendLifecycle): the CMD_APPROVE
        // handler is dispatched only through CommandRuntime.execute (the UI slash path), so the
        // tool path never triggers scheduleContinuation — no double followup.
        agent.session.append('command/run', {
          commandId,
          name: CMD_APPROVE,
          source: { kind: 'user' },
        });
        applyRestriction(agent);
      } catch (error) {
        return { message: 'dsh-clarity: не удалось зафиксировать подтверждение: ' + ((error && error.message) || String(error)) };
      }
      return { message: 'Понимание зафиксировано, инструменты разблокированы. Выполняй задачу.' };
    },
  };

  const setupAgent = (agent) => {
    const id = sessionIdOf(agent);
    if (!id || !agent || !agent.ctx || agentCleanups.has(id)) return;
    const cctx = agent.ctx;
    const cleanups = [];
    try {
      cleanups.push(cctx.systemPrompt.section({
        name: 'dsh-clarity',
        order: 100,
        text: () => promptText(agent),
      }));
    } catch (error) {
      console.warn('dsh-clarity: prompt section failed', error);
    }
    agentCleanups.set(id, cleanups);
    applyRestriction(agent);
  };

  const commandOutcome = (agent) => {
    if (!enabledFor(agent)) return { kind: 'success', text: 'Clarity: ВЫКЛ.' };
    return {
      kind: 'success',
      text: approvedFor(agent)
        ? 'Clarity: ВКЛ, понимание подтверждено.'
        : 'Clarity: ВКЛ, ожидает подтверждения понимания.',
    };
  };

  // Approving from the chat UI is not a user message, so the driver would stay
  // idle and the assistant would not start. Wake it with a short confirmation
  // block instead of silently doing nothing.
  const lastContinuation = new Map();
  const scheduleContinuation = (agent) => {
    const id = sessionIdOf(agent);
    if (!id) return;
    const now = Date.now();
    if ((lastContinuation.get(id) || 0) + 1500 > now) return;
    lastContinuation.set(id, now);
    setTimeout(() => {
      try {
        if (!enabledFor(agent) || !approvedFor(agent)) return;
        agent.followup({
          id: 'msg_clarity_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8),
          role: 'user',
          content: [{ type: 'text', text: 'Понимание подтверждено. Приступай к выполнению согласованного плана.' }],
          source: { kind: 'user' },
        });
      } catch (error) {
        console.warn('dsh-clarity: continuation failed', error);
      }
    }, 40);
  };

  const commandDisposers = [
    ctx.commands.register({
      name: CMD_TOGGLE,
      description: 'Clarity: включить или выключить режим проверки понимания в этой сессии.',
      recordInput: false,
      handler: (invocation) => {
        const outcome = commandOutcome(invocation.agent);
        applyRestriction(invocation.agent);
        return outcome;
      },
    }),
    ctx.commands.register({
      name: CMD_APPROVE,
      description: 'Clarity: подтвердить понимание задачи в этой сессии (обычно вызывается кнопкой или инструментом confirm_understanding).',
      recordInput: false,
      handler: (invocation) => {
        const outcome = commandOutcome(invocation.agent);
        applyRestriction(invocation.agent);
        if (enabledFor(invocation.agent) && continueOnApprove()) {
          scheduleContinuation(invocation.agent);
        }
        return outcome;
      },
    }),
    ctx.commands.register({
      name: CMD_RESET,
      description: 'Clarity: снять подтверждение понимания и вернуть режим ожидания.',
      recordInput: false,
      handler: (invocation) => {
        const outcome = commandOutcome(invocation.agent);
        applyRestriction(invocation.agent);
        return outcome;
      },
    }),
  ];

  const toolDisposers = [
    // Per-agent visibility: included in the plugin scope so Agents inherit it,
    // and exposed only through syncConfirmTool() while that Agent is locked.
    confirmTools.register(confirmToolDefinition),
    ctx.tools.include(confirmTools),
    ctx.tools.guard((execution) => {
      if (!execution || execution.name === CONFIRM_TOOL) return undefined;
      const target = execution.agent;
      if (!target || !lockedFor(target)) return undefined;
      if (allowList().includes(execution.name)) return undefined;
      if (execution.name === PTC_TOOL) {
        const reasons = checkPtcProgram(execution, allowList());
        if (reasons.length === 0) return undefined;
        return LOCKED_REASON + ' Программа run_code содержит запрещённое до подтверждения: '
          + reasons.join('; ') + '. Перепиши программу в read-only или дождись подтверждения пользователя.';
      }
      return LOCKED_REASON + ' Запрошенный инструмент: ' + execution.name + '.';
    }),
  ];

  // A previous instance may have stopped while a session was locked; its mask
  // has no owner now, so clear it before re-evaluating the live state.
  for (const id of [...sharedRestrictions().keys()]) dropRestriction(id);

  const registration = ctx.sessionProjections.register(definition);
  Promise.resolve(registration)
    .then((handle) => {
      if (disposed) {
        try { handle.dispose(); } catch { /* plugin already gone */ }
        return;
      }
      projection = handle;
      for (const agent of ctx.agents.list()) {
        setupAgent(agent);
        applyRestriction(agent);
      }
    })
    .catch((error) => console.error('dsh-clarity: projection registration failed', error));

  const createdOff = ctx.on('agent/created', (payload) => {
    const agent = payload && payload.agent;
    if (agent) setupAgent(agent);
  });
  const disposedOff = ctx.on('agent/disposed', (payload) => {
    const agent = payload && payload.agent;
    const id = sessionIdOf(agent);
    if (id) teardownAgent(id);
  });
  const changedOff = ctx.sessionProjections.onChanged((session, key) => {
    if (key && key !== KEY) return;
    const id = session && session.id;
    if (!id) return;
    let agent;
    try { agent = ctx.agents.get(id); } catch { agent = undefined; }
    if (agent) applyRestriction(agent);
  });

  return () => {
    disposed = true;
    for (const id of [...agentCleanups.keys()]) teardownAgent(id);
    for (const id of [...sharedRestrictions().keys()]) dropRestriction(id);
    for (const dispose of commandDisposers) {
      try { dispose(); } catch { /* already gone */ }
    }
    for (const dispose of toolDisposers) {
      try { dispose(); } catch { /* already gone */ }
    }
    for (const off of [createdOff, disposedOff, changedOff]) {
      try { if (typeof off === 'function') off(); } catch { /* already gone */ }
    }
    if (projection) {
      try { projection.dispose(); } catch { /* already gone */ }
    }
  };
}
