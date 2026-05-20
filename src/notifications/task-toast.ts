/**
 * Task Toast Manager
 *
 * Creates persistent toast notifications for background tasks.
 * Inspired by oh-my-openagent's task-toast-manager:
 * https://github.com/code-yeongyu/oh-my-openagent/tree/master/src/features/task-toast-manager
 *
 * Features:
 * - Persistent toast notifications for background tasks
 * - Updates progress in real-time
 * - Auto-dismisses on completion/error
 * - Click-to-focus behavior
 */

import type { NotificationManager } from "../notifications/manager.js";
import type { SessionNotification } from "../notifications/types.js";

/** Toast state for a background task */
interface ToastState {
	taskId: string;
	notification: SessionNotification | null;
	status: "active" | "completed" | "dismissed";
	progress: number;
}

/**
 * Create a task toast manager.
 */
export function createTaskToastManager(
	notificationManager: NotificationManager,
) {
	const toasts = new Map<string, ToastState>();

	/** Create a toast for a background task */
	function createToast(
		taskId: string,
		description: string,
	): SessionNotification | null {
		// Dismiss any existing toast for this task
		const existing = toasts.get(taskId);
		if (existing && existing.notification) {
			notificationManager.dismiss(existing.notification.id);
		}

		const notification = notificationManager.create(
			`Task: ${description}`,
			`Background task "${description}" started.`,
			{
				type: "task",
				priority: "normal",
				metadata: { taskId, status: "started", progress: 0 },
			},
		);

		toasts.set(taskId, {
			taskId,
			notification,
			status: "active",
			progress: 0,
		});

		return notification;
	}

	/** Update toast progress */
	function updateToast(
		taskId: string,
		progress: number,
		status?: "running" | "completed" | "error" | "cancelled",
	): SessionNotification | null {
		const toast = toasts.get(taskId);
		if (!toast || !toast.notification) return null;

		const statusText = status ?? (progress >= 100 ? "completed" : "running");
		const priority: "low" | "normal" | "high" =
			status === "error" ? "high" : "normal";

		const notification = notificationManager.create(
			`Task: ${toast.notification.title}`,
			`Background task "${toast.notification.title}" ${statusText} (${progress}% complete).`,
			{
				type: "task",
				priority,
				metadata: {
					...toast.notification.metadata,
					status: statusText,
					progress,
				},
			},
		);

		toast.progress = progress;
		toast.status =
			statusText === "completed"
				? "completed"
				: statusText === "error" || statusText === "cancelled"
					? "dismissed"
					: "active";

		return notification;
	}

	/** Dismiss a toast */
	function dismissToast(taskId: string): void {
		const toast = toasts.get(taskId);
		if (!toast) return;

		if (toast.notification) {
			notificationManager.dismiss(toast.notification.id);
		}

		toast.status = "dismissed";
		toasts.delete(taskId);
	}

	/** Dismiss all toasts */
	function dismissAll(): number {
		let count = 0;
		for (const [taskId, toast] of toasts) {
			if (toast.status === "active") {
				dismissToast(taskId);
				count++;
			}
		}
		return count;
	}

	/** Get active toasts */
	function getActiveToasts(): ToastState[] {
		return Array.from(toasts.values()).filter((t) => t.status === "active");
	}

	return {
		createToast,
		updateToast,
		dismissToast,
		dismissAll,
		getActiveToasts,
		count: toasts.size,
	};
}
