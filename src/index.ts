/**
 * Oh My Pi Agents — Extension entry point
 *
 * An agent harness extension for pi, inspired by oh-my-openagent.
 *
 * Provides:
 * - 6 specialist agents: Sisyphus (orchestrator), Prometheus (planner),
 *   Oracle (debugger), Librarian (search), Hephaestus (deep worker), Explore (fast search)
 * - 4 custom tools: delegate_task, create_plan, analyze_code, search_docs
 * - 6 slash commands: /orchestrate, /plan, /debug, /librarian, /deep-work, /explore
 * - Session persistence for delegated tasks and plans
 */

import { Type } from "@earendil-works/pi-ai";
import { createDelegateTool } from "./tools/delegate.js";
import { createPlanTool } from "./tools/plan.js";
import { createAnalyzeTool } from "./tools/analyze.js";
import { createSearchTool } from "./tools/search.js";
import { createSearchCodebaseTool } from "./tools/search_codebase.js";
import { createDAGVisualizationTool } from "./tools/dag_visualize.js";
import { createAstGrepTool } from "./tools/ast_grep.js";
import { createLSPTool } from "./tools/lsp.js";
import { registerOrchestrateCommand } from "./commands/orchestrate.js";
import { registerPlanCommand } from "./commands/plan.js";
import { registerDebugCommand } from "./commands/debug.js";
import { registerLibrarianCommand } from "./commands/librarian.js";
import { registerDeepWorkCommand } from "./commands/deep-work.js";
import { registerExploreCommand } from "./commands/explore.js";
import { registerHooksCommand } from "./commands/hooks.js";
import { buildAgents } from "./agents/index.js";
import {
	BackgroundManager,
	setBgManagerLog,
} from "./features/background-task/index.js";
import { setPersistenceLog } from "./features/background-task/persistence.js";
import { loadConfig, ensureGlobalConfig } from "./config/index.js";
import { createDefaultSkillsManager, setSkillsLog } from "./skills/index.js";
import { createAgentBrowserSkill } from "./features/builtin-skills/agent-browser/index.js";
import { loadDynamicSkills } from "./skills/loader.js";
import { createDefaultRestrictionsManager } from "./tools/restrictions.js";
import { HooksManager, BUILT_IN_HOOKS, setHooksLog } from "./hooks/index.js";
import { createContextInjectorHook } from "./hooks/built-in/context-injector.js";
import { createDirectoryInjectorHook } from "./hooks/built-in/directory-injector.js";
import { createPreemptiveCompactionHook } from "./hooks/built-in/preemptive-compaction.js";
import { createDefaultMailbox } from "./mailbox/index.js";
import { ContextMonitor } from "./monitor/index.js";
import { createDefaultSessionRecovery } from "./recovery/index.js";
import { registerRecoveryCommand } from "./commands/recovery.js";
import {
	createDefaultNotificationManager,
	createNotificationScheduler,
	createTaskToastManager,
} from "./notifications/index.js";
import { registerNotificationsCommand } from "./commands/notifications.js";
import { registerDAGCommand } from "./commands/dag.js";
import { registerPersistenceCommand } from "./commands/persistence.js";
import { TaskDAGManager } from "./features/task-dag/manager.js";
import { registerBuiltinCommands } from "./features/builtin-commands/index.js";
import { registerSkillsRegisterCommand } from "./commands/skills-register.js";
import { createToolMetadataStore } from "./features/tool-metadata/store.js";
import { LogBuffer } from "./ui/log-buffer.js";
import { LogPanelComponent } from "./ui/log-panel.js";
import {
	registerRunCommand,
	registerChainCommand,
	registerParallelCommand,
	registerRunChainCommand,
	registerDoctorCommand,
} from "./commands/subagents.js";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

/** Extension state — persists across tool calls via session entries */
interface ExtensionState {
	tasks: Array<{
		id: string;
		agent: string;
		task: string;
		context?: string;
		status: "delegated" | "running" | "complete" | "error";
		createdAt: number;
	}>;
	plans: Array<{
		id: string;
		task: string;
		constraints?: string;
		status: "created" | "executing" | "complete" | "error";
		createdAt: number;
	}>;
	analyses: Array<{
		id: string;
		target: string;
		type: "security" | "performance" | "architecture" | "refactoring";
		status: string;
		findings?: string[];
		createdAt: number;
	}>;
	queries: Array<{
		id: string;
		query: string;
		type: "code" | "docs" | "pattern";
		status: string;
		results?: string[];
		createdAt: number;
	}>;
}

