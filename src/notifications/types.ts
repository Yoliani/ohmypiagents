/**
 * Session notifications for ohmypiagents
 *
 * Provides persistent notifications that appear in the agent sidebar
 * and can be acknowledged or dismissed.
 *
 * Inspired by oh-my-openagent's session-notification:
 * https://github.com/code-yeongyu/oh-my-openagent/tree/master/src/hooks/session-notification
 */

// ─── Notification Types ───

export type NotificationType =
	| "info"
	| "warning"
	| "error"
	| "success"
	| "task"
	| "reminder"
	| "context"
	| "background";

export type NotificationPriority = "low" | "normal" | "high" | "urgent";

export interface SessionNotification {
	/** Unique notification ID */
	id: string;
	/** Notification type */
	type: NotificationType;
	/** Priority level */
	priority: NotificationPriority;
	/** Notification title */
	title: string;
	/** Notification body */
	message: string;
	/** Whether the notification is visible */
	visible: boolean;
	/** Whether the notification has been acknowledged */
	acknowledged: boolean;
	/** Timestamp when created */
	createdAt: number;
	/** Timestamp when dismissed */
	dismissedAt?: number;
	/** Optional action URL or callback */
	action?: string;
	/** Optional metadata */
	metadata?: Record<string, unknown>;
}

// ─── Notification Stats ───

export interface NotificationStats {
	/** Total notifications */
	total: number;
	/** Unacknowledged notifications */
	unacknowledged: number;
	/** Visible notifications */
	visible: number;
	/** By type */
	byType: Record<NotificationType, number>;
	/** By priority */
	byPriority: Record<NotificationPriority, number>;
}
