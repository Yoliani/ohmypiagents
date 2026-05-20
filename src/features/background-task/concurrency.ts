/**
 * Concurrency manager — semaphore-based limiter for background tasks.
 *
 * Adapted from oh-my-openagent's concurrency.ts:
 * https://github.com/code-yeongyu/oh-my-openagent/blob/master/src/features/background-agent/concurrency.ts
 *
 * Uses a queue with settled-flag pattern to prevent double-resolution.
 * Tasks with the same concurrencyKey share a slot; different keys get independent slots.
 */

import type { BackgroundTaskConfig } from "./types";

interface QueueEntry {
	resolve: () => void;
	rawReject: (error: Error) => void;
	settled: boolean;
}

export class ConcurrencyManager {
	private slots: Map<string, number>;
	private queues: Map<string, QueueEntry[]>;
	private maxConcurrent: number;

	constructor(config?: BackgroundTaskConfig) {
		this.maxConcurrent = config?.maxConcurrent ?? 3;
		this.slots = new Map();
		this.queues = new Map();
	}

	/**
	 * Acquire a concurrency slot. Returns immediately if under limit,
	 * otherwise queues the call and resolves when a slot opens.
	 */
	acquire(key: string): Promise<void> {
		const current = this.slots.get(key) ?? 0;

		if (current < this.maxConcurrent) {
			this.slots.set(key, current + 1);
			return Promise.resolve();
		}

		return new Promise<void>((resolve, reject) => {
			const entry: QueueEntry = { resolve, rawReject: reject, settled: false };
			const queue = this.queues.get(key) ?? [];
			queue.push(entry);
			this.queues.set(key, queue);
		});
	}

	/**
	 * Release a concurrency slot. If there are queued waiters, resolve the next one.
	 */
	release(key: string): void {
		const current = this.slots.get(key) ?? 0;

		if (current <= 0) return;

		// Check if there are queued waiters
		const queue = this.queues.get(key);
		if (queue && queue.length > 0) {
			// Resolve the next waiter instead of decrementing
			const entry = queue.shift()!;
			if (!entry.settled) {
				entry.settled = true;
				entry.resolve();
			}
			this.queues.set(key, queue);
		} else {
			this.slots.set(key, current - 1);
		}
	}

	/**
	 * Clear all state — cancels all pending waiters.
	 */
	clear(): void {
		for (const [, queue] of this.queues) {
			for (const entry of queue) {
				if (!entry.settled) {
					entry.settled = true;
					entry.rawReject(new Error("Concurrency manager cleared"));
				}
			}
		}
		this.slots.clear();
		this.queues.clear();
	}

	/**
	 * Get the number of active slots for a key.
	 */
	getActive(key: string): number {
		return this.slots.get(key) ?? 0;
	}

	/**
	 * Get the number of queued waiters for a key.
	 */
	getQueued(key: string): number {
		return (this.queues.get(key) ?? []).length;
	}
}