export default function (pi: ExtensionAPI) {
	// In-memory state (reconstructed from session entries on load)
	const state: ExtensionState = {
		tasks: [],
		plans: [],
		analyses: [],
		queries: [],
	};

	// ─── Log Buffer ─────────────────────────────────────────────────────────
	const logBuffer = new LogBuffer();

	// ─── Load Configuration ───────────────────────────────────────────────
	const config = loadConfig(process.cwd(), (level, message) =>
		logBuffer.add(level, message, "config"),
	);

	// Ensure global config exists (auto-create from extension defaults)
	ensureGlobalConfig(
		JSON.stringify(
			{
				version: "1.0.0",
				agents: {
					sisyphus: {
						label: "Sisyphus",
						icon: "🔨",
						model: "auto",
						temperature: 0.7,
						enabled: true,
					},
					prometheus: {
						label: "Prometheus",
						icon: "🔮",
						model: "auto",
						temperature: 0.5,
						enabled: true,
					},
					oracle: {
						label: "Oracle",
						icon: "👁️",
						model: "auto",
						temperature: 0.3,
						enabled: true,
					},
					librarian: {
						label: "Librarian",
						icon: "📚",
						model: "auto",
						temperature: 0.2,
						enabled: true,
					},
					hephaestus: {
						label: "Hephaestus",
						icon: "⚒️",
						model: "auto",
						temperature: 0.6,
						enabled: true,
					},
					explore: {
						label: "Explore",
						icon: "🔍",
						model: "auto",
						temperature: 0.4,
						enabled: true,
					},
				},
				background: {
					maxConcurrent: 3,
					timeout: 300000,
					pollingIntervalMs: 2000,
					taskTTL: 1800000,
				},
				defaults: {
					orchestrator: "sisyphus",
					planner: "prometheus",
					debugger: "oracle",
				},
			},
			null,
			2,
		),
		(level, message) => logBuffer.add(level, message, "config"),
	);

	// ─── Build Agents with Config Overrides ───────────────────────────────
	const agents = buildAgents([], config);

	// ─── Skills Manager ───────────────────────────────────────────────────
	setSkillsLog((level, message) => logBuffer.add(level, message, "skills"));
	const skillsManager = createDefaultSkillsManager();

	// Load agent-browser skill (browser automation)
	const browserSkill = createAgentBrowserSkill();
	skillsManager.load(browserSkill, "sisyphus");
	logBuffer.add(
		"info",
		`${skillsManager.getStats().enabled} skills enabled`,
		"skills",
	);

	// ─── Tool Restrictions Manager ────────────────────────────────────────
	const restrictionsManager = createDefaultRestrictionsManager();
	logBuffer.add(
		"info",
		`${restrictionsManager.getStats().restricted} agents restricted`,
		"restrictions",
	);

	// ─── Context Monitor ──────────────────────────────────────────────────
	const contextMonitor = new ContextMonitor();
	logBuffer.add("info", "Context monitor initialized", "monitor");

	// ─── Hooks Manager ────────────────────────────────────────────────────
	setHooksLog((level, message) => logBuffer.add(level, message, "hooks"));
	const hooksManager = new HooksManager();
	hooksManager.registerBatch(BUILT_IN_HOOKS);

	// Wire real hook factories
	const contextInjector = createContextInjectorHook();
	hooksManager.register(contextInjector);

	const directoryInjector = createDirectoryInjectorHook();
	hooksManager.register(directoryInjector);

	const preemptiveCompaction = createPreemptiveCompactionHook({
		getUsage: () => contextMonitor.getStatus(),
	});
	hooksManager.register(preemptiveCompaction);
	logBuffer.add(
		"info",
		`${hooksManager.getStats().enabled} hooks enabled`,
		"hooks",
	);

	// ─── Team Mailbox ─────────────────────────────────────────────────────
	const mailbox = createDefaultMailbox();
	mailbox.setLog((level, message) => logBuffer.add(level, message, "mailbox"));
	logBuffer.add("info", "Team mailbox initialized", "mailbox");

	// ─── Session Recovery ─────────────────────────────────────────────────
	const sessionRecovery = createDefaultSessionRecovery();
	logBuffer.add("info", "Session recovery initialized", "recovery");

	// ─── Session Notifications ────────────────────────────────────────────
	const notificationManager = createDefaultNotificationManager(logBuffer);
	logBuffer.add("info", "Session notifications initialized", "notifications");

	// ─── Notification Enhancements ────────────────────────────────────────
	const notificationScheduler = createNotificationScheduler();
	const taskToastManager = createTaskToastManager(notificationManager);

	// Wire scheduler to mark activity on tool calls
	pi.on("tool_call", (_event: any, ctx: any) => {
		notificationScheduler.markSessionActivity(ctx.sessionId || "unknown");
	});
	// Schedule idle notification after session starts
	pi.on("session_start", async (_event: any, ctx: any) => {
		notificationScheduler.scheduleIdleNotification(
			ctx.sessionId || "unknown",
			async (title, message, priority) => {
				notificationManager.create(title, message, {
					type: "reminder" as any,
					priority,
				});
			},
		);
	});

	// ─── Task DAG & State Machine ─────────────────────────────────────────
	const dagManager = new TaskDAGManager();
	logBuffer.add("info", "Task DAG manager initialized", "dag");

	// ─── Dynamic Skill Loader ─────────────────────────────────────────────
	const dynamicSkills = loadDynamicSkills({}, process.cwd());
	if (dynamicSkills.length > 0) {
		logBuffer.add(
			"info",
			`Loaded ${dynamicSkills.length} dynamic skill(s)`,
			"skills-loader",
		);
	}

	// ─── Community Skill Registry ─────────────────────────────────────────
	logBuffer.add("info", "Community skill registry initialized", "skills");

	// ─── Tool Metadata Store ──────────────────────────────────────────────
	const toolMetadataStore = createToolMetadataStore();
	logBuffer.add("info", "Tool metadata store initialized", "metadata");

	// Wire tool metadata store to hooks for tool_after_call events
	hooksManager.register({
		id: "tool-metadata-recorder",
		name: "Tool Metadata Recorder",
		description:
			"Records tool execution metadata (duration, errors, frequency) for analytics",
		events: ["tool_after_call"],
		priority: 500,
		handler: async (_event, context) => {
			const toolName = context.data?.toolName as string | undefined;
			const duration = context.data?.duration as number | undefined;
			const error = context.data?.error as string | undefined;
			if (toolName) {
				toolMetadataStore.recordMetadata({
					tool: toolName,
					sessionId: context.sessionId || "unknown",
					callId: (context.data?.callId as string) || String(Date.now()),
					inputSize: 0,
					outputSize: 0,
					duration: duration ?? 0,
					success: !error,
					error,
				});
			}
			return { shouldContinue: true };
		},
	});

	// ─── Background Manager ───────────────────────────────────────────────
	// ─── Background Manager ───────────────────────────────────────────────
	setBgManagerLog((level, message) =>
		logBuffer.add(level, message, "background"),
	);
	setPersistenceLog((level, message) =>
		logBuffer.add(level, message, "persistence"),
	);
	const backgroundManager = new BackgroundManager(process.cwd(), {
		maxConcurrent: config.background.maxConcurrent || 3,
		pollingIntervalMs: config.background.pollingIntervalMs || 2000,
		taskTTL: config.background.taskTTL || 30 * 60 * 1000, // 30 minutes
	});

	// Initialize background task persistence
	// Uses pi's extension storage to save/restore tasks across reloads
	const storage = (pi as any).storage;
	if (storage) {
		backgroundManager.initializePersistence(storage);
	}

	// Wire hooks manager to background manager for lifecycle events
	backgroundManager.setHooksManager(hooksManager);

	// ─── Restore state from session entries on startup ───
	function restoreState(ctx: any) {
		for (const entry of ctx.sessionManager.getEntries()) {
			if (entry.type === "custom") {
				switch (entry.customType) {
					case "ohmypiagents-task":
						state.tasks.push(entry.data as any);
						break;
					case "ohmypiagents-plan":
						state.plans.push(entry.data as any);
						break;
					case "ohmypiagents-analysis":
						state.analyses.push(entry.data as any);
						break;
					case "ohmypiagents-query":
						state.queries.push(entry.data as any);
						break;
				}
			}
		}
	}

	pi.on("session_start", (_event: any, ctx: any) => restoreState(ctx));
	pi.on("session_tree", (_event: any, ctx: any) => restoreState(ctx));

	// ─── Register custom tools ───
	pi.registerTool(createDelegateTool(state, backgroundManager));
	pi.registerTool(createPlanTool(state));
	pi.registerTool(createAnalyzeTool(state));
	pi.registerTool(createSearchTool(state));
	pi.registerTool(createSearchCodebaseTool());

	// ─── Register AST-Grep and LSP tools ──────────────────────────────────
	const astGrepTool = createAstGrepTool();
	pi.registerTool({
		name: astGrepTool.id,
		label: astGrepTool.name,
		description: astGrepTool.description,
		promptSnippet: "Search code using AST patterns",
		promptGuidelines: ["Use ast_grep for semantic code search"],
		parameters: Type.Object({
			pattern: Type.String({
				description:
					"AST pattern to search for (e.g., 'function $NAME() { $$$BODY }')",
			}),
			lang: Type.String({
				description:
					"Programming language (e.g., 'typescript', 'python', 'rust')",
			}),
			paths: Type.Array(Type.String(), {
				description: "Specific files or folders to search",
			}),
			selector: Type.String({
				description: "Extract specific AST node kind (e.g., 'name', 'body')",
			}),
			context: Type.Number({
				description: "Show N lines before/after each match",
			}),
		}),
		execute: async (_toolCallId: string, params: any) => {
			const result = await astGrepTool.handler(params, process.cwd());
			return {
				content: [{ type: "text" as const, text: result }],
				details: { found: true },
			};
		},
	});

	const lspTool = createLSPTool();
	pi.registerTool({
		name: lspTool.id,
		label: lspTool.name,
		description: lspTool.description,
		promptSnippet: "Language server protocol integration for code navigation",
		promptGuidelines: ["Use lsp for code navigation and symbol lookup"],
		parameters: Type.Object({
			operation: Type.String({
				description:
					"Operation: documentSymbols, references, hover, definition",
			}),
			filePath: Type.String({
				description: "File path to query",
			}),
			line: Type.Number({
				description: "Line number (1-based)",
			}),
			character: Type.Number({
				description: "Character offset (1-based)",
			}),
			query: Type.String({
				description: "Symbol name to search",
			}),
		}),
		execute: async (_toolCallId: string, params: any) => {
			const result = await lspTool.handler(params, process.cwd());
			return {
				content: [{ type: "text" as const, text: result }],
				details: { found: true },
			};
		},
	});

	// ─── Register background task tools ───────────────────────────────────
	pi.registerTool({
		name: "get_task_output",
		label: "Get Task Output",
		description:
			"Get the output/result of a completed background task. Use this to check on delegated tasks.",
		promptSnippet: "Get the output/result of a completed background task",
		promptGuidelines: [
			"Use get_task_output to check on background task results",
			"Requires the task ID from delegate_task response",
		],
		parameters: Type.Object({
			taskId: Type.String({
				description: "The background task ID (e.g., 'bg_abc12345')",
			}),
		}),
		execute: async (_toolCallId: string, params: { taskId: string }) => {
			const task = backgroundManager.getOutput({ taskId: params.taskId });
			if (!task) {
				return {
					content: [
						{
							type: "text" as const,
							text: `Task '${params.taskId}' not found.`,
						},
					],
					details: { taskId: params.taskId, found: false } as any,
				};
			}
			const statusIcon =
				task.status === "completed"
					? "✓"
					: task.status === "error"
						? "✗"
						: task.status === "cancelled"
							? "⊘"
							: "⟳";
			return {
				content: [
					{
						type: "text" as const,
						text: `${statusIcon} Task ${params.taskId}: ${task.status}\nAgent: ${task.agent}\nDescription: ${task.description}${task.result ? `\n\nResult:\n${task.result}` : ""}${task.error ? `\n\nError: ${task.error}` : ""}`,
					},
				],
				details: {
					taskId: params.taskId,
					found: true,
					status: task.status,
				} as any,
			};
		},
	});

	pi.registerTool({
		name: "cancel_task",
		label: "Cancel Task",
		description:
			"Cancel a running or pending background task. Cannot cancel completed tasks.",
		promptSnippet: "Cancel a running or pending background task",
		promptGuidelines: [
			"Use cancel_task to stop a background task that's no longer needed",
			"Cannot cancel already completed tasks",
		],
		parameters: Type.Object({
			taskId: Type.String({
				description: "The background task ID to cancel",
			}),
		}),
		execute: async (_toolCallId: string, params: { taskId: string }) => {
			const success = await backgroundManager.cancel({
				taskId: params.taskId,
			});
			if (success) {
				return {
					content: [
						{
							type: "text",
							text: `Task '${params.taskId}' has been cancelled.`,
						},
					],
					details: { taskId: params.taskId, cancelled: true },
				};
			}
			return {
				content: [
					{
						type: "text",
						text: `Task '${params.taskId}' could not be cancelled (may already be completed or not found).`,
					},
				],
				details: { taskId: params.taskId, cancelled: false },
			};
		},
	});

	pi.registerTool({
		name: "list_tasks",
		label: "List Tasks",
		description: "List all background tasks with optional filters by status.",
		promptSnippet: "List all background tasks with optional filters",
		promptGuidelines: [
			"Use list_tasks to see all active and completed background tasks",
			"Filter by status: pending, running, completed, error, cancelled",
		],
		parameters: Type.Object({
			status: Type.Optional(
				Type.String({
					description:
						"Filter by status: pending, running, completed, error, cancelled",
				}),
			),
		}),
		execute: async (_toolCallId: string, params: { status?: string }) => {
			const tasks = backgroundManager.list({ status: params.status as any });
			if (tasks.length === 0) {
				return {
					content: [{ type: "text", text: "No tasks found." }],
					details: { count: 0 },
				};
			}
			const lines = tasks.map((t) => {
				const icon =
					t.status === "completed"
						? "✓"
						: t.status === "running"
							? "⟳"
							: t.status === "error"
								? "✗"
								: t.status === "cancelled"
									? "⊘"
									: "·";
				return `  ${icon} ${t.id} — ${t.agent} — ${t.status} — ${t.description}`;
			});
			return {
				content: [
					{
						type: "text",
						text: `Found ${tasks.length} task(s):\n\n${lines.join("\n")}`,
					},
				],
				details: { count: tasks.length },
			};
		},
	});

	pi.registerTool({
		name: "background_stats",
		label: "Background Stats",
		description:
			"Get statistics about the background task system — total tasks, running, pending, concurrency slots.",
		promptSnippet: "Get statistics about the background task system",
		promptGuidelines: [
			"Use background_stats to monitor the background task system",
			"Shows concurrency slot usage and task counts by status",
		],
		parameters: Type.Object({}),
		execute: async () => {
			const stats = backgroundManager.getStats();
			const slotLines = Array.from(stats.concurrencySlots.entries()).map(
				([key, slot]) =>
					`    ${key}: ${slot.active} active, ${slot.queued} queued`,
			);
			return {
				content: [
					{
						type: "text",
						text: `Background Task System Stats:\n\n  Total: ${stats.total}\n  Pending: ${stats.pending}\n  Running: ${stats.running}\n  Completed: ${stats.completed}\n  Error: ${stats.error}\n  Cancelled: ${stats.cancelled}\n\nConcurrency Slots:\n${slotLines.join("\n") || "  (none)"}`,
					},
				],
				details: { stats },
			};
		},
	});

	// Persist state after tool execution
	pi.on("tool_result", (_event: any, ctx: any) => {
		// Reconstruct state from entries (branch-safe pattern from todo.ts)
		state.tasks = [];
		state.plans = [];
		state.analyses = [];
		state.queries = [];
		for (const entry of ctx.sessionManager.getEntries()) {
			if (entry.type === "custom") {
				switch (entry.customType) {
					case "ohmypiagents-task":
						state.tasks.push(entry.data as any);
						break;
					case "ohmypiagents-plan":
						state.plans.push(entry.data as any);
						break;
					case "ohmypiagents-analysis":
						state.analyses.push(entry.data as any);
						break;
					case "ohmypiagents-query":
						state.queries.push(entry.data as any);
						break;
				}
			}
		}
	});

	// ─── Register slash commands ───
	registerOrchestrateCommand(pi);
	registerPlanCommand(pi);
	registerDebugCommand(pi);
	registerLibrarianCommand(pi);
	registerDeepWorkCommand(pi);
	registerExploreCommand(pi);
	registerHooksCommand(pi, hooksManager);

	// ─── Register subagent slash commands ─────────────────────────────────
	registerRunCommand(pi);
	registerChainCommand(pi);
	registerParallelCommand(pi);
	registerRunChainCommand(pi);
	registerDoctorCommand(pi);

	// Register DAG visualization tool
	const dagVisualizeTool = createDAGVisualizationTool(dagManager);
	pi.registerTool(dagVisualizeTool);
	registerRecoveryCommand(pi, sessionRecovery);
	registerNotificationsCommand(pi, notificationManager);
	registerDAGCommand(pi, dagManager);
	registerPersistenceCommand(pi, backgroundManager);

	// ─── Register /skills command ─────────────────────────────────────────
	pi.registerCommand("skills", {
		description: "Manage skills — list, enable, disable available skills",
		handler: async (args: string, ctx: any) => {
			const subCommand = args.trim().toLowerCase();
			const stats = skillsManager.getStats();

			if (subCommand === "list" || subCommand === "") {
				// Show all skills with their status
				const skillLines = Array.from(
					skillsManager["registry"].skills.values(),
				).map(
					(s) =>
						`${s.enabled ? "✓" : "✗"} ${s.icon || "⚡"} ${s.name.padEnd(25)} — ${s.description}`,
				);
				ctx.ui.notify(
					`\nSkills (${stats.enabled} enabled, ${stats.disabled} disabled):\n${skillLines.join("\n")}\n`,
					"info",
				);
			} else if (subCommand === "enable" || subCommand.startsWith("enable ")) {
				const skillName = subCommand.replace("enable ", "").trim();
				if (skillName) {
					const success = skillsManager.enable(skillName);
					ctx.ui.notify(
						success
							? `Skill '${skillName}' enabled.`
							: `Skill '${skillName}' not found.`,
						success ? "success" : "warning",
					);
				} else {
					ctx.ui.notify("Usage: /skills enable <skill-name>", "warning");
				}
			} else if (
				subCommand === "disable" ||
				subCommand.startsWith("disable ")
			) {
				const skillName = subCommand.replace("disable ", "").trim();
				if (skillName) {
					const success = skillsManager.disable(skillName);
					ctx.ui.notify(
						success
							? `Skill '${skillName}' disabled.`
							: `Skill '${skillName}' not found.`,
						success ? "success" : "warning",
					);
				} else {
					ctx.ui.notify("Usage: /skills disable <skill-name>", "warning");
				}
			} else if (subCommand === "stats") {
				ctx.ui.notify(
					`\nSkills Statistics:\n  Total: ${stats.total}\n  Enabled: ${stats.enabled}\n  Disabled: ${stats.disabled}\n  By Category: ${JSON.stringify(stats.byCategory)}\n`,
					"info",
				);
			} else {
				ctx.ui.notify(
					"Usage: /skills list | /skills enable <name> | /skills disable <name> | /skills stats",
					"warning",
				);
			}
		},
	});

	// ─── Register /skills register command (Community Skill Marketplace) ───
	registerSkillsRegisterCommand(pi);

	// ─── Register Builtin Commands ───────────────────────────────────────
	registerBuiltinCommands(pi, {
		skillsManager,
		dagManager,
		backgroundManager,
		state,
		contextMonitor,
		hooksManager,
		notificationManager,
		mailbox,
		agents,
	});
	// ─── Register /agents status command ───
	pi.registerCommand("agents", {
		description: "Show active agents and their status",
		handler: async (args: string, ctx: any) => {
			const subCommand = args.trim().toLowerCase();

			if (subCommand === "list" || subCommand === "") {
				// Show all available agents
				const agentList = Object.values(agents)
					.map(
						(a) =>
							`  ${a.icon} ${a.label.padEnd(12)} — ${a.name} (${a.model === "auto" ? "auto" : a.model})`,
					)
					.join("\n");

				ctx.ui.notify(`\nAvailable Agents:\n${agentList}\n`, "info");
			} else if (subCommand === "status") {
				// Show current session stats
				const entries = ctx.sessionManager.getEntries();
				const toolCalls = entries.filter(
					(e: any) => e.type === "toolCall",
				).length;
				const toolResults = entries.filter(
					(e: any) => e.type === "toolResult",
				).length;
				const messages = entries.filter(
					(e: any) => e.type === "message",
				).length;

				ctx.ui.notify(
					`\nSession Stats:\n  Messages: ${messages}\n  Tool calls: ${toolCalls}\n  Tool results: ${toolResults}\n`,
					"info",
				);
			} else {
				ctx.ui.notify("Usage: /agents list  |  /agents status", "warning");
			}
		},
	});

	// ─── Register skills registry tool (for agents) ───────────────────────
	pi.registerTool({
		name: "skills_registry",
		label: "Skills Registry",
		description: "Query available skills and their instructions for agent use.",
		promptSnippet: "Query available skills and their instructions",
		promptGuidelines: [
			"Use skills_registry to discover available skills before starting work",
			"Skills provide domain-specific capabilities and instructions",
		],
		parameters: Type.Object({
			skillName: Type.Optional(
				Type.String({
					description:
						"Optional skill name to get details for. Omit to list all skills.",
				}),
			),
		}),
		execute: async (_toolCallId: string, params: { skillName?: string }) => {
			if (params.skillName) {
				const skill = skillsManager.get(params.skillName);
				if (!skill) {
					return {
						content: [
							{
								type: "text" as const,
								text: `Skill '${params.skillName}' not found.`,
							},
						],
						details: { found: false } as any,
					};
				}
				return {
					content: [
						{
							type: "text" as const,
							text: `### ${skill.icon || "⚡"} ${skill.name}\n${skill.description}\n\nInstructions:\n${skill.instructions}${skill.category ? `\n\nCategory: ${skill.category}` : ""}${skill.enabled === false ? "\n\nStatus: Disabled" : ""}`,
						},
					],
					details: { found: true, skillName: skill.name } as any,
				};
			}
			// List all skills
			const stats = skillsManager.getStats();
			const allSkills = Array.from(skillsManager["registry"].skills.values());
			const lines = allSkills.map(
				(s) =>
					`${s.enabled ? "✓" : "✗"} ${s.icon || "⚡"} ${s.name.padEnd(25)} — ${s.description}${s.category ? ` (${s.category})` : ""}`,
			);
			return {
				content: [
					{
						type: "text" as const,
						text: `Skills Registry (${stats.enabled} enabled, ${stats.disabled} disabled, ${stats.total} total):\n\n${lines.join("\n")}`,
					},
				],
				details: { total: stats.total, enabled: stats.enabled } as any,
			};
		},
	});

	// ─── Register context monitor tool ────────────────────────────────────
	pi.registerTool({
		name: "context_status",
		label: "Context Status",
		description:
			"Check current context window usage — token count, percentage, and status.",
		promptSnippet: "Check current context window usage",
		promptGuidelines: [
			"Use context_status to monitor token usage",
			"Shows current tokens, max tokens, and usage percentage",
		],
		parameters: Type.Object({}),
		execute: async () => {
			const status = contextMonitor.getStatus();
			const percentage = (status.usagePercentage * 100).toFixed(1);
			const icon =
				status.status === "critical"
					? "🔴"
					: status.status === "warning"
						? "🟡"
						: "🟢";
			return {
				content: [
					{
						type: "text" as const,
						text: `${icon} Context Window: ${status.currentTokens.toLocaleString()} / ${status.maxTokens.toLocaleString()} tokens (${percentage}%) — ${status.status.toUpperCase()}\n\nTokens remaining: ${status.tokensRemaining.toLocaleString()}\nModel: ${contextMonitor["currentModel"]}\nMessages tracked: ${contextMonitor.messageCount}\nAvg message size: ${contextMonitor.averageMessageSize} tokens`,
					},
				],
				details: { status } as any,
			};
		},
	});

	// ─── Register team mailbox tools ──────────────────────────────────────
	pi.registerTool({
		name: "mailbox_send",
		label: "Send Mailbox Message",
		description:
			"Send a message to another agent via the team mailbox. Agents can communicate asynchronously.",
		promptSnippet: "Send a message to another agent via the team mailbox",
		promptGuidelines: [
			"Use mailbox_send to communicate with other agents",
			"Use to='*' for broadcast to all agents",
		],
		parameters: Type.Object({
			to: Type.String({
				description: "Recipient agent name or '*' for broadcast",
			}),
			content: Type.String({
				description: "Message content",
			}),
			type: Type.Optional(
				Type.String({
					description:
						"Message type: command, response, status, question, answer, result, notification",
				}),
			),
		}),
		execute: async (
			_toolCallId: string,
			params: { to: string; content: string; type?: string },
		) => {
			const from = "sisyphus"; // Default sender
			const message = mailbox.send(
				from,
				params.to,
				params.content,
				(params.type as any) || "notification",
			);
			return {
				content: [
					{
						type: "text" as const,
						text: `Message sent to ${params.to}: ${message.content}\nID: ${message.id}`,
					},
				],
				details: { messageId: message.id, sent: true } as any,
			};
		},
	});

	pi.registerTool({
		name: "mailbox_read",
		label: "Read Mailbox",
		description:
			"Read messages from the team mailbox. Shows unread messages by default.",
		promptSnippet: "Read messages from the team mailbox",
		promptGuidelines: [
			"Use mailbox_read to check for messages from other agents",
			"Messages are automatically marked as read",
		],
		parameters: Type.Object({
			agent: Type.Optional(
				Type.String({
					description: "Agent to read messages for (defaults to current agent)",
				}),
			),
			unreadOnly: Type.Optional(
				Type.Boolean({
					description: "Only show unread messages",
				}),
			),
			limit: Type.Optional(
				Type.Number({
					description: "Maximum number of messages to return",
				}),
			),
		}),
		execute: async (
			_toolCallId: string,
			params: { agent?: string; unreadOnly?: boolean; limit?: number },
		) => {
			const agent = params.agent || "sisyphus";
			const messages = mailbox.list(agent, {
				unreadOnly: params.unreadOnly,
				limit: params.limit,
			});
			if (messages.length === 0) {
				return {
					content: [{ type: "text" as const, text: "No messages found." }],
					details: { count: 0 } as any,
				};
			}
			const lines = messages.map((m) => {
				const icon = m.read ? "" : "📬 ";
				return `${icon}[${m.type}] ${m.from} → ${m.to}: ${m.content.slice(0, 150)}`;
			});
			return {
				content: [
					{
						type: "text" as const,
						text: `Mailbox (${messages.length} messages):\n\n${lines.join("\n")}`,
					},
				],
				details: { count: messages.length } as any,
			};
		},
	});

	pi.registerTool({
		name: "mailbox_stats",
		label: "Mailbox Stats",
		description:
			"Get statistics about the team mailbox — total messages, by agent, by type.",
		promptSnippet: "Get statistics about the team mailbox",
		promptGuidelines: ["Use mailbox_stats to monitor team communication"],
		parameters: Type.Object({}),
		execute: async () => {
			const stats = mailbox.getStats();
			const byAgentLines = Object.entries(stats.byAgent)
				.map(
					([agent, data]) =>
						`    ${agent}: ${data.sent} sent, ${data.received} received`,
				)
				.join("\n");
			const byTypeLines = Object.entries(stats.byType)
				.filter(([, count]) => count > 0)
				.map(([type, count]) => `    ${type}: ${count}`)
				.join("\n");
			return {
				content: [
					{
						type: "text" as const,
						text: `Team Mailbox Stats:\n\n  Total: ${stats.total}\n  Unread: ${stats.unread}\n\nBy Agent:\n${byAgentLines || "  (none)"}\n\nBy Type:\n${byTypeLines || "  (none)"}`,
					},
				],
				details: { stats } as any,
			};
		},
	});

	// ─── Register /restrictions command ───────────────────────────────────
	pi.registerCommand("restrictions", {
		description: "Show tool restrictions per agent",
		handler: async (_args: string, ctx: any) => {
			const restrictions = restrictionsManager.getAll();
			const lines = Object.entries(restrictions).map(
				([agent, tools]) =>
					`  ${agent.padEnd(20)} — ${tools.join(", ") || "(none)"}`,
			);
			ctx.ui.notify(`\nTool Restrictions:\n${lines.join("\n")}\n`, "info");
		},
	});

	// ─── Register /logs command ───────────────────────────────────────────
	pi.registerCommand("logs", {
		description: "View extension logs in an interactive panel",
		handler: async (_args: string, ctx: any) => {
			const stats = logBuffer.getStats();
			if (stats.total === 0) {
				ctx.ui.notify("\nNo log entries yet.\n", "info");
				return;
			}

			const subCommand = _args.trim().toLowerCase();
			if (subCommand === "clear") {
				logBuffer.clear();
				ctx.ui.notify("\nLog buffer cleared.\n", "success");
				return;
			}

			if (subCommand === "list" || subCommand === "") {
				// Show last 20 as a quick notify
				const entries = logBuffer.getMessages(undefined, 20);
				const lines = entries
					.map((e) => {
						const icon =
							e.level === "error"
								? "✗"
								: e.level === "warning"
									? "⚠"
									: e.level === "info"
										? "✓"
										: "·";
						return `  ${icon} [${e.source}] ${e.message}`;
					})
					.join("\n");
				ctx.ui.notify(
					`\nLast ${entries.length} of ${stats.total} log entries:\n${lines}\n`,
					"info",
				);
				return;
			}

			// Default: open interactive log panel
			ctx.ui.custom(
				(tui: any, theme: any, _keybindings: any, done: () => void) => {
					const panel = new LogPanelComponent(
						logBuffer,
						theme,
						() => {
							done();
						},
						100,
					);
					tui.showOverlay(panel);
				},
			);
		},
	});

	// ─── Hook event listeners ─────────────────────────────────────────────
	pi.on("session_start", async (_event: any, ctx: any) => {
		await hooksManager.execute("session_start", {
			sessionId: ctx.sessionId || "unknown",
		});
	});

	pi.on("tool_result", async (_event: any, ctx: any) => {
		await hooksManager.execute("tool_after_call", {
			sessionId: ctx.sessionId || "unknown",
			tool: ctx.toolName || "unknown",
		});
		// Create notification on tool errors
		if (ctx.error) {
			notificationManager.create(
				`Tool Error: ${ctx.toolName || "unknown"}`,
				ctx.error.slice(0, 200),
				{ type: "error", priority: "high" },
			);
			await hooksManager.execute("error", {
				sessionId: ctx.sessionId || "unknown",
				data: { error: ctx.error.slice(0, 500) },
			});
		}
	});

	pi.on("tool_call", async (_event: any, ctx: any) => {
		await hooksManager.execute("tool_before_call", {
			sessionId: ctx.sessionId || "unknown",
			tool: ctx.toolName || "unknown",
		});
	});

	// Additional hook listeners for available pi events
	pi.on("agent_start", async (_event: any, ctx: any) => {
		await hooksManager.execute("agent_before_run", {
			sessionId: ctx.sessionId || "unknown",
		});
	});

	pi.on("agent_end", async (_event: any, ctx: any) => {
		await hooksManager.execute("agent_after_run", {
			sessionId: ctx.sessionId || "unknown",
		});
	});

	pi.on("turn_start", async (_event: any, ctx: any) => {
		await hooksManager.execute("session_start", {
			sessionId: ctx.sessionId || "unknown",
			data: { turnIndex: (_event as any)?.turnIndex },
		});
	});

	pi.on("turn_end", async (_event: any, ctx: any) => {
		await hooksManager.execute("session_end", {
			sessionId: ctx.sessionId || "unknown",
			data: { turnIndex: (_event as any)?.turnIndex },
		});
	});

	pi.on("tool_execution_start", async (_event: any, ctx: any) => {
		await hooksManager.execute("tool_before_call", {
			sessionId: ctx.sessionId || "unknown",
			tool: _event.toolName || "unknown",
			data: { toolCallId: _event.toolCallId },
		});
	});

	pi.on("tool_execution_end", async (_event: any, ctx: any) => {
		await hooksManager.execute("tool_after_call", {
			sessionId: ctx.sessionId || "unknown",
			tool: _event.toolName || "unknown",
			data: { toolCallId: _event.toolCallId, isError: _event.isError },
		});
		// Fire error hook for failed tool executions
		if (_event.isError) {
			await hooksManager.execute("error", {
				sessionId: ctx.sessionId || "unknown",
				data: { error: `Tool execution failed: ${_event.toolName}` },
			});
		}
	});

	pi.on("session_before_compact", async (_event: any, ctx: any) => {
		await hooksManager.execute("compaction_before", {
			sessionId: ctx.sessionId || "unknown",
		});
	});

	pi.on("session_compact", async (_event: any, ctx: any) => {
		await hooksManager.execute("compaction_after", {
			sessionId: ctx.sessionId || "unknown",
		});
	});

	pi.on("session_shutdown", async (_event: any, ctx: any) => {
		await hooksManager.execute("session_end", {
			sessionId: ctx.sessionId || "unknown",
			data: { reason: _event.reason },
		});
	});

	// ─── Notification triggers ──────────────────────────────────────────
	// Welcome notification on session start
	pi.on("session_start", async (_event: any, _ctx: any) => {
		notificationManager.create(
			"Oh My Pi Agents Ready",
			"8 agents, 14 skills, background execution, and more — use /help for commands.",
			{ type: "info", priority: "normal" },
		);
	});

	// Context warnings → notifications
	contextMonitor.setWarningCallback((status) => {
		notificationManager.contextWarning(status.currentTokens, status.maxTokens);
	});
	contextMonitor.setCriticalCallback((status) => {
		notificationManager.contextWarning(status.currentTokens, status.maxTokens);
	});

	// Background task completion → notifications
	// BackgroundManager uses a notifications map keyed by task ID
	// We register callbacks that fire when tasks complete/error
	const bgNotifications: Map<
		string,
		Array<(task: any) => void>
	> = backgroundManager["notifications"] as any;
	if (bgNotifications) {
		// Register a listener that creates notifications for all tasks
		const bgNotifKey = "ohmypiagents-notifications";
		bgNotifKey &&
			bgNotifications.set(bgNotifKey, [
				(task: any) => {
					const status =
						task.status === "completed"
							? "completed"
							: task.status === "error"
								? "error"
								: task.status === "cancelled"
									? "cancelled"
									: "started";
					notificationManager.backgroundTask(
						task.id,
						status,
						task.task.slice(0, 100),
					);
					// Also update toast
					if (status === "completed" || status === "error") {
						taskToastManager.dismissToast(task.id);
					} else {
						taskToastManager.createToast(task.id, task.task.slice(0, 100));
					}
				},
			]);
	}

	// ─── Register /mailbox command ────────────────────────────────────────
	pi.registerCommand("mailbox", {
		description: "Manage team mailbox — list, send, view messages",
		handler: async (args: string, ctx: any) => {
			const subCommand = args.trim().toLowerCase();
			const stats = mailbox.getStats();

			if (subCommand === "list" || subCommand === "") {
				const messages = mailbox.list("sisyphus", { limit: 10 });
				if (messages.length === 0) {
					ctx.ui.notify("\nNo messages found.\n", "info");
				} else {
					const lines = messages.map((m) => {
						const icon = m.read ? "" : "📬 ";
						return `${icon}[${m.type}] ${m.from} → ${m.to}: ${m.content.slice(0, 100)}`;
					});
					ctx.ui.notify(
						`\nMailbox (${stats.total} total, ${stats.unread} unread):\n${lines.join("\n")}\n`,
						"info",
					);
				}
			} else if (subCommand === "stats") {
				const byTypeLines = Object.entries(stats.byType)
					.filter(([, count]) => count > 0)
					.map(([type, count]) => `    ${type}: ${count}`)
					.join("\n");
				ctx.ui.notify(
					`\nMailbox Statistics:\n  Total: ${stats.total}\n  Unread: ${stats.unread}\n\nBy Type:\n${byTypeLines}\n`,
					"info",
				);
			} else if (subCommand.startsWith("send ")) {
				const parts = subCommand.replace("send ", "").split(" ", 2);
				if (parts.length >= 2) {
					const to = parts[0];
					const content = parts.slice(1).join(" ");
					const message = mailbox.send("user", to, content, "command");
					ctx.ui.notify(
						`Message sent to ${to}: ${message.content}\nID: ${message.id}`,
						"success",
					);
				} else {
					ctx.ui.notify("Usage: /mailbox send <to> <content>", "warning");
				}
			} else {
				ctx.ui.notify(
					"Usage: /mailbox list | /mailbox send <to> <content> | /mailbox stats",
					"warning",
				);
			}
		},
	});

	// ─── Welcome message on session start ───
	pi.on("session_start", async (_event: any, _ctx: any) => {
		const stats = skillsManager.getStats();
		const agentLines = Object.values(agents)
			.filter((a) => a.enabled)
			.map((a) => "  " + a.icon + " " + a.label + " (" + a.name + ")")
			.join("\n");
		const skillLines = skillsManager
			.getEnabled()
			.map(
				(s) => "  " + (s.icon || "⚡") + " " + s.name + " — " + s.description,
			)
			.join("\n");
		const welcome = [
			"Oh My Pi Agents loaded! (" +
				Object.values(agents).filter((a) => a.enabled).length +
				" agents, " +
				stats.enabled +
				"/" +
				stats.total +
				" skills enabled)",
			"",
			"Active agents:",
			agentLines,
			"",
			"Active skills:",
			skillLines,
			"",
			"Features: Background execution • Task DAGs • Hooks system • Team mailbox • Context monitor • Session recovery • Notifications • Dynamic skills",
			"",
			"Commands:",
			"  /orchestrate <task>  — Sisyphus orchestrator",
			"  /plan <task>         — Prometheus planner",
			"  /debug <issue>       — Oracle debugger",
			"  /librarian <query>   — Librarian search",
			"  /deep-work <goal>    — Hephaestus deep worker",
			"  /explore <pattern>   — Explore fast search",
			"  /agents list         — List all agents",
			"  /agents status       — Session stats",
			"  /skills list/enable/disable/stats — Skills management",
			"  /restrictions        — Show tool restrictions",
			"  /hooks list/enable/disable/stats — Hooks management",
			"  /mailbox list/send/stats — Team mailbox",
			"  /context_status      — Check context window usage",
			"  /recovery list/history/stats/clear — Session recovery",
			"  /notifications list/stats/dismiss — Session notifications",
			"  /dag list/create/status/stats — Task dependency graphs",
			"  /logs list/clear         — View extension logs",
			"",
			"Subagent commands:",
			"  /run <agent> <task>    — Run a single subagent",
			"  /chain a1 t1 -> a2 t2  — Sequential chain of agents",
			"  /parallel a1 t1 -> a2 t2 — Parallel agent execution",
			"  /run-chain <name> -- t — Run a saved chain workflow",
			"  /subagents-doctor      — Check subagent setup",
		].join("\n");
		_ctx.ui.notify(welcome.trim(), "info");
	});
}
