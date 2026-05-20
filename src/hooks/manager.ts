/**
 * Hooks manager for ohmypiagents
 *
 * Manages registration, execution, and lifecycle of hooks.
 * Inspired by oh-my-openagent's hooks system:
 * https://github.com/code-yeongyu/oh-my-openagent/tree/master/src/hooks
 */

import type {
	HookDefinition,
	HookEvent,
	HookContext,
	HookResult,
	HooksRegistry,
} from "./types.js";

let _hooksLog: ((level: "info" | "error", message: string) => void) | null =
	null;

/** Set the shared log function for built-in hooks */
export function setHooksLog(
	log: (level: "info" | "error", message: string) => void,
): void {
	_hooksLog = log;
}

export class HooksManager {
	private registry: HooksRegistry = {
		hooks: new Map(),
		byEvent: new Map(),
	};

	/** Register a hook */
	register(hook: HookDefinition): void {
		if (hook.enabled === false) {
			return; // Don't register disabled hooks
		}

		this.registry.hooks.set(hook.id, hook);

		// Group by event
		for (const event of hook.events) {
			if (!this.registry.byEvent.has(event)) {
				this.registry.byEvent.set(event, []);
			}
			const eventHooks = this.registry.byEvent.get(event)!;
			eventHooks.push(hook);
			// Sort by priority
			eventHooks.sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0));
		}

		_hooksLog?.(
			"info",
			`Hook registered: ${hook.name} (${hook.events.join(", ")})`,
		);
	}

	/** Register multiple hooks */
	registerBatch(hooks: HookDefinition[]): void {
		for (const hook of hooks) {
			this.register(hook);
		}
	}

	/** Unregister a hook by ID */
	unregister(id: string): boolean {
		const hook = this.registry.hooks.get(id);
		if (!hook) return false;

		this.registry.hooks.delete(id);

		// Remove from event groups
		for (const eventHooks of this.registry.byEvent.values()) {
			const idx = eventHooks.findIndex((h) => h.id === id);
			if (idx !== -1) {
				eventHooks.splice(idx, 1);
			}
		}

		_hooksLog?.("info", `Hook unregistered: ${hook.name}`);
		return true;
	}

	/** Check if a hook exists */
	has(id: string): boolean {
		return this.registry.hooks.has(id);
	}

	/** Get a hook by ID */
	get(id: string): HookDefinition | undefined {
		return this.registry.hooks.get(id);
	}

	/** Enable a hook by ID */
	enable(id: string): boolean {
		const hook = this.registry.hooks.get(id);
		if (!hook) return false;
		hook.enabled = true;
		_hooksLog?.("info", `Hook enabled: ${hook.name}`);
		return true;
	}

	/** Disable a hook by ID */
	disable(id: string): boolean {
		const hook = this.registry.hooks.get(id);
		if (!hook) return false;
		hook.enabled = false;
		_hooksLog?.("info", `Hook disabled: ${hook.name}`);
		return true;
	}

	/** Execute all hooks for a given event */
	async execute(event: HookEvent, context: HookContext): Promise<HookResult[]> {
		const eventHooks = this.registry.byEvent.get(event) || [];
		const results: HookResult[] = [];

		for (const hook of eventHooks) {
			if (hook.enabled === false) continue;

			try {
				const result = await hook.handler(event, context);
				results.push(result);

				if (!result.shouldContinue && result.message) {
					_hooksLog?.(
						"info",
						`Hook ${hook.name} stopped execution: ${result.message}`,
					);
					break;
				}
			} catch (error) {
				_hooksLog?.(
					"error",
					`Hook ${hook.name} failed: ${error instanceof Error ? error.message : String(error)}`,
				);
				results.push({
					shouldContinue: true,
					message: `Hook ${hook.name} encountered an error`,
				});
			}
		}

		return results;
	}

	/** Get stats about the hooks registry */
	getStats(): {
		total: number;
		enabled: number;
		disabled: number;
		byEvent: Record<string, number>;
	} {
		const total = this.registry.hooks.size;
		const enabled = Array.from(this.registry.hooks.values()).filter(
			(h) => h.enabled !== false,
		).length;
		const disabled = total - enabled;

		const byEvent: Record<string, number> = {};
		for (const [event, hooks] of this.registry.byEvent.entries()) {
			byEvent[event] = hooks.filter((h) => h.enabled !== false).length;
		}

		return { total, enabled, disabled, byEvent };
	}

	/** List all registered hooks */
	list(): HookDefinition[] {
		return Array.from(this.registry.hooks.values());
	}

	/** List hooks for a specific event */
	listForEvent(event: HookEvent): HookDefinition[] {
		return this.registry.byEvent.get(event) || [];
	}
}

