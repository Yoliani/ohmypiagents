/**
 * Session notifications manager for ohmypiagents
 *
 * Manages persistent sidebar notifications with priority, types, and acknowledgment.
 */

import type {
	SessionNotification,
	NotificationType,
	NotificationPriority,
	NotificationStats,
} from "./types.js";
import type { LogBuffer } from "../ui/log-buffer.js";

export class NotificationManager {
	private notifications: SessionNotification[] = [];
	private notificationCounter = 0;
	logBuffer?: LogBuffer;

	/** Generate a unique notification ID */
	private nextId(): string {
		return `notif_${++this.notificationCounter}_${Date.now()}`;
	}

	/** Create a new notification */
	create(
		title: string,
		message: string,
		options?: {
			type?: NotificationType;
			priority?: NotificationPriority;
			action?: string;
			metadata?: Record<string, unknown>;
		},
	): SessionNotification {
		const notification: SessionNotification = {
			id: this.nextId(),
			type: options?.type || "info",
			priority: options?.priority || "normal",
			title,
			message,
			visible: true,
			acknowledged: false,
			createdAt: Date.now(),
			action: options?.action,
			metadata: options?.metadata,
		};

		this.notifications.push(notification);
		if (this.logBuffer) {
			const level =
				options?.priority === "high" || options?.priority === "urgent"
					? "error"
					: "info";
			this.logBuffer.add(
				level,
				`Notification: [${options?.priority || "normal"}] ${title}: ${message.slice(0, 100)}`,
				"notification",
			);
		}
		return notification;
	}

	/** Create a context warning notification */
	contextWarning(
		usagePercentage: number,
		maxTokens: number,
	): SessionNotification {
		const remaining = Math.max(maxTokens - usagePercentage, 0);
		const percentage = ((usagePercentage / maxTokens) * 100).toFixed(1);

		const notification = this.create(
			"Context Window Warning",
			`Context usage at ${percentage}% (${usagePercentage.toLocaleString()} / ${maxTokens.toLocaleString()} tokens). ${remaining.toLocaleString()} tokens remaining.`,
			{
				type: "context",
				priority: usagePercentage / maxTokens > 0.9 ? "urgent" : "high",
			},
		);

		notification.metadata = {
			currentTokens: usagePercentage,
			maxTokens,
			usagePercentage: (usagePercentage / maxTokens) * 100,
		};

		return notification;
	}

	/** Create a background task notification */
	backgroundTask(
		taskId: string,
		status: "started" | "completed" | "error" | "cancelled",
		description: string,
	): SessionNotification {
		const typeMap: Record<string, NotificationType> = {
			started: "task",
			completed: "success",
			error: "error",
			cancelled: "info",
		};

		const messageMap: Record<string, string> = {
			started: `Background task "${description}" started.`,
			completed: `Background task "${description}" completed.`,
			error: `Background task "${description}" failed.`,
			cancelled: `Background task "${description}" cancelled.`,
		};

		return this.create(
			`Background Task ${status.charAt(0).toUpperCase() + status.slice(1)}`,
			messageMap[status] || status,
			{
				type: typeMap[status] || "task",
				priority: status === "error" ? "high" : "normal",
				metadata: { taskId, status, description },
			},
		);
	}

	/** Acknowledge a notification */
	acknowledge(id: string): boolean {
		const notification = this.notifications.find((n) => n.id === id);
		if (notification) {
			notification.acknowledged = true;
			if (this.logBuffer) {
				this.logBuffer.add(
					"info",
					`Notification acknowledged: ${notification.title}`,
					"notification",
				);
			}
			return true;
		}
		return false;
	}

	/** Dismiss a notification */
	dismiss(id: string): boolean {
		const notification = this.notifications.find((n) => n.id === id);
		if (notification) {
			notification.visible = false;
			notification.dismissedAt = Date.now();
			notification.acknowledged = true;
			if (this.logBuffer) {
				this.logBuffer.add(
					"info",
					`Notification dismissed: ${notification.title}`,
					"notification",
				);
			}
			return true;
		}
		return false;
	}

	/** Dismiss all notifications */
	dismissAll(): number {
		let count = 0;
		for (const notification of this.notifications) {
			if (notification.visible) {
				notification.visible = false;
				notification.acknowledged = true;
				count++;
			}
		}
		return count;
	}

	/** Get all visible notifications, sorted by priority */
	getVisible(): SessionNotification[] {
		const priorityOrder: Record<NotificationPriority, number> = {
			urgent: 0,
			high: 1,
			normal: 2,
			low: 3,
		};

		return this.notifications
			.filter((n) => n.visible)
			.sort((a, b) => {
				const priorityDiff =
					(priorityOrder[a.priority] ?? 2) - (priorityOrder[b.priority] ?? 2);
				if (priorityDiff !== 0) return priorityDiff;
				return b.createdAt - a.createdAt;
			});
	}

	/** Get notifications by type */
	getByType(type: NotificationType): SessionNotification[] {
		return this.notifications.filter((n) => n.type === type && n.visible);
	}

	/** Get unacknowledged notifications */
	getUnacknowledged(): SessionNotification[] {
		return this.notifications.filter((n) => n.visible && !n.acknowledged);
	}

	/** Get notification statistics */
	getStats(): NotificationStats {
		const visible = this.notifications.filter((n) => n.visible);
		const unacknowledged = this.notifications.filter(
			(n) => n.visible && !n.acknowledged,
		);

		const byType: Record<NotificationType, number> = {
			info: 0,
			warning: 0,
			error: 0,
			success: 0,
			task: 0,
			reminder: 0,
			context: 0,
			background: 0,
		};
		const byPriority: Record<NotificationPriority, number> = {
			low: 0,
			normal: 0,
			high: 0,
			urgent: 0,
		};

		for (const notification of this.notifications) {
			byType[notification.type] = (byType[notification.type] || 0) + 1;
			byPriority[notification.priority] =
				(byPriority[notification.priority] || 0) + 1;
		}

		return {
			total: this.notifications.length,
			unacknowledged: unacknowledged.length,
			visible: visible.length,
			byType,
			byPriority,
		};
	}

	/** Clear all notifications */
	clear(): void {
		this.notifications = [];
	}

	/** Get notification count */
	get count(): number {
		return this.notifications.length;
	}
}

/** Pre-built notification manager instance */
export function createDefaultNotificationManager(
	logBuffer?: LogBuffer,
): NotificationManager {
	const manager = new NotificationManager();
	manager.logBuffer = logBuffer;
	return manager;
}
