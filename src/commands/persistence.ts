/**
 * /persistence command — Manage persisted background tasks
 *
 * Provides commands to view, clear, and manage persisted background tasks
 * that survive extension reloads.
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import type { BackgroundManager } from "../features/background-task/manager.js";
import type { TaskPersistence } from "../features/background-task/persistence.js";

export function registerPersistenceCommand(
	pi: ExtensionAPI,
	backgroundManager: BackgroundManager,
): void {
	pi.registerCommand("persistence", {
		description:
			"Manage persisted background tasks — view stats, clear persisted tasks",
		handler: async (args: string, ctx: any) => {
			const subCommand = args.trim().toLowerCase();

			// Access the persistence instance from BackgroundManager
			const persistence = (backgroundManager as any).persistence as
				| TaskPersistence
				| undefined;

			if (!persistence) {
				ctx.ui.notify(
					"\nPersistence is not initialized. Background task persistence requires pi.storage to be available.\n",
					"warning",
				);
				return;
			}

			if (subCommand === "stats" || subCommand === "") {
				// Show persistence statistics
				const stats = persistence.getStats();
				const tasks = persistence.getAllTasks();

				if (stats.total === 0) {
					ctx.ui.notify("\nNo persisted background tasks.\n", "info");
				} else {
					const taskLines = tasks.map((t) => {
						const statusIcon =
							t.status === "running"
								? "🟢"
								: t.status === "pending"
									? "🟡"
									: t.status === "completed"
										? "✅"
										: t.status === "error"
											? "❌"
											: "⛔";
						const timeInfo = t.queuedAt
							? `queued: ${t.queuedAt.toLocaleString()}`
							: "no queue time";
						return `${statusIcon} [${t.id}] ${t.agent}: ${t.description.slice(0, 60)} — ${timeInfo}`;
					});
					ctx.ui.notify(
						`\nPersisted Tasks (${stats.total} total, ${stats.pending} pending, ${stats.running} running, ${stats.completed} completed, ${stats.error} error, ${stats.cancelled} cancelled):\n${taskLines.join("\n")}\n`,
						"info",
					);
				}
			} else if (subCommand === "clear") {
				// Clear all persisted tasks
				const stats = persistence.getStats();
				persistence.clear();
				ctx.ui.notify(
					`\nCleared ${stats.total} persisted background task(s).\n`,
					"success",
				);
			} else if (subCommand === "list") {
				// List all persisted tasks (same as stats but without counts)
				const tasks = persistence.getAllTasks();
				if (tasks.length === 0) {
					ctx.ui.notify("\nNo persisted tasks found.\n", "info");
				} else {
					const taskLines = tasks.map((t) => {
						const statusIcon =
							t.status === "running"
								? "🟢"
								: t.status === "pending"
									? "🟡"
									: t.status === "completed"
										? "✅"
										: t.status === "error"
											? "❌"
											: "⛔";
						return `${statusIcon} [${t.id}] ${t.agent}: ${t.description.slice(0, 80)}`;
					});
					ctx.ui.notify(
						`\nPersisted Tasks (${tasks.length} total):\n${taskLines.join("\n")}\n`,
						"info",
					);
				}
			} else {
				ctx.ui.notify(
					"Usage: /persistence list | /persistence stats | /persistence clear",
					"warning",
				);
			}
		},
	});
}
