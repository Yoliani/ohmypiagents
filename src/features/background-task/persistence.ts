/**
 * Background task persistence — saves/restores task state across extension reloads.
 *
 * Uses pi's extension storage API to persist background tasks so they survive
 * extension reloads and can be resumed or checked for completion later.
 */

import type { BackgroundTask } from "./types.js";

let _persistenceLog:
	| ((level: "info" | "error", message: string) => void)
	| null = null;

export function setPersistenceLog(
	log: (level: "info" | "error", message: string) => void,
): void {
	_persistenceLog = log;
}

const STORAGE_KEY = "ohmypiagents:background_tasks";
const STORAGE_VERSION = 1;

export class TaskPersistence {
	private storage: Storage | null = null;
	private isLoaded = false;
	private tasks: Map<string, BackgroundTask> = new Map();

	/** Initialize persistence with the pi extension storage */
	initialize(storage: Storage): void {
		this.storage = storage;
		this.load();
	}

	/** Load persisted tasks from storage */
	load(): void {
		if (!this.storage) return;

		try {
			const raw = this.storage.getItem(STORAGE_KEY);
			if (!raw) {
				this.isLoaded = true;
				return;
			}

			const parsed = JSON.parse(raw);

			// Validate version
			if (parsed.version !== STORAGE_VERSION) {
				_persistenceLog?.(
					"error",
					`Storage version mismatch: expected ${STORAGE_VERSION}, got ${parsed.version}. Clearing stale data.`,
				);
				this.storage.removeItem(STORAGE_KEY);
				this.isLoaded = true;
				return;
			}

			// Restore tasks
			const taskArray = parsed.tasks as Partial<BackgroundTask>[];
			for (const partial of taskArray) {
				const task = this.deserializeTask(partial);
				if (task) {
					this.tasks.set(task.id, task);
				}
			}

			this.isLoaded = true;
			_persistenceLog?.(
				"info",
				`Loaded ${this.tasks.size} background tasks from persistence`,
			);
		} catch (error) {
			_persistenceLog?.(
				"error",
				`Failed to load background tasks from persistence: ${error instanceof Error ? error.message : String(error)}`,
			);
			this.isLoaded = true;
		}
	}

	/** Save all tasks to storage */
	save(): void {
		if (!this.storage || !this.isLoaded) return;

		try {
			const tasks = Array.from(this.tasks.values());
			const data = {
				version: STORAGE_VERSION,
				timestamp: new Date().toISOString(),
				tasks: tasks.map((t) => this.serializeTask(t)),
			};

			this.storage.setItem(STORAGE_KEY, JSON.stringify(data));
		} catch (error) {
			_persistenceLog?.(
				"error",
				`Failed to save background tasks to persistence: ${error instanceof Error ? error.message : String(error)}`,
			);
		}
	}

	/** Set a task in the persistence store */
	setTask(task: BackgroundTask): void {
		this.tasks.set(task.id, task);
		this.save();
	}

	/** Remove a task from the persistence store */
	removeTask(taskId: string): void {
		this.tasks.delete(taskId);
		this.save();
	}

	/** Get all persisted tasks */
	getAllTasks(): BackgroundTask[] {
		return Array.from(this.tasks.values());
	}

	/** Get a specific task by ID */
	getTask(taskId: string): BackgroundTask | undefined {
		return this.tasks.get(taskId);
	}

	/** Get tasks filtered by status */
	getTasksByStatus(status: string): BackgroundTask[] {
		return Array.from(this.tasks.values()).filter((t) => t.status === status);
	}

	/** Get tasks filtered by parent session */
	getTasksByParent(parentSessionID: string): BackgroundTask[] {
		return Array.from(this.tasks.values()).filter(
			(t) => t.parentSessionID === parentSessionID,
		);
	}

	/** Clear all persisted tasks */
	clear(): void {
		this.tasks.clear();
		this.save();
	}

	/** Get stats about persisted tasks */
	getStats(): {
		total: number;
		pending: number;
		running: number;
		completed: number;
		error: number;
		cancelled: number;
	} {
		const tasks = Array.from(this.tasks.values());
		return {
			total: tasks.length,
			pending: tasks.filter((t) => t.status === "pending").length,
			running: tasks.filter((t) => t.status === "running").length,
			completed: tasks.filter((t) => t.status === "completed").length,
			error: tasks.filter((t) => t.status === "error").length,
			cancelled: tasks.filter((t) => t.status === "cancelled").length,
		};
	}

	/** Serialize a task for storage (convert Dates to strings) */
	private serializeTask(task: BackgroundTask): Record<string, unknown> {
		return {
			id: task.id,
			status: task.status,
			parentSessionID: task.parentSessionID,
			parentMessageID: task.parentMessageID,
			description: task.description,
			agent: task.agent,
			model: task.model,
			prompt: task.prompt,
			sessionID: task.sessionID,
			concurrencyKey: task.concurrencyKey,
			concurrencyGroup: task.concurrencyGroup,
			queuedAt: task.queuedAt.toISOString(),
			startedAt: task.startedAt?.toISOString(),
			completedAt: task.completedAt?.toISOString(),
			progress: task.progress
				? {
						...task.progress,
						lastUpdate: task.progress.lastUpdate.toISOString(),
						lastMessageAt: task.progress.lastMessageAt?.toISOString(),
					}
				: undefined,
			result: task.result,
			error: task.error,
		};
	}

	/** Deserialize a task from storage (convert strings back to Dates) */
	private deserializeTask(
		partial: Partial<BackgroundTask>,
	): BackgroundTask | null {
		try {
			if (!partial.id || !partial.status || !partial.parentSessionID) {
				return null;
			}

			return {
				id: partial.id,
				status: partial.status,
				parentSessionID: partial.parentSessionID,
				parentMessageID: partial.parentMessageID || "",
				description: partial.description || "",
				agent: partial.agent || "",
				model: partial.model,
				prompt: partial.prompt || "",
				sessionID: partial.sessionID,
				concurrencyKey: partial.concurrencyKey,
				concurrencyGroup: partial.concurrencyGroup,
				queuedAt: new Date(partial.queuedAt || Date.now()),
				startedAt: partial.startedAt ? new Date(partial.startedAt) : undefined,
				completedAt: partial.completedAt
					? new Date(partial.completedAt)
					: undefined,
				progress: partial.progress
					? {
							...partial.progress,
							lastUpdate: new Date(partial.progress.lastUpdate),
							lastMessageAt: partial.progress.lastMessageAt
								? new Date(partial.progress.lastMessageAt)
								: undefined,
						}
					: undefined,
				result: partial.result,
				error: partial.error,
			};
		} catch {
			_persistenceLog?.("error", `Failed to deserialize task ${partial.id}`);
			return null;
		}
	}
}