/** Pre-built hook definitions for common use cases */
export const BUILT_IN_HOOKS: HookDefinition[] = [
	{
		id: "task-reminder",
		name: "Task Reminder",
		description: "Reminds the agent of remaining tasks after tool calls",
		events: ["tool_after_call"],
		priority: 100,
		handler: async (_event, context) => {
			// Check if we have task data in context
			const tasks = context.data?.tasks as string[] | undefined;
			if (!tasks || tasks.length === 0) {
				return { shouldContinue: true };
			}

			return {
				shouldContinue: true,
				message: `Reminder: ${tasks.length} tasks remaining`,
				modification: { taskCount: tasks.length },
			};
		},
	},
	{
		id: "error-detector",
		name: "Error Detector",
		description: "Logs and tracks errors across the session",
		events: ["error"],
		priority: 50,
		handler: async (_event, context) => {
			const error = context.data?.error as string | undefined;
			if (error) {
				_hooksLog?.("error", `Error detected: ${error}`);
			}
			return { shouldContinue: true };
		},
	},
	{
		id: "background-notification",
		name: "Background Task Notification",
		description: "Logs notifications for background task lifecycle events",
		events: [
			"task_background_start",
			"task_background_complete",
			"task_background_cancel",
		],
		priority: 200,
		handler: async (event, context) => {
			const taskId = context.taskId;
			const agent = context.agent;
			const data = context.data as Record<string, unknown> | undefined;

			if (event === "task_background_start") {
				_hooksLog?.(
					"info",
					`Background task started: ${taskId} (agent: ${agent})`,
				);
			} else if (event === "task_background_complete") {
				const reason = (data?.reason as string) ?? "unknown";
				const error = (data?.error as string) ?? "";
				const msg = error
					? `Background task completed: ${taskId} (agent: ${agent}, reason: ${reason}, error: ${error})`
					: `Background task completed: ${taskId} (agent: ${agent}, reason: ${reason})`;
				_hooksLog?.("info", msg);
			} else if (event === "task_background_cancel") {
				const reason = (data?.reason as string) ?? "unknown";
				_hooksLog?.(
					"info",
					`Background task cancelled: ${taskId} (agent: ${agent}, reason: ${reason})`,
				);
			}
			return { shouldContinue: true };
		},
	},
	{
		id: "session-cleanup",
		name: "Session Cleanup",
		description: "Cleans up resources when session ends",
		events: ["session_end"],
		priority: 300,
		handler: async (_event, context) => {
			_hooksLog?.(
				"info",
				`Session ${context.sessionId} ending, cleaning up...`,
			);
			return { shouldContinue: true };
		},
	},
	{
		id: "pre-task-validation",
		name: "Pre-Task Validation",
		description: "Validates task parameters before execution",
		events: ["tool_before_call"],
		priority: 10,
		handler: async (_event, context) => {
			const tool = context.tool;
			// Validate delegate_task calls
			if (tool === "delegate_task" || tool === "quick_task") {
				const agent = context.data?.agent as string | undefined;
				const task = context.data?.task as string | undefined;
				if (!agent || !task) {
					return {
						shouldContinue: false,
						message: "Pre-task validation failed: Missing agent or task",
					};
				}
				_hooksLog?.(
					"info",
					`Pre-task validation passed for ${tool}: agent=${agent}, task=${task.slice(0, 50)}`,
				);
			}
			return { shouldContinue: true };
		},
	},
	{
		id: "post-task-reporting",
		name: "Post-Task Reporting",
		description: "Generates reports after task completion",
		events: ["tool_after_call"],
		priority: 150,
		handler: async (_event, context) => {
			const tool = context.tool;
			// Report on task-related tools
			if (tool === "delegate_task" || tool === "quick_task") {
				const taskId = context.data?.taskId as string | undefined;
				const status = context.data?.status as string | undefined;
				if (taskId && status) {
					_hooksLog?.(
						"info",
						`Post-task report: task ${taskId} completed with status ${status}`,
					);
				}
			}
			return { shouldContinue: true };
		},
	},
	{
		id: "context-awareness",
		name: "Context Awareness",
		description:
			"Monitors context window usage and warns when approaching limits",
		events: ["compaction_before"],
		priority: 50,
		handler: async (_event, context) => {
			const compactionData = context.data as any;
			const tokens = compactionData?.currentTokens;
			const maxTokens = compactionData?.maxTokens;
			if (tokens && maxTokens) {
				const usagePercent = Math.round((tokens / maxTokens) * 100);
				_hooksLog?.(
					"info",
					`Context usage: ${usagePercent}% (${tokens}/${maxTokens} tokens) before compaction`,
				);
			}
			return { shouldContinue: true };
		},
	},
	{
		id: "tool-audit",
		name: "Tool Audit",
		description: "Logs all tool calls for auditing purposes",
		events: ["tool_before_call", "tool_after_call"],
		priority: 200,
		handler: async (event, context) => {
			const tool = context.tool;
			const phase = event === "tool_before_call" ? "before" : "after";
			_hooksLog?.(
				"info",
				`Tool audit: ${phase} calling ${tool} in session ${context.sessionId}`,
			);
			return { shouldContinue: true };
		},
	},
	{
		id: "edit-error-recovery",
		name: "Edit Error Recovery",
		description: "Detects Edit tool errors and injects a recovery reminder",
		events: ["tool_after_call"],
		priority: 10,
		handler: async (event, context) => {
			if (event !== "tool_after_call") return { shouldContinue: true };
			const tool = (context.tool ?? "").toLowerCase();
			if (tool !== "edit") return { shouldContinue: true };
			const output = (context.data?.output as string | undefined) ?? "";
			if (!output) return { shouldContinue: true };
			const outputLower = output.toLowerCase();
			const editErrorPatterns = [
				"oldString and newString must be different",
				"oldString not found",
				"oldString found multiple times",
			];
			const hasEditError = editErrorPatterns.some((pattern) =>
				outputLower.includes(pattern.toLowerCase()),
			);
			if (hasEditError) {
				return {
					shouldContinue: true,
					message: "Edit error detected. Recovery reminder injected.",
					modification: {
						recoveryReminder: [
							"[EDIT ERROR - IMMEDIATE ACTION REQUIRED]",
							"",
							"You made an Edit mistake. STOP and do this NOW:",
							"",
							"1. READ the file immediately to see its ACTUAL current state",
							"2. VERIFY what the content really looks like (your assumption was wrong)",
							"3. APOLOGIZE briefly to the user for the error",
							"4. CONTINUE with corrected action based on the real file content",
							"",
							"DO NOT attempt another edit until you've read and verified the file state.",
						].join("\n"),
					},
				};
			}
			return { shouldContinue: true };
		},
	},
	{
		id: "tool-output-truncator",
		name: "Tool Output Truncator",
		description:
			"Truncates large tool outputs to prevent context window overflow",
		events: ["tool_after_call"],
		priority: 150,
		handler: async (event, context) => {
			if (event !== "tool_after_call") return { shouldContinue: true };
			const tool = (context.tool ?? "").toLowerCase();
			const truncatableTools = [
				"search",
				"grep",
				"safe_grep",
				"glob",
				"safe_glob",
				"lsp_diagnostics",
				"ast_grep_search",
				"interactive_bash",
				"webfetch",
				"web_fetch",
			];
			if (!truncatableTools.includes(tool)) return { shouldContinue: true };
			const output = (context.data?.output as string | undefined) ?? "";
			if (!output) return { shouldContinue: true };
			const maxTokens =
				tool === "webfetch" || tool === "web_fetch" ? 10000 : 50000;
			const charsPerToken = 4;
			const maxChars = maxTokens * charsPerToken;
			if (output.length <= maxChars) return { shouldContinue: true };
			const truncated = output.slice(0, maxChars);
			const summary = [
				"",
				"--- OUTPUT TRUNCATED ---",
				`Original output was ${output.length.toLocaleString()} characters (~${Math.ceil(output.length / charsPerToken).toLocaleString()} tokens).`,
				`Showing first ${maxChars.toLocaleString()} characters (~${maxTokens.toLocaleString()} tokens).`,
				"Use a more specific search or filter to get the data you need.",
				"--- END TRUNCATION NOTICE ---",
			].join("\n");
			return {
				shouldContinue: true,
				message: `Tool output truncated (${output.length} → ${maxChars} chars)`,
				modification: {
					truncatedOutput: truncated + summary,
				},
			};
		},
	},
	{
		id: "json-error-recovery",
		name: "JSON Error Recovery",
		description: "Detects JSON parsing errors and provides recovery guidance",
		events: ["tool_after_call"],
		priority: 20,
		handler: async (event, context) => {
			if (event !== "tool_after_call") return { shouldContinue: true };
			const output = (context.data?.output as string | undefined) ?? "";
			if (!output) return { shouldContinue: true };
			const outputLower = output.toLowerCase();
			const jsonErrorPatterns = [
				"json",
				"parse",
				"invalid",
				"unexpected",
				"token",
			];
			const hasJsonError = jsonErrorPatterns.every((pattern) =>
				outputLower.includes(pattern),
			);
			if (hasJsonError) {
				return {
					shouldContinue: true,
					message: "JSON parsing error detected. Recovery guidance provided.",
					modification: {
						recoveryReminder: [
							"[JSON ERROR - RECOVERY GUIDANCE]",
							"",
							"A JSON parsing error was detected. Check:",
							"1. Is the JSON properly formatted?",
							"2. Are all quotes and braces balanced?",
							"3. Are there any trailing commas?",
							"4. Try using a JSON validator to check the structure.",
						].join("\n"),
					},
				};
			}
			return { shouldContinue: true };
		},
	},
	{
		id: "thinking-block-validator",
		name: "Thinking Block Validator",
		description: "Validates thinking blocks for proper structure and content",
		events: ["message_updated", "tool_after_call"],
		priority: 30,
		handler: async (_event, context) => {
			const content = (context.data?.content as string | undefined) ?? "";
			if (!content) return { shouldContinue: true };
			const hasThinkingBlock = content.includes("<thinking>");
			const hasClosingTag = content.includes("</thinking>");
			if (hasThinkingBlock && !hasClosingTag) {
				return {
					shouldContinue: true,
					message: "Unclosed thinking block detected.",
					modification: {
						recoveryReminder:
							"[THINKING BLOCK VALIDATION] You have an open <thinking> tag. Please close it with </thinking>.",
					},
				};
			}
			return { shouldContinue: true };
		},
	},
	{
		id: "context-injector",
		name: "Context Injector",
		description:
			"Automatically injects AGENTS.md, README.md, and project rules into agent context",
		events: ["session_start", "agent_before_run"],
		priority: 1,
		handler: async (_event, _context) => {
			// Context injection is handled by the dedicated hook factory
			// This is a simplified inline version
			return { shouldContinue: true };
		},
	},
	{
		id: "directory-injector",
		name: "Directory Injector",
		description:
			"Injects directory-specific AGENTS.md files from the project tree",
		events: ["session_start", "agent_before_run"],
		priority: 2,
		handler: async (_event, _context) => {
			// Directory injection is handled by the dedicated hook factory
			// This is a simplified inline version
			return { shouldContinue: true };
		},
	},
	{
		id: "preemptive-compaction",
		name: "Preemptive Compaction",
		description: "Proactively compacts sessions before context window fills up",
		events: ["message_updated", "session_compacted", "tool_after_call"],
		priority: 50,
		handler: async (_event, _context) => {
			// Preemptive compaction is handled by the dedicated hook factory
			// This is a simplified inline version
			return { shouldContinue: true };
		},
	},
];
