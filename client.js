window.__ModuleLoader__.load({
  id: 'dsh-clarity',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const KEY = 'clarity';
    const PACKAGE_NAME = 'dsh-clarity';
    // Mirrors DEFAULT_ALLOW in index.js — the fallback list used while the
    // allowList config stays empty, so the card shows the effective tools.
    const DEFAULT_TOOLS = ['read', 'glob', 'grep', 'web_search', 'web_fetch', 'ask_user_question'];
    const TEXTS = {
      ru: {
        modeOn: 'Clarity: ВКЛ',
        modeOff: 'Clarity: ВЫКЛ',
        approved: 'Подтверждено',
        waiting: 'Не подтверждено',
        modeTitle: 'Clarity: включить или выключить проверку понимания в этом чате',
        switchTitle: 'Clarity: подтверждено — нажмите, чтобы снять подтверждение',
        switchWaitingTitle: 'Clarity: понимание не подтверждено. Нажмите, чтобы подтвердить вручную.',
        configHeader: 'Clarity — режим проверки понимания',
        configHint: 'Пока понимание не подтверждено, ассистент видит только инструменты из списка «Инструменты до подтверждения». Подтверждение снимается кнопкой-переключателем в чате.',
        configTools: 'Инструменты до подтверждения',
        configToolsHint: 'Пока список не менялся, действуют шесть инструментов по умолчанию. confirm_understanding доступен всегда — его нельзя убрать.',
        configToolsHintCustom: 'confirm_understanding доступен всегда — его нельзя убрать.',
        toolsMissingWarn: 'Не удалось прочитать allowList из настроек — показаны шесть инструментов по умолчанию.',
        toolsDuplicate: 'Такой инструмент уже в списке.',
        toolsSaved: 'Сохранено',
        toolsAdd: 'Добавить',
        toolsPlaceholder: 'имя инструмента',
        toolsRemove: 'Убрать инструмент',
        configDefault: 'Включать в новых сессиях',
        configSubagents: 'Применять к субагентам',
        configSubagentsHint: 'Выключено по умолчанию: субагент не может сам получить подтверждение от пользователя и может застрять.',
        configContinue: 'Будить ассистента после подтверждения',
        configContinueHint: 'Включено: после нажатия на тумблер ассистент сразу начинает работу, не дожидаясь нового сообщения.',
        on: 'ВКЛ',
        off: 'ВЫКЛ',
        loading: 'Загрузка настроек…',
        noTransport: 'Не удалось подключиться к настройкам плагина.',
        noEntry: 'Настройка плагина не найдена в дереве настроек.',
        saveError: 'Не удалось сохранить настройку.',
      },
      en: {
        modeOn: 'Clarity: ON',
        modeOff: 'Clarity: OFF',
        approved: 'Confirmed',
        waiting: 'Not confirmed',
        modeTitle: 'Clarity: toggle the understanding check for this chat',
        switchTitle: 'Clarity: confirmed — click to revoke the confirmation',
        switchWaitingTitle: 'Clarity: understanding is not confirmed. Click to confirm manually.',
        configHeader: 'Clarity — understanding gate',
        configHint: 'Until understanding is confirmed, the assistant only sees the tools listed under "Tools before confirmation". The switch in the chat revokes the confirmation.',
        configTools: 'Tools before confirmation',
        configToolsHint: 'Until you change the list, the six default tools apply. confirm_understanding is always available and cannot be removed.',
        configToolsHintCustom: 'confirm_understanding is always available and cannot be removed.',
        toolsMissingWarn: 'Could not read allowList from settings — showing the six default tools.',
        toolsDuplicate: 'This tool is already in the list.',
        toolsSaved: 'Saved',
        toolsAdd: 'Add',
        toolsPlaceholder: 'tool name',
        toolsRemove: 'Remove tool',
        configDefault: 'Enable in new sessions',
        configSubagents: 'Apply to subagents',
        configSubagentsHint: 'Off by default: a subagent cannot get user confirmation on its own and may get stuck.',
        configContinue: 'Wake the assistant after confirmation',
        configContinueHint: 'On: after you flip the switch the assistant starts working immediately instead of waiting for a new message.',
        on: 'ON',
        off: 'OFF',
        loading: 'Loading settings…',
        noTransport: 'Could not reach the plugin settings.',
        noEntry: 'The plugin settings entry was not found in the settings tree.',
        saveError: 'Could not save the setting.',
      },
    };

    return {
      inject: ['slots', 'remote', 'remote.commands', 'remote.settings'],
      apply(ctx) {
        const locale = typeof ctx.get === 'function' ? (() => { try { return ctx.get('locale'); } catch { return undefined; } })() : undefined;
        if (locale && typeof locale.register === 'function') {
          try {
            locale.register('dsh-clarity-ui', 'ru', TEXTS.ru);
            locale.register('dsh-clarity-ui', 'en', TEXTS.en);
          } catch { /* locale service shape differs; fallback dictionaries below */ }
        }
        const textsFor = () => {
          if (locale && typeof locale.bind === 'function') {
            try {
              const bound = locale.bind('dsh-clarity-ui');
              if (bound && typeof bound.modeOn === 'string') return bound;
            } catch { /* not a hook-compatible shape */ }
          }
          const nav = (typeof navigator !== 'undefined' && navigator.language) || '';
          return nav.toLowerCase().startsWith('ru') ? TEXTS.ru : TEXTS.en;
        };

        const GREEN = 'var(--clarity-green, #2f9e63)';
        const RED = 'var(--dsw-alias-state-error-primary, #e5484d)';

        const pillStyle = (active, locked) => ({
          display: 'inline-flex',
          alignItems: 'center',
          gap: 4,
          height: 22,
          padding: '0 8px',
          borderRadius: 11,
          border: '1px solid var(--dsw-alias-border-l1)',
          background: active
            ? 'color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, transparent)'
            : 'var(--dsw-alias-bg-layer-1)',
          color: active ? 'var(--dsw-alias-label-primary)' : 'var(--dsw-alias-label-secondary)',
          font: 'inherit',
          fontSize: 12,
          lineHeight: '20px',
          cursor: locked ? 'default' : 'pointer',
          opacity: locked ? 0.5 : 1,
        });

        function Switch(props) {
          const { on, onClick, disabled, title, onColor, offColor, ariaLabel } = props;
          const color = on ? (onColor || GREEN) : (offColor || RED);
          return h(
            'button',
            {
              type: 'button',
              role: 'switch',
              'aria-checked': on ? 'true' : 'false',
              'aria-label': ariaLabel,
              title,
              disabled: disabled === true,
              onClick,
              style: {
                position: 'relative',
                display: 'inline-flex',
                alignItems: 'center',
                width: 34,
                height: 18,
                padding: 0,
                border: 'none',
                borderRadius: 9,
                background: color,
                cursor: disabled ? 'default' : 'pointer',
                opacity: disabled ? 0.5 : 1,
                transition: 'background 150ms ease',
                flex: 'none',
              },
            },
            h('span', {
              style: {
                position: 'absolute',
                top: 2,
                left: on ? 18 : 2,
                width: 14,
                height: 14,
                borderRadius: '50%',
                background: '#fff',
                boxShadow: '0 1px 2px rgba(0,0,0,.25)',
                transition: 'left 150ms ease',
              },
            }),
          );
        }

        const execCommand = async (sessionId, line) => {
          let commands;
          try { commands = ctx.remote && ctx.remote.commands; } catch { commands = undefined; }
          if (!commands) {
            try { const remote = ctx.get('remote'); commands = remote && remote.commands; } catch { commands = undefined; }
          }
          if (!commands || typeof commands.execute !== 'function') return 'no-commands-transport';
          const envelope = await commands.execute(sessionId, line, [], new AbortController().signal);
          if (envelope && typeof envelope === 'object' && 'ok' in envelope && envelope.ok !== true) {
            const error = envelope.error;
            throw new Error(typeof error === 'string' ? error : (error && error.message) || 'command failed');
          }
          return null;
        };

        function Control(props) {
          const texts = textsFor();
          const sessionId = props.sessionId;
          const locked = props.locked === true;

          let projected;
          try {
            projected = typeof props.useProjection === 'function' ? props.useProjection(KEY) : undefined;
          } catch { projected = undefined; }

          const [fallback, setFallback] = React.useState(null);
          const enabled = projected && typeof projected.enabled === 'boolean'
            ? projected.enabled
            : (fallback ? fallback.enabled : true);
          const approved = projected && typeof projected.approved === 'boolean'
            ? projected.approved
            : (fallback ? fallback.approved : false);

          const run = async (line, next) => {
            // Optimistic mirror; the session projection keeps priority once it arrives.
            setFallback(next);
            try {
              await execCommand(sessionId, line);
            } catch (error) {
              setFallback(null);
              try { console.warn('dsh-clarity: command failed', error && error.message); } catch { /* console unavailable */ }
            }
          };

          const toggleMode = () => {
            const nextEnabled = !enabled;
            run('/clarity-toggle', {
              enabled: nextEnabled,
              approved: nextEnabled ? false : approved,
            });
          };

          const toggleApproval = () => {
            if (!enabled) return;
            if (approved) run('/clarity-reset', { enabled: true, approved: false });
            else run('/clarity-approve', { enabled: true, approved: true });
          };

          const modeTitle = texts.modeTitle + (enabled ? ' · ' + (approved ? texts.approved : texts.waiting) : '');
          const approvalTitle = approved ? texts.switchTitle : texts.switchWaitingTitle;

          return h(
            'span',
            { style: { display: 'inline-flex', alignItems: 'center', gap: 6 } },
            h(
              'button',
              {
                type: 'button',
                role: 'switch',
                'aria-checked': enabled ? 'true' : 'false',
                title: modeTitle,
                disabled: locked,
                style: pillStyle(enabled, locked),
                onClick: toggleMode,
              },
              enabled ? texts.modeOn : texts.modeOff,
            ),
            enabled
              ? h(
                  'span',
                  { style: { display: 'inline-flex', alignItems: 'center', gap: 5 } },
                  h(Switch, {
                    on: approved,
                    title: approvalTitle,
                    ariaLabel: approvalTitle,
                    disabled: locked,
                    onClick: toggleApproval,
                  }),
                  h('span', {
                    title: approvalTitle,
                    style: {
                      fontSize: 11,
                      lineHeight: '16px',
                      color: approved ? 'var(--dsw-alias-label-secondary)' : 'var(--dsw-alias-state-error-primary, #e5484d)',
                      whiteSpace: 'nowrap',
                    },
                  }, approved ? texts.approved : texts.waiting),
                )
              : null,
          );
        }

        ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
          name: 'conversation.input.left',
          id: 'dsh-clarity',
          order: 30,
          label: () => 'dsh-clarity',
        }, Control));

        const remoteSettings = () => {
          try {
            const remote = ctx.remote;
            if (remote && remote.settings && typeof remote.settings.describe === 'function') return remote.settings;
          } catch { /* remote not injected */ }
          try {
            const remote = ctx.get('remote');
            if (remote && remote.settings && typeof remote.settings.describe === 'function') return remote.settings;
          } catch { /* no settings namespace */ }
          return undefined;
        };

        const configForms = () => {
          try {
            const forms = typeof ctx.get === 'function' ? ctx.get('configForms') : undefined;
            return forms && typeof forms.get === 'function' ? forms : undefined;
          } catch { return undefined; }
        };

        // describe() returns a host-owned tree; scan it for this plugin's namespace entry.
        const findEntry = (value, depth) => {
          if (!value || typeof value !== 'object' || depth > 8) return undefined;
          if (Array.isArray(value)) {
            for (const item of value) {
              const found = findEntry(item, depth + 1);
              if (found) return found;
            }
            return undefined;
          }
          const id = value.ns ?? value.namespace ?? value.key ?? value.name;
          // Match on the full package name (substring) or an exact short-key match only:
          // a substring match on KEY alone could hit another plugin's section that
          // merely contains 'clarity' (e.g. dsh-collaborative-clarity).
          if (typeof id === 'string' && (id.includes(PACKAGE_NAME) || id === KEY)) {
            const values = value.values ?? value.config ?? value.value;
            if (values && typeof values === 'object' && !Array.isArray(values)) return value;
          }
          for (const child of Object.values(value)) {
            const found = findEntry(child, depth + 1);
            if (found) return found;
          }
          return undefined;
        };

        const entryValues = (entry) => (entry && (entry.values ?? entry.config ?? entry.value)) || null;

        const effectiveTools = (values) => {
          const list = Array.isArray(values && values.allowList)
            ? values.allowList
                .filter((item) => typeof item === 'string' && item.trim().length > 0)
                .map((item) => item.trim())
            : [];
          return list.length > 0 ? list : DEFAULT_TOOLS.slice();
        };
        const hasAllowList = (values) => Array.isArray(values && values.allowList)
          && values.allowList.some((item) => typeof item === 'string' && item.trim().length > 0);

        function ConfigCard(ownerProps) {
          const texts = textsFor();
          if (ownerProps && ownerProps.view === 'summary') return null;
          const [state, setState] = React.useState({ loading: true });
          const [toolInput, setToolInput] = React.useState('');
          const [saved, setSaved] = React.useState(false);
          const [notice, setNotice] = React.useState(undefined);
          const formRef = React.useRef(null);

          const reload = React.useCallback(() => {
            const forms = configForms();
            if (forms) {
              try { formRef.current = forms.get(PACKAGE_NAME); } catch { formRef.current = null; }
              if (formRef.current) {
                // The shared config form resolves schema defaults and re-reads
                // on Host changes, so the switches show the effective values.
                const snapshot = formRef.current.getSnapshot();
                const values = (snapshot && snapshot.value) || {};
                setState({
                  loading: snapshot.status === 'loading' && !snapshot.value,
                  enabled: values.defaultEnabled !== false,
                  subagents: values.applyToSubagents === true,
                  cont: values.continueOnApprove !== false,
                  tools: effectiveTools(values),
                  customized: hasAllowList(values),
                  missing: !Array.isArray(values.allowList),
                });
                return;
              }
            }
            const settings = remoteSettings();
            if (!settings) { setState({ loading: false, error: texts.noTransport }); return; }
            Promise.resolve(settings.describe()).then((raw) => {
              const entry = findEntry(raw, 0);
              const values = entryValues(entry);
              if (!values) { setState({ loading: false, error: texts.noEntry }); return; }
              setState({
                loading: false,
                enabled: values.defaultEnabled !== false,
                subagents: values.applyToSubagents === true,
                cont: values.continueOnApprove !== false,
                tools: effectiveTools(values),
                customized: hasAllowList(values),
                missing: !Array.isArray(values.allowList),
                ns: entry.ns ?? entry.namespace ?? entry.key ?? entry.name,
                revision: entry.revision,
              });
            }).catch((error) => setState({ loading: false, error: (error && error.message) || String(error) }));
          }, []);

          React.useEffect(() => {
            reload();
            const form = formRef.current;
            if (!form || typeof form.subscribe !== 'function') return undefined;
            const off = form.subscribe(reload);
            return () => { try { off(); } catch { /* already gone */ } };
          }, [reload]);

          const write = (field, value) => {
            const form = formRef.current;
            setSaved(false);
            if (!form) {
              const settings = remoteSettings();
              if (!settings || state.loading || typeof state.ns !== 'string') return;
              setState((s) => ({ ...s, busy: true, error: undefined }));
              const patch = {};
              patch[field] = value;
              const call = typeof settings.update === 'function'
                ? settings.update(state.ns, patch, state.revision)
                : Promise.reject(new Error('settings.update unavailable'));
              Promise.resolve(call).then(() => { setSaved(true); reload(); }).catch((error) => {
                setState((s) => ({ ...s, busy: false, error: texts.saveError + ' ' + ((error && error.message) || '') }));
              });
              return;
            }
            setState((s) => ({ ...s, busy: true, error: undefined }));
            Promise.resolve(form.set(field, value)).then((ok) => {
              if (ok === false) {
                setState((s) => ({ ...s, busy: false, error: texts.saveError }));
                return;
              }
              setSaved(true);
              setState((s) => ({ ...s, busy: false }));
            }).catch((error) => {
              setState((s) => ({ ...s, busy: false, error: texts.saveError + ' ' + ((error && error.message) || '') }));
            });
          };

          const disabled = state.loading || state.busy === true;

          const commitTools = (next) => {
            const cleaned = [];
            for (const item of next) {
              const name = String(item).trim();
              if (name.length > 0 && !cleaned.includes(name)) cleaned.push(name);
            }
            write('allowList', cleaned);
          };
          const removeTool = (name) => commitTools((state.tools || []).filter((item) => item !== name));
          const addTool = () => {
            const name = toolInput.trim();
            if (name.length === 0) return;
            setToolInput('');
            if ((state.tools || []).includes(name)) {
              setNotice(texts.toolsDuplicate);
              return;
            }
            setNotice(undefined);
            commitTools([...(state.tools || []), name]);
          };

          const row = (label, hint, on, onToggle) => h(
            'div',
            { style: { display: 'flex', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' } },
            h(Switch, {
              on,
              onClick: onToggle,
              disabled,
              ariaLabel: label,
              title: label,
              onColor: 'var(--dsw-alias-brand-primary)',
              offColor: 'var(--dsw-alias-border-l1)',
            }),
            h('span', { style: { display: 'flex', flexDirection: 'column', gap: 2, minWidth: 180 } },
              h('span', { style: { fontSize: 13 } }, label),
              hint ? h('span', { style: { fontSize: 11, opacity: 0.6, lineHeight: 1.4 } }, hint) : null,
            ),
          );

          return h(
            'div',
            { style: { display: 'flex', flexDirection: 'column', gap: 10, padding: '12px 4px' } },
            h('div', { style: { fontSize: 13, fontWeight: 600 } }, texts.configHeader),
            state.loading
              ? h('span', { style: { fontSize: 12, opacity: 0.6 } }, texts.loading)
              : h(
                  React.Fragment,
                  null,
                  row(texts.configDefault, null, state.enabled === true, () => write('defaultEnabled', state.enabled !== true)),
                  row(texts.configSubagents, texts.configSubagentsHint, state.subagents === true, () => write('applyToSubagents', state.subagents !== true)),
                  row(texts.configContinue, texts.configContinueHint, state.cont !== false, () => write('continueOnApprove', state.cont === false)),
                  h('div', { style: { display: 'flex', flexDirection: 'column', gap: 6, marginTop: 2 } },
                    h('span', { style: { fontSize: 13, fontWeight: 600 } }, texts.configTools),
                    h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' } },
                      ...(state.tools || []).map((name) => h('span', {
                        key: name,
                        style: {
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 2,
                          padding: '1px 4px 1px 8px',
                          borderRadius: 10,
                          border: '1px solid var(--dsw-alias-border-l1)',
                          background: 'var(--dsw-alias-bg-layer-1)',
                          fontSize: 12,
                          lineHeight: '18px',
                        },
                      },
                        name,
                        h('button', {
                          type: 'button',
                          title: texts.toolsRemove,
                          'aria-label': texts.toolsRemove + ': ' + name,
                          disabled,
                          onClick: () => removeTool(name),
                          style: {
                            border: 'none',
                            background: 'transparent',
                            color: 'var(--dsw-alias-label-secondary)',
                            cursor: disabled ? 'default' : 'pointer',
                            fontSize: 13,
                            lineHeight: '16px',
                            padding: '0 4px',
                          },
                        }, '×'),
                      )),
                      h('input', {
                        value: toolInput,
                        onChange: (event) => { setToolInput(event.target.value); setNotice(undefined); },
                        onKeyDown: (event) => { if (event.key === 'Enter') { event.preventDefault(); addTool(); } },
                        placeholder: texts.toolsPlaceholder,
                        disabled,
                        style: {
                          font: 'inherit',
                          fontSize: 12,
                          padding: '2px 8px',
                          borderRadius: 10,
                          border: '1px solid var(--dsw-alias-border-l1)',
                          background: 'var(--dsw-alias-bg-layer-1)',
                          color: 'var(--dsw-alias-label-primary)',
                          minWidth: 140,
                        },
                      }),
                      h('button', {
                        type: 'button',
                        onClick: addTool,
                        disabled: disabled || toolInput.trim().length === 0,
                        style: {
                          font: 'inherit',
                          fontSize: 12,
                          padding: '2px 10px',
                          borderRadius: 10,
                          border: '1px solid var(--dsw-alias-border-l1)',
                          background: 'var(--dsw-alias-bg-layer-1)',
                          color: 'var(--dsw-alias-label-primary)',
                          cursor: disabled || toolInput.trim().length === 0 ? 'default' : 'pointer',
                        },
                      }, texts.toolsAdd),
                    ),
                    h('span', { style: { fontSize: 11, opacity: 0.6, lineHeight: 1.4 } }, state.customized ? texts.configToolsHintCustom : texts.configToolsHint),
                    state.missing ? h('span', { style: { fontSize: 11, color: 'var(--dsw-alias-state-error-primary)', lineHeight: 1.4 } }, texts.toolsMissingWarn) : null,
                    notice ? h('span', { style: { fontSize: 11, opacity: 0.75, lineHeight: 1.4 } }, notice) : null,
                    saved ? h('span', { style: { fontSize: 11, color: 'var(--dsw-alias-brand-primary)', lineHeight: 1.4 } }, texts.toolsSaved) : null,
                  ),
                ),
            h('p', { style: { margin: 0, fontSize: 12, opacity: 0.65, lineHeight: 1.5 } }, texts.configHint),
            state.error
              ? h('p', { role: 'status', style: { margin: 0, fontSize: 12, color: 'var(--dsw-alias-state-error-primary)' } }, state.error)
              : null,
          );
        }

        ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
          name: 'plugins.bundle.config',
          key: PACKAGE_NAME,
          label: () => 'dsh-clarity',
        }, ConfigCard));
      },
    };
  },
});
