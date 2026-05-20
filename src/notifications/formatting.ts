/**
 * Session Notification Formatting
 *
 * Provides rich message formatting for session notifications.
 * Inspired by oh-my-openagent's session-notification-formatting:
 * https://github.com/code-yeongyu/oh-my-openagent/tree/master/src/hooks/session-notification-formatting
 *
 * Features:
 * - Type-specific icons and emojis
 * - Structured message summaries
 * - Priority-aware formatting
 */

import type { NotificationPriority } from "./types.js";

/** Icon mapping for notification types */
const TYPE_ICONS: Record<string, string> = {
	ready: "✅",
	question: "❓",
	permission: "🔐",
	idle: "⏸️",
	task: "📋",
	task_progress: "⚙️",
	context_warning: "⚠️",
	error_recovery: "🔧",
	info: "ℹ️",
	warning: "⚠️",
	error: "❌",
	success: "✅",
};

/** Priority-based formatting */
const PRIORITY_FORMATS: Record<
	NotificationPriority,
	{ prefix: string; suffix: string }
> = {
	low: { prefix: "· ", suffix: " ·" },
	normal: { prefix: "", suffix: "" },
	high: { prefix: "‼ ", suffix: " ‼" },
	urgent: { prefix: "‼‼ ", suffix: " ‼‼" },
};

/**
 * Format a notification title with icon and priority.
 */
export function formatNotificationTitle(
	type: string,
	title: string,
	priority?: NotificationPriority,
): string {
	const icon = TYPE_ICONS[type] ?? "📌";
	const priorityFormat = PRIORITY_FORMATS[priority ?? "normal"];

	return `${priorityFormat?.prefix ?? ""}${icon} ${title}${priorityFormat?.suffix ?? ""}`;
}

/**
 * Format a notification message with structured content.
 */
export function formatNotificationMessage(
	type: string,
	baseMessage: string,
	extra?: Record<string, unknown>,
): string {
	let message = baseMessage;

	// Add type-specific formatting
	switch (type) {
		case "ready":
			message = `${baseMessage}\n\n💡 Tip: Use \`/plan\` to create a detailed execution plan.`;
			break;
		case "question":
			message = `${baseMessage}\n\n📝 Please provide your response to continue.`;
			break;
		case "permission":
			message = `${baseMessage}\n\n🔒 Review the requested action before approving.`;
			break;
		case "task_progress":
			if (extra?.progress !== undefined) {
				const progress = Number(extra.progress);
				const barLength = 20;
				const filled = Math.round((progress / 100) * barLength);
				const bar = "█".repeat(filled) + "░".repeat(barLength - filled);
				message = `${baseMessage}\n\n[${bar}] ${progress}%`;
			}
			break;
		case "context_warning":
			if (extra?.usagePercentage !== undefined) {
				const pct = Number(extra.usagePercentage);
				message = `${baseMessage}\n\n📊 Context usage: ${pct.toFixed(1)}%\n${pct > 90 ? "🚨 CRITICAL: Compaction recommended" : "⚠️ Consider manual compaction"}`;
			}
			break;
		case "error_recovery":
			message = `${baseMessage}\n\n🔧 The system has attempted to recover from this error. Review the output below.`;
			break;
	}

	return message;
}

/**
 * Build a rich notification content object.
 */
export function buildNotificationContent(
	type: string,
	title: string,
	message: string,
	priority?: NotificationPriority,
	extra?: Record<string, unknown>,
): { title: string; message: string } {
	return {
		title: formatNotificationTitle(type, title, priority),
		message: formatNotificationMessage(type, message, extra),
	};
}
