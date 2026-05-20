/**
 * BackgroundManager — orchestrates parallel background agent execution.
 *
 * Adapted from oh-my-openagent's BackgroundManager:
 * https://github.com/code-yeongyu/oh-my-openagent/blob/master/src/features/background-agent/manager.ts
 *
 * Key features:
 * - Launch background tasks that run in parallel with the main session
 * - Concurrency limiting (semaphore-based)
 * - Polling for task completion via session tree inspection
 * - Automatic cleanup on shutdown
 * - Task lifecycle: pending → running → completed/error/cancelled
 */

import type {
	BackgroundTask,
	BackgroundTaskConfig,
	LaunchTaskInput,
	GetTaskOutputInput,
	CancelTaskInput,
	ListTasksInput,
} from "./types";
import { ConcurrencyManager } from "./concurrency";
import { TaskPersistence } from "./persistence";
import type { HookEvent } from "../../hooks/types";
import type { HooksManager } from "../../hooks/index.js";

let _bgManagerLog: ((level: "info" | "error", message: string) => void) | null =
	null;

export function setBgManagerLog(
	log: (level: "info" | "error", message: string) => void,
): void {
	_bgManagerLog = log;
}

const TASK_TTL_MS = 30 * 60 * 1000; // 30 minutes
const DEFAULT_STALE_TIMEOUT_MS = 24 * 60 * 60 * 1000; // 24 hours
const MIN_RUNTIME_BEFORE_STALE_MS = 5 * 60 * 1000; // 5 minutes

export class BackgroundManager {
	private static cleanupManagers = new Set<BackgroundManager>();
	private static cleanupRegistered = false;
	private static cleanupHandlers: Map<
		NodeJS.Signals | "beforeExit" | "exit",
		() => void
	> = new Map();

	private tasks: Map<string, BackgroundTask>;
	private notifications: Map<string, Array<(task: BackgroundTask) => void>>;
	private pendingByParent: Map<string, Set<string>>;
	private pollingInterval?: ReturnType<typeof setInterval>;
	private concurrencyManager: ConcurrencyManager;
	private persistence: TaskPersistence;
	private hooksManager?: HooksManager;
	private shutdownTriggered = false;
	private config?: BackgroundTaskConfig;

	private queuesByKey: Map<
		string,
		Array<{ task: BackgroundTask; input: LaunchTaskInput }>
	> = new Map();
	private processingKeys: Set<string> = new Set();

	constructor(_directory: string, config?: BackgroundTaskConfig) {
		this.config = config;
		this.tasks = new Map();
		this.notifications = new Map();
		this.pendingByParent = new Map();
		this.concurrencyManager = new ConcurrencyManager(config);
		this.persistence = new TaskPersistence();
		this.registerProcessCleanup();
	}

	/** Attach a hooks manager for background task lifecycle events */
	setHooksManager(hooksManager: HooksManager): void {
		this.hooksManager = hooksManager;
	}

	/** Fire a hook event for background task lifecycle */
	private async fireHook(
		event: HookEvent,
		task: BackgroundTask,
		extraData?: Record<string, unknown>,
	): Promise<void> {
		if (!this.hooksManager) return;
		try {
			await this.hooksManager.execute(event, {
				sessionId: task.parentSessionID || "unknown",
				taskId: task.id,
				agent: task.agent,
				data: { status: task.status, ...extraData },
			});
		} catch {
			// Hook errors are non-fatal; the hooks manager logs them
		}
	}

	/** Initialize persistence with storage (call after construction) */
	initializePersistence(storage: Storage): void {
		this.persistence.initialize(storage);
		// Restore persisted tasks
		const persisted = this.persistence.getAllTasks();
		for (const task of persisted) {
			if (task.status === "running" || task.status === "pending") {
				this.tasks.set(task.id, task);
			}
		}
		if (persisted.length > 0) {
			_bgManagerLog?.(
				"info",
				`Restored ${persisted.filter((t) => t.status === "running" || t.status === "pending").length} active tasks from persistence`,
			);
		}
	}

	// ─── Launch ───────────────────────────────────────────────────────────────

	/**
	 * Launch a background task. The task is created immediately with status="pending",
	 * then queued for execution based on concurrency limits.
	 */
	launch(input: LaunchTaskInput): BackgroundTask {
		if (!input.agent || input.agent.trim() === "") {
			throw new Error("Agent parameter is required");
		}

		const task: BackgroundTask = {
			id: `bg_${crypto.randomUUID().slice(0, 8)}`,
			status: "pending",
			queuedAt: new Date(),
			parentSessionID: input.parentSessionID,
			parentMessageID: input.parentMessageID,
			description: input.description,
			agent: input.agent,
			model: input.model,
			prompt: input.prompt,
			progress: { toolCalls: 0, lastUpdate: new Date() },
		};

		// Track pending tasks per parent for batching notifications
		if (input.parentSessionID) {
			const pending =
				this.pendingByParent.get(input.parentSessionID) ?? new Set();
			pending.add(task.id);
			this.pendingByParent.set(input.parentSessionID, pending);
		}

		this.tasks.set(task.id, task);
		this.persistence.setTask(task);

		// Queue the task for execution
		const key = input.concurrencyKey ?? input.agent;
		const queue = this.queuesByKey.get(key) ?? [];
		queue.push({ task, input });
		this.queuesByKey.set(key, queue);

		// Start processing the queue
		this.processQueue(key);

		return task;
	}

