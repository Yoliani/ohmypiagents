/**
 * Session notifications re-exports
 */

export type {
	SessionNotification,
	NotificationType,
	NotificationPriority,
	NotificationStats,
} from "./types.js";
export {
	NotificationManager,
	createDefaultNotificationManager,
} from "./manager.js";

// ─── Notification Enhancements ───

export { createNotificationScheduler } from "./scheduler.js";
export type { NotificationSchedulerConfig } from "./scheduler.js";
export { createTaskToastManager } from "./task-toast.js";
export {
	formatNotificationTitle,
	formatNotificationMessage,
	buildNotificationContent,
} from "./formatting.js";
