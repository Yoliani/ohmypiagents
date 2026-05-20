# Oh My Pi Agents

> An agent harness extension for [pi](https://pi.dev), inspired by [oh-my-openagent](https://github.com/code-yeongyu/oh-my-openagent).

## Philosophy

Just as oh-my-openagent brought specialized agents, skills, and orchestration to OpenCode, **ohmypiagents** brings the same agent-harness philosophy to pi — but natively through pi's extension system.

### Key Concepts

- **Agents**: Specialized roles (Sisyphus orchestrator, Prometheus planner, Oracle debugger, etc.) that can be activated on demand
- **Skills**: Domain-tuned capabilities with context injection (14 built-in skills)
- **Commands**: `/orchestrate`, `/plan`, `/debug`, `/librarian` for quick agent activation
- **Tools**: Custom tools for task delegation, planning, and code analysis
- **Background Tasks**: Run parallel agent workflows without blocking (up to 3 concurrent)
- **Config**: JSON-based configuration with validation and defaults
- **Tool Restrictions**: Per-agent tool whitelists for security
- **Hooks System**: Lifecycle event hooks for custom behavior at session/tool/task boundaries
- **Team Mailbox**: Async agent-to-agent messaging for coordinated workflows
- **Context Monitor**: Track token usage and warn before hitting model limits
- **Session Recovery**: Auto-detect and recover from agent errors (rate limits, empty responses, etc.)
- **Session Notifications**: Persistent sidebar notifications with priorities and types
- **Task DAGs**: Directed acyclic graphs for task dependencies with automatic resolution
- **State Machine**: 9-state execution model with valid transitions and history tracking
- **Builtin Commands**: Functional quick-access tools wired to real extension state
  - `extension_status` — Real-time overview: skills, DAGs, background tasks, session state
  - `quick_task` — Creates tasks in session state or queues for background execution
  - `quick_search` — Searches session entries by pattern
  - `quick_plan` — Creates plans with milestones in session state
- **Dynamic Skills**: Load custom skills from user/project directories at runtime
- **Session Persistence**: Background tasks survive extension reloads via pi's storage API
- **/persistence Command**: View and manage persisted background tasks

## Installation

### Global (recommended)

```bash
# Clone or copy the extension
git clone <repo-url> ~/.pi/agent/extensions/ohmypiagents

# Or use as a symlink
ln -s /path/to/ohmypiagents ~/.pi/agent/extensions/ohmypiagents
```

### Project-local

```bash
# In your project directory
mkdir -p .pi/extensions
cp -r ohmypiagents .pi/extensions/
```

Then reload pi with `/reload`.

## Quick Start

### Activate the Orchestrator (Sisyphus)

```
/orchestrate Build a login page with TypeScript and Tailwind
```

Sisyphus will plan the task, delegate to specialists, and drive it to completion.

### Use the Planner (Prometheus)

```
/plan Refactor the authentication module to use OAuth2
```

Prometheus interviews you about scope, then builds a detailed execution plan.

### Debug with Oracle

```
/debug Why is the payment webhook failing?
```

Oracle analyzes architecture, traces bugs, and suggests fixes.

### Search with Librarian

```
/librarian Find all usages of the User interface
```

Librarian searches docs and codebase to find relevant patterns.

### Run in Background

```
delegate_task(agent="hephaestus", task="Refactor the auth module", run_in_background=true)
```

Check status with `get_task_output(taskId="...")` or `list_tasks()`.

## Architecture

```
ohmypiagents/
├── src/
│   ├── index.ts              # Extension entry point (wires everything together)
│   ├── agents/               # Agent definitions with dynamic prompts
│   │   ├── dynamic-prompt-builder.ts  # Core prompt builder engine
│   │   ├── sisyphus.ts       # Main orchestrator
│   │   ├── sisyphus-junior.ts # Focused executor (no delegation)
│   │   ├── atlas.ts          # Master orchestrator (multi-agent)
│   │   ├── prometheus.ts     # Strategic planner
│   │   ├── oracle.ts         # Architecture & debugging
│   │   ├── librarian.ts      # Docs & code search
│   │   ├── hephaestus.ts     # Autonomous deep worker
│   │   └── explore.ts        # Fast codebase grep
│   ├── tools/                # Custom tools
│   │   ├── delegate.ts       # Task delegation with background support
│   │   ├── plan.ts           # Planning tool
│   │   ├── analyze.ts        # Code analysis tool
│   │   ├── search.ts         # Search tool
│   │   └── restrictions.ts   # Per-agent tool whitelists
│   ├── commands/             # Custom slash commands
│   │   ├── orchestrate.ts
│   │   ├── plan.ts
│   │   ├── debug.ts
│   │   ├── librarian.ts
│   │   ├── deep-work.ts
│   │   ├── explore.ts
│   │   ├── hooks.ts
│   │   ├── recovery.ts
│   │   ├── notifications.ts
│   │   └── dag.ts
│   ├── features/
│   │   ├── builtin-commands/ # Quick access tools
│   │   │   ├── commands.ts   # Status, quick task, search, plan
│   │   │   └── index.ts
│   │   ├── background-task/  # Background execution engine
│   │   │   ├── types.ts      # Task types & status
│   │   │   ├── concurrency.ts # Semaphore-based limiter
│   │   │   ├── manager.ts    # Task lifecycle & polling
│   │   │   └── index.ts
│   │   └── task-dag/         # Task dependency graphs & state machines
│   │       ├── manager.ts    # TaskDAGManager for dependency resolution
│   │       └── state-machine.ts # BoulderState for execution states
│   │   └── builtin-skills/   # Built-in skill definitions
│   │       └── agent-browser/ # Browser automation skill
│   ├── hooks/                # Lifecycle event hooks
│   │   ├── types.ts          # Hook events & definitions
│   │   ├── manager.ts        # HooksManager + built-in hooks
│   │   └── index.ts
│   ├── mailbox/              # Agent-to-agent messaging
│   │   ├── types.ts          # TeamMessage & types
│   │   ├── manager.ts        # TeamMailbox class
│   │   └── index.ts
│   ├── monitor/              # Context window monitoring
│   │   ├── context-monitor.ts # Token tracking & warnings
│   │   └── index.ts
│   ├── recovery/             # Session error recovery
│   │   ├── session-recovery.ts # Error detection & recovery strategies
│   │   └── index.ts
│   ├── notifications/        # Session notifications
│   │   ├── types.ts          # Notification types & priority
│   │   ├── manager.ts        # NotificationManager class
│   │   └── index.ts
│   ├── config/               # Configuration system
│   │   ├── schema.ts         # Config type definitions
│   │   ├── loader.ts         # JSON loading & validation
│   │   └── index.ts
│   ├── skills/               # Skills system
│   │   ├── types.ts          # Skill definitions
│   │   ├── manager.ts        # SkillsManager + built-in skills
│   │   ├── loader.ts         # Dynamic skill loading from directories
│   │   └── index.ts
│   ├── ui/                   # UI components
│   │   └── agent-list.ts
│   └── types.ts              # Shared types
├── ohmypiagents.json         # Sample config file
├── package.json
└── tsconfig.json
```

## Agent Roles

| Agent               | Role                                                               |
| ------------------- | ------------------------------------------------------------------ |
| **Sisyphus**        | Main orchestrator — plans, delegates, drives to completion         |
| **Sisyphus-Junior** | Focused executor — no delegation, direct execution                 |
| **Atlas**           | Master orchestrator — coordinates multiple agents                  |
| **Prometheus**      | Strategic planner — interviews, scopes, builds detailed plans      |
| **Oracle**          | Architecture analysis, bug tracing, debugging                      |
| **Librarian**       | Documentation search, codebase exploration                         |
| **Hephaestus**      | Autonomous deep worker — explores, researches, executes end-to-end |
| **Explore**         | Quick codebase grep and pattern finding                            |

## Skills

### Built-in Skills

14 skills loaded by default for Sisyphus:

- **`typescript-expert`** 📘 — Strict typing, generics, modern patterns
- **`testing-best-practices`** 🧪 — Unit tests, mocking, edge cases
- **`documentation-writer`** 📝 — Clear docs with examples
- **`security-auditor`** 🔒 — SQL injection, XSS, CSRF checks
- **`performance-optimizer`** ⚡ — Profiling, memoization, lazy loading
- **`git-workflow`** 🔀 — Conventional commits, atomic changes
- **`react-patterns`** ⚛️ — Modern React, hooks, composition
- **`api-design`** 🔌 — RESTful APIs, error handling, documentation
- **`database-optimization`** 🗄️ — Query optimization, indexing, caching
- **`docker-dev`** 🐳 — Efficient Dockerfiles, multi-stage builds
- **`nodejs-best-practices`** 🟢 — Async/await, error handling, logging
- **`error-handling`** 🛡️ — Custom errors, retry logic, graceful shutdown
- **`code-review`** 👁️ — Correctness, security, performance checks
- **`refactoring`** 🔧 — Incremental changes, extract methods, remove duplication
- **`agent-browser`** 🌐 — Browser automation with playwright-cli for web testing and data extraction

### Agent Browser Skill

Browser automation powered by [playwright-cli](https://playwright.dev/docs/cli). Install first:

```bash
npm install -g @playwright/cli
npx playwright install chromium
```

**Core workflow:**

1. **Navigate**: `playwright-cli open <url>`
2. **Snapshot**: `playwright-cli snapshot` (returns interactive elements with refs like `e1`, `e2`)
3. **Interact**: Use refs — `playwright-cli click e1`, `playwright-cli fill e1 "text"`
4. **Re-snapshot**: After navigation or DOM changes

**Capabilities:**

- Navigation: open, goto, back, forward, reload, close
- Interactions: click, fill, type, select, check, hover, drag, upload
- Data extraction: eval JavaScript on page, get element content
- Screenshots: full page, save to file
- DevTools: console messages, page errors
- Browser options: headed mode, Firefox/WebKit, persistent profiles

### Managing Skills

```
/skills list           # Show all skills and their status
/skills enable <name>  # Enable a skill
/skills disable <name> # Disable a skill
/skills stats          # Skills statistics
```

## Commands

| Command                   | Description                               |
| ------------------------- | ----------------------------------------- |
| `/orchestrate <task>`     | Activate Sisyphus to orchestrate the task |
| `/plan <task>`            | Activate Prometheus to plan the task      |
| `/debug <issue>`          | Activate Oracle to debug                  |
| `/librarian <query>`      | Search with Librarian                     |
| `/deep-work <goal>`       | Activate Hephaestus for autonomous work   |
| `/explore <pattern>`      | Quick codebase search                     |
| `/agents list`            | List all available agents                 |
| `/agents status`          | Show session stats                        |
| `/skills list`            | List all skills                           |
| `/skills enable <name>`   | Enable a skill                            |
| `/skills disable <name>`  | Disable a skill                           |
| `/skills stats`           | Skills statistics                         |
| `/restrictions`           | Show tool restrictions per agent          |
| `/hooks list`             | List all hooks                            |
| `/hooks enable <id>`      | Enable a hook                             |
| `/hooks disable <id>`     | Disable a hook                            |
| `/hooks stats`            | Hooks statistics                          |
| `/mailbox list`           | List mailbox messages                     |
| `/mailbox send <to> <c>`  | Send a message to an agent                |
| `/mailbox stats`          | Mailbox statistics                        |
| `/context_status`         | Check context window usage                |
| `/recovery list`          | View error history                        |
| `/recovery history`       | View recovery attempts                    |
| `/recovery stats`         | Recovery statistics                       |
| `/notifications list`     | View active notifications                 |
| `/notifications stats`    | Notification statistics                   |
| `/notifications dismiss`  | Dismiss notifications                     |
| `/dag list`               | List all task DAGs                        |
| `/dag create <id> <name>` | Create a new DAG                          |
| `/dag status <id>`        | Check DAG progress                        |
| `/dag stats`              | DAG statistics                            |

## Tools

The extension registers custom tools callable by the LLM:

### Core Tools

- **`delegate_task`** — Delegate subtasks to specialist agents (sync or background)
- **`create_plan`** — Build detailed execution plans with milestones
- **`analyze_code`** — Deep code analysis (security, performance, architecture)
- **`search_docs`** — Search documentation and codebase with file paths

### Background Task Tools

- **`get_task_output`** — Check results of completed background tasks
- **`cancel_task`** — Cancel running/pending background tasks
- **`list_tasks`** — List all tasks with optional status filter
- **`background_stats`** — Show concurrency slot usage and task counts

### Tool Restrictions

Each agent has a predefined whitelist of allowed tools:

| Agent               | Allowed Tools                                         |
| ------------------- | ----------------------------------------------------- |
| **Sisyphus**        | delegate_task, create_plan, analyze_code, search_docs |
| **Prometheus**      | create_plan, search_docs                              |
| **Oracle**          | analyze_code, search_docs                             |
| **Librarian**       | search_docs                                           |
| **Hephaestus**      | delegate_task, analyze_code, search_docs              |
| **Explore**         | search_docs                                           |
| **Sisyphus-Junior** | analyze_code, search_docs                             |

View restrictions with `/restrictions`.

### Session Persistence

Background tasks persist across extension reloads using pi's storage API:

```bash
/persistence list       # List all persisted tasks
/persistence stats      # Show persistence statistics
/persistence clear      # Clear all persisted tasks
```

Tasks are automatically saved when launched and restored when the extension reloads.

### Hooks System

Lifecycle event hooks allow custom behavior at extension boundaries. Built-in hooks:

- **task-reminder** — Remind agent of remaining tasks after tool calls
- **error-detector** — Log and track errors across the session
- **background-notification** — Send notifications for background task events
- **session-cleanup** — Clean up resources when session ends

Manage hooks with `/hooks list`, `/hooks enable <id>`, `/hooks disable <id>`, `/hooks stats`.

### Team Mailbox

Async agent-to-agent messaging enables coordinated multi-agent workflows:

```
mailbox_send(to="oracle", content="Why is the payment webhook failing?")
mailbox_read()          # Check for messages
mailbox_stats()         # View statistics
```

Manage via `/mailbox list`, `/mailbox send <to> <content>`, `/mailbox stats`.

### Context Monitor

Track token usage and receive warnings before hitting model limits:

```
context_status()  # Check current token usage
```

Supports configurable model token limits with warning (70%) and critical (90%) thresholds.

### Session Recovery

Auto-detect and recover from common agent errors:

- **empty_response** — Retry with clarified prompt
- **missing_tool_result** — Fallback to default
- **unavailable_tool** — Suggest alternative
- **context_overflow** — Compress and retry
- **rate_limit** — Wait and retry with backoff

View with `/recovery list`, `/recovery history`, `/recovery stats`.

### Session Notifications

Persistent sidebar notifications with priorities (low, normal, high, urgent) and types (info, warning, error, success, task, reminder, context, background):

```
/notifications list          # View active notifications
/notifications dismiss       # Dismiss all
/notifications acknowledge   # Acknowledge specific
```

## Configuration

Config resolution order: local (project) → global (`~/.pi/agent/ohmyagents.json`) → defaults.

**Global config** — `~/.pi/agent/ohmyagents.json` — auto-created on first load from extension defaults. Set per-agent `model` and `temperature` here to apply across all projects.

**Local config** — `ohmypiagents.json` in your project root — overrides global config for that project only.

```json
{
  "version": "1.0.0",
  "agents": {
    "sisyphus": {
      "model": "auto",
      "temperature": 0.2,
      "enabled": true
    },
    "prometheus": {
      "model": "auto",
      "temperature": 0.1,
      "enabled": true
    }
  },
  "background": {
    "maxConcurrent": 3,
    "timeout": 300000,
    "pollingIntervalMs": 2000,
    "taskTTL": 1800000
  },
  "browser_automation": {
    "enabled": true,
    "provider": "playwright-cli",
    "browser": "chromium",
    "headed": false
  },
  "defaults": {
    "orchestrator": "sisyphus",
    "planner": "prometheus",
    "debugger": "oracle"
  }
}
```

**Browser automation options:**
| Option | Type | Description |
| --- | --- | --- |
| `enabled` | boolean | Enable browser automation skill (default: false) |
| `provider` | string | Browser provider — currently only `playwright-cli` |
| `browser` | string | Browser engine: `chromium`, `firefox`, `webkit` (default: chromium) |
| `headed` | boolean | Show browser window for debugging (default: false) |

The loader searches for: `ohmypiagents.json`, `.ohmypiagents.json`, `ohmypiagents.config.json`.

### Per-Agent Model Override

Set a specific model for any agent (not `"auto"`):

```json
{
  "agents": {
    "sisyphus": {
      "model": "anthropic/claude-sonnet-4",
      "temperature": 0.2
    },
    "oracle": {
      "model": "openai-codex/gpt-5.4",
      "temperature": 0.3
    }
  }
}
```

When `model` is `"auto"` (default), the agent uses the current Pi default model.

## Inspiration

This project is inspired by [oh-my-openagent](https://github.com/code-yeongyu/oh-my-openagent), which describes itself as:

> "Heavily influenced by AmpCode and Claude Code. Every problem I hit, the fix is baked into this plugin."

oh-my-openagent brought specialized agents, skills, and orchestration to OpenCode. ohmypiagents brings the same philosophy to pi, using pi's native extension system.

## License

MIT