	/**
	 * Process a task queue. Acquires a concurrency slot, launches the task, releases the slot.
	 */
	private async processQueue(key: string): Promise<void> {
		if (this.processingKeys.has(key)) return;
		this.processingKeys.add(key);

		try {
			const queue = this.queuesByKey.get(key);
			if (!queue || queue.length === 0) return;

			// Dequeue the first task
			const { task, input } = queue.shift()!;
			this.queuesByKey.set(key, queue);

			// Acquire concurrency slot (may wait)
			await this.concurrencyManager.acquire(key);

			// Update task to running
			task.status = "running";
			task.startedAt = new Date();
			task.concurrencyKey = key;
			task.concurrencyGroup = key;

			// Fire task_background_start hook
			await this.fireHook("task_background_start", task, {
				agent: task.agent,
				concurrencyKey: key,
			});

			// Launch the actual background session
			await this.launchSession(task, input);

			// Release concurrency slot (will be released on completion)
			this.concurrencyManager.release(key);
		} finally {
			this.processingKeys.delete(key);

			// Process next item in queue if any
			const queue = this.queuesByKey.get(key);
			if (queue && queue.length > 0) {
				await this.processQueue(key);
			}
		}
	}

	/**
	 * Launch a background session for the task.
	 * In pi, this creates a subagent session with the task prompt.
	 */
	private async launchSession(
		task: BackgroundTask,
		_input: LaunchTaskInput,
	): Promise<void> {
		try {
			// In pi, we use the extension API to create a background session
			// The actual implementation depends on pi's subagent/session creation API
			// For now, we simulate the session creation and polling

			task.sessionID = `pi_bg_${crypto.randomUUID().slice(0, 8)}`;

			// Start polling for this task
			this.startPolling();

			// In a real implementation, this would:
			// 1. Create a subagent session with the task prompt
			// 2. Pass the agent's system prompt and available tools
			// 3. Return the session ID for polling
		} catch (error) {
			task.status = "error";
			task.error = error instanceof Error ? error.message : String(error);
			task.completedAt = new Date();
			await this.fireHook("task_background_complete", task, {
				reason: "launch_failed",
				error: task.error,
			});
			this.notifyParent(task);
			this.persistence.setTask(task);
		}
	}

	// ─── Polling ──────────────────────────────────────────────────────────────

	private startPolling(): void {
		if (this.pollingInterval) return;

		const intervalMs = this.config?.pollingIntervalMs ?? 2000;
		this.pollingInterval = setInterval(() => {
			this.pollRunningTasks();
		}, intervalMs);
		this.pollingInterval.unref();
	}

	private stopPolling(): void {
		if (this.pollingInterval) {
			clearInterval(this.pollingInterval);
			this.pollingInterval = undefined;
		}
	}

	/**
	 * Poll all running tasks to check their status.
	 * In pi, this inspects the session tree to check if a background session is still active.
	 */
	private async pollRunningTasks(): Promise<void> {
		const now = new Date();

		for (const task of this.tasks.values()) {
			if (task.status !== "running") continue;

			// Check if the task has completed by inspecting its session
			const completed = this.checkTaskCompletion(task);

			if (completed) {
				task.status = "completed";
				task.completedAt = now;
				await this.fireHook("task_background_complete", task, {
					reason: "completed",
				});
				this.notifyParent(task);
				this.cleanupPendingByParent(task);
				this.persistence.removeTask(task.id);
			}

			// Check for stale tasks (running but no progress)
			if (this.isStale(task, now)) {
				task.status = "error";
				task.error = "Task timed out — no progress detected";
				task.completedAt = now;
				await this.fireHook("task_background_complete", task, {
					reason: "stale",
				});
				this.notifyParent(task);
				this.cleanupPendingByParent(task);
				this.persistence.removeTask(task.id);
			}

			// Check TTL
			if (
				now.getTime() - task.queuedAt.getTime() >
				(this.config?.taskTTL ?? TASK_TTL_MS)
			) {
				task.status = "cancelled";
				task.error = "Task expired (TTL exceeded)";
				task.completedAt = now;
				await this.fireHook("task_background_complete", task, {
					reason: "ttl_exceeded",
				});
				this.notifyParent(task);
				this.cleanupPendingByParent(task);
				this.persistence.removeTask(task.id);
			}
		}

		// Stop polling if no running tasks
		const hasRunning = Array.from(this.tasks.values()).some(
			(t) => t.status === "running",
		);
		if (!hasRunning) {
			this.stopPolling();
		}
	}

