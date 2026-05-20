/**
 * /notifications command — Manage session notifications
 *
 * Provides commands to view, acknowledge, and dismiss notifications.
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import type { NotificationManager } from "../notifications/manager.js";

export function registerNotificationsCommand(
	pi: ExtensionAPI,
	notificationManager: NotificationManager,
): void {
	pi.registerCommand("notifications", {
		description: "Manage session notifications — view, acknowledge, dismiss",
		handler: async (args: string, ctx: any) => {
			const subCommand = args.trim().toLowerCase();
			const stats = notificationManager.getStats();
			const visible = notificationManager.getVisible();

			if (subCommand === "list" || subCommand === "") {
				// Show all visible notifications
				if (visible.length === 0) {
					ctx.ui.notify("\nNo active notifications.\n", "info");
				} else {
					const notifLines = visible.map((n) => {
						const icon =
							n.type === "error"
								? "🔴"
								: n.type === "warning"
									? "🟡"
									: n.type === "success"
										? "🟢"
										: n.type === "context"
											? "📊"
											: "ℹ️";
						const acked = n.acknowledged ? "✓" : "○";
						return `${icon} ${acked} [${n.priority}] ${n.title}: ${n.message.slice(0, 100)}`;
					});
					ctx.ui.notify(
						`\nNotifications (${stats.visible} visible, ${stats.unacknowledged} unacknowledged):\n${notifLines.join("\n")}\n`,
						"info",
					);
				}
			} else if (subCommand === "stats") {
				// Show notification statistics
				const byTypeLines = Object.entries(stats.byType)
					.filter(([, count]) => count > 0)
					.map(([type, count]) => `    ${type}: ${count}`)
					.join("\n");
				const byPriorityLines = Object.entries(stats.byPriority)
					.filter(([, count]) => count > 0)
					.map(([priority, count]) => `    ${priority}: ${count}`)
					.join("\n");

				ctx.ui.notify(
					`\nNotification Statistics:\n  Total: ${stats.total}\n  Visible: ${stats.visible}\n  Unacknowledged: ${stats.unacknowledged}\n\nBy Type:\n${byTypeLines || "  (none)"}\n\nBy Priority:\n${byPriorityLines || "  (none)"}`,
					"info",
				);
			} else if (
				subCommand === "acknowledge" ||
				subCommand.startsWith("ack ")
			) {
				// Acknowledge all or specific notification
				const notifId = subCommand
					.replace("acknowledge ", "")
					.replace("ack ", "")
					.trim();
				if (notifId) {
					const success = notificationManager.acknowledge(notifId);
					ctx.ui.notify(
						success
							? "Notification acknowledged."
							: `Notification '${notifId}' not found.`,
						success ? "success" : "warning",
					);
				} else {
					// Acknowledge all unacknowledged
					const unacked = notificationManager.getUnacknowledged();
					for (const n of unacked) {
						notificationManager.acknowledge(n.id);
					}
					ctx.ui.notify(
						`Acknowledged ${unacked.length} notifications.`,
						"success",
					);
				}
			} else if (
				subCommand === "dismiss" ||
				subCommand.startsWith("dismiss ")
			) {
				// Dismiss all or specific notification
				const notifId = subCommand.replace("dismiss ", "").trim();
				if (notifId) {
					const success = notificationManager.dismiss(notifId);
					ctx.ui.notify(
						success
							? "Notification dismissed."
							: `Notification '${notifId}' not found.`,
						success ? "success" : "warning",
					);
				} else {
					const count = notificationManager.dismissAll();
					ctx.ui.notify(`Dismissed ${count} notifications.`, "success");
				}
			} else {
				ctx.ui.notify(
					"Usage: /notifications list | /notifications stats | /notifications acknowledge [id] | /notifications dismiss [id]",
					"warning",
				);
			}
		},
	});
}
