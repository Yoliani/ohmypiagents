/**
 * Hooks system for ohmypiagents
 *
 * Inspired by oh-my-openagent's hooks system (92+ hooks):
 * https://github.com/code-yeongyu/oh-my-openagent/tree/master/src/hooks
 *
 * Hooks allow custom behavior at various extension lifecycle events.
 * They are analogous to pi.dev's event system but provide a structured
 * way to inject custom logic at specific points.
 */

// ─── Hook Lifecycle Events ───

export type HookEvent =
	| "session_start"
	| "session_end"
	| "session_idle"
	| "agent_before_run"
	| "agent_after_run"
	| "tool_before_call"
	| "tool_after_call"
	| "task_background_start"
	| "task_background_complete"
	| "task_background_cancel"
	| "compaction_before"
	| "compaction_after"
	| "message_updated"
	| "session_compacted"
	| "error";

// ─── Hook Context ───

export interface HookContext {
	/** The session ID */
	sessionId: string;
	/** The current agent being used */
	agent?: string;
	/** The tool being called (if applicable) */
	tool?: string;
	/** The task ID (if applicable) */
	taskId?: string;
	/** Arbitrary data passed through the hook */
	data?: Record<string, unknown>;
}

// ─── Hook Result ───

export interface HookResult {
	/** Whether to continue the operation */
	shouldContinue: boolean;
	/** Optional message to display to the user */
	message?: string;
	/** Optional data to modify the operation */
	modification?: Record<string, unknown>;
}

// ─── Hook Handler ───

export type HookHandler = (
	event: HookEvent,
	context: HookContext,
) => HookResult | Promise<HookResult>;

// ─── Hook Definition ───

export interface HookDefinition {
	/** Unique identifier for this hook */
	id: string;
	/** Human-readable name */
	name: string;
	/** Description of what this hook does */
	description: string;
	/** The event(s) this hook listens to */
	events: HookEvent[];
	/** The handler function */
	handler: HookHandler;
	/** Whether this hook is enabled */
	enabled?: boolean;
	/** Priority (lower = runs first) */
	priority?: number;
}

// ─── Hooks Registry ───

export interface HooksRegistry {
	/** All registered hooks */
	hooks: Map<string, HookDefinition>;
	/** Hooks grouped by event */
	byEvent: Map<HookEvent, HookDefinition[]>;
}