	/**
	 * Check if a task has completed by inspecting its session.
	 * In pi, this would check the session tree for completion markers.
	 */
	private checkTaskCompletion(_task: BackgroundTask): boolean {
		// Placeholder: In real implementation, check session tree for completion
		// For now, return false (task still running)
		// This would be replaced with actual session inspection logic
		return false;
	}

	/**
	 * Check if a task is stale (running but no progress for too long).
	 *
	 * Note: In the current implementation, launchSession() is a stub that
	 * never creates a real pi subagent session, so task.progress.lastUpdate
	 * is never updated. The stale check is therefore disabled by default
	 * (staleTimeoutMs defaults to 24h) to avoid false positives.
	 *
	 * To enable stale detection for real bg sessions, set
	 * staleTimeoutMs in the config to a value shorter than 24h.
	 */
	private isStale(task: BackgroundTask, now: Date): boolean {
		if (!task.progress || !task.startedAt) return false;

		const runtime = now.getTime() - task.startedAt.getTime();
		if (
			runtime <
			(this.config?.minRuntimeBeforeStaleMs ?? MIN_RUNTIME_BEFORE_STALE_MS)
		) {
			return false;
		}

		const lastUpdate = task.progress.lastUpdate.getTime();
		const staleTimeout =
			this.config?.staleTimeoutMs ?? DEFAULT_STALE_TIMEOUT_MS;
		return now.getTime() - lastUpdate > staleTimeout;
	}

	// ─── Task Output ──────────────────────────────────────────────────────────

	/**
	 * Get the output/result of a completed task.
	 */
	getOutput({ taskId }: GetTaskOutputInput): BackgroundTask | null {
		const task = this.tasks.get(taskId);
		if (!task) return null;

		if (task.status === "completed" && task.result) {
			return task;
		}

		return task;
	}

	/**
	 * Get the current status of a task.
	 */
	getStatus(taskId: string): BackgroundTask | null {
		return this.tasks.get(taskId) ?? null;
	}

	// ─── Cancel ───────────────────────────────────────────────────────────────

	/**
	 * Cancel a task. If pending, removes from queue. If running, marks as cancelled.
	 */
	async cancel({ taskId }: CancelTaskInput): Promise<boolean> {
		const task = this.tasks.get(taskId);
		if (!task) return false;

		if (
			task.status === "completed" ||
			task.status === "error" ||
			task.status === "cancelled"
		) {
			return false;
		}

		// If pending, remove from queue
		if (task.status === "pending") {
			const key = task.concurrencyKey ?? task.agent;
			const queue = this.queuesByKey.get(key) ?? [];
			const idx = queue.findIndex((item) => item.task.id === taskId);
			if (idx >= 0) {
				queue.splice(idx, 1);
				this.queuesByKey.set(key, queue);
			}
			this.cleanupPendingByParent(task);
		}

		task.status = "cancelled";
		task.completedAt = new Date();
		await this.fireHook("task_background_cancel", task, {
			reason: "user_cancelled",
		});
		this.notifyParent(task);
		this.persistence.removeTask(taskId);
		return true;
	}

	/**
	 * Cancel all tasks for a parent session.
	 */
	async cancelAll(parentSessionID?: string): Promise<number> {
		let count = 0;
		const taskIds = parentSessionID
			? Array.from(this.tasks.values())
					.filter((t) => t.parentSessionID === parentSessionID)
					.map((t) => t.id)
			: Array.from(this.tasks.keys());

		for (const id of taskIds) {
			if (await this.cancel({ taskId: id })) {
				count++;
			}
		}
		return count;
	}

	// ─── List ─────────────────────────────────────────────────────────────────

	/**
	 * List tasks with optional filters.
	 */
	list({ parentSessionID, status }: ListTasksInput): BackgroundTask[] {
		let tasks = Array.from(this.tasks.values());

		if (parentSessionID) {
			tasks = tasks.filter((t) => t.parentSessionID === parentSessionID);
		}

		if (status) {
			tasks = tasks.filter((t) => t.status === status);
		}

		return tasks.sort((a, b) => b.queuedAt.getTime() - a.queuedAt.getTime());
	}

	/**
	 * Get pending task count for a parent session.
	 */
	getPendingCount(parentSessionID: string): number {
		const pending = this.pendingByParent.get(parentSessionID);
		return pending?.size ?? 0;
	}

	// ─── Notification ─────────────────────────────────────────────────────────

	/**
	 * Register a callback to be notified when a task completes.
	 */
	onTaskComplete(
		taskId: string,
		callback: (task: BackgroundTask) => void,
	): void {
		const existing = this.notifications.get(taskId) ?? [];
		existing.push(callback);
		this.notifications.set(taskId, existing);
	}

	/**
	 * Notify parent session of task completion.
	 */
	private notifyParent(task: BackgroundTask): void {
		// Release concurrency slot if running
		if (task.concurrencyKey) {
			this.concurrencyManager.release(task.concurrencyKey);
			task.concurrencyKey = undefined;
		}

		// Call registered callbacks
		const callbacks = this.notifications.get(task.id);
		if (callbacks) {
			for (const cb of callbacks) {
				try {
					cb(task);
				} catch {
					// Ignore callback errors
				}
			}
		}
	}

	// ─── Cleanup ──────────────────────────────────────────────────────────────

	private cleanupPendingByParent(task: BackgroundTask): void {
		if (!task.parentSessionID) return;
		const pending = this.pendingByParent.get(task.parentSessionID);
		if (pending) {
			pending.delete(task.id);
			if (pending.size === 0) {
				this.pendingByParent.delete(task.parentSessionID);
			}
		}
	}

	/**
	 * Graceful shutdown — stops polling, releases all concurrency slots.
	 */
	shutdown(): void {
		if (this.shutdownTriggered) return;
		this.shutdownTriggered = true;

		this.stopPolling();

		// Release concurrency for all running tasks
		for (const task of this.tasks.values()) {
			if (task.concurrencyKey) {
				this.concurrencyManager.release(task.concurrencyKey);
				task.concurrencyKey = undefined;
			}
		}

		this.concurrencyManager.clear();
		this.tasks.clear();
		this.notifications.clear();
		this.pendingByParent.clear();
		this.queuesByKey.clear();
		this.processingKeys.clear();

		this.unregisterProcessCleanup();
	}

	// ─── Process Cleanup ──────────────────────────────────────────────────────

	private registerProcessCleanup(): void {
		BackgroundManager.cleanupManagers.add(this);

		if (BackgroundManager.cleanupRegistered) return;
		BackgroundManager.cleanupRegistered = true;

		const cleanupAll = () => {
			for (const manager of BackgroundManager.cleanupManagers) {
				manager.shutdown();
			}
		};

		const registerSignal = (
			signal: NodeJS.Signals | "beforeExit" | "exit",
			once: boolean,
		) => {
			const handler = once ? onceHandler(cleanupAll) : cleanupAll;
			BackgroundManager.cleanupHandlers.set(signal, handler);
			process.on(signal, handler);
		};

		registerSignal("SIGTERM", true);
		registerSignal("SIGINT", true);
		if (process.platform === "win32") {
			registerSignal("SIGBREAK", true);
		}
		registerSignal("beforeExit", false);
		registerSignal("exit", false);
	}

	private unregisterProcessCleanup(): void {
		BackgroundManager.cleanupManagers.delete(this);

		if (BackgroundManager.cleanupManagers.size > 0) return;

		for (const [
			signal,
			listener,
		] of BackgroundManager.cleanupHandlers.entries()) {
			process.off(signal, listener);
		}
		BackgroundManager.cleanupHandlers.clear();
		BackgroundManager.cleanupRegistered = false;
	}

	/**
	 * Get stats about the background manager state.
	 */
	getStats(): {
		total: number;
		pending: number;
		running: number;
		completed: number;
		error: number;
		cancelled: number;
		concurrencySlots: Map<string, { active: number; queued: number }>;
	} {
		const tasks = Array.from(this.tasks.values());
		const concurrencySlots = new Map<
			string,
			{ active: number; queued: number }
		>();

		for (const task of tasks) {
			if (task.concurrencyKey) {
				const slot = concurrencySlots.get(task.concurrencyKey) ?? {
					active: 0,
					queued: 0,
				};
				slot.active++;
				concurrencySlots.set(task.concurrencyKey, slot);
			}
		}

		// Add queued counts
		for (const [key, queue] of this.queuesByKey) {
			const slot = concurrencySlots.get(key) ?? { active: 0, queued: 0 };
			slot.queued = queue.length;
			concurrencySlots.set(key, slot);
		}

		return {
			total: tasks.length,
			pending: tasks.filter((t) => t.status === "pending").length,
			running: tasks.filter((t) => t.status === "running").length,
			completed: tasks.filter((t) => t.status === "completed").length,
			error: tasks.filter((t) => t.status === "error").length,
			cancelled: tasks.filter((t) => t.status === "cancelled").length,
			concurrencySlots,
		};
	}
}

function onceHandler(fn: () => void) {
	let called = false;
	return () => {
		if (!called) {
			called = true;
			fn();
		}
	};
}
