/**
 * /dag command — Manage task dependency graphs (DAGs)
 *
 * Enables creating and managing task workflows with explicit dependencies.
 * Includes an interactive DAG visualizer UI component.
 */

import type { ExtensionAPI, Theme } from "@earendil-works/pi-coding-agent";
import type { TUI } from "@earendil-works/pi-tui";
import type { TaskDAGManager } from "../features/task-dag/manager.js";
import { DAGVisualizerComponent } from "../ui/dag-visualizer.js";

export function registerDAGCommand(
	pi: ExtensionAPI,
	dagManager: TaskDAGManager,
): void {
	pi.registerCommand("dag", {
		description: "Manage task dependency graphs — create, list, check status",
		handler: async (args: string, ctx: any) => {
			const subCommand = args.trim().toLowerCase();

			if (subCommand === "list" || subCommand === "") {
				const dags = dagManager.listDAGs();
				if (dags.length === 0) {
					ctx.ui.notify(
						"\nNo task DAGs found. Create one with: /dag create <id> <name>\n",
						"info",
					);
				} else {
					const stats = dagManager.getStats();
					const dagLines = dags.map((d) => {
						const status = dagManager.getStatus(d.id);
						if (status) {
							return `  ${d.id}: ${status.name} (${status.progress}% done, ${status.completed}/${status.total} tasks)`;
						}
						return `  ${d.id}: ${d.name}`;
					});
					ctx.ui.notify(
						`\nTask DAGs (${stats.totalDAGs} DAGs, ${stats.totalTasks} tasks, ${stats.completionRate}% complete):\n${dagLines.join("\n")}\n`,
						"info",
					);
				}
			} else if (subCommand === "stats") {
				const stats = dagManager.getStats();
				ctx.ui.notify(
					`\nDAG Statistics:\n  Total DAGs: ${stats.totalDAGs}\n  Total Tasks: ${stats.totalTasks}\n  Completed: ${stats.totalCompleted}\n  Failed: ${stats.totalFailed}\n  Completion Rate: ${stats.completionRate}%\n`,
					"info",
				);
			} else if (subCommand.startsWith("create ")) {
				const parts = subCommand.replace("create ", "").split(" ", 2);
				if (parts.length >= 2) {
					const id = parts[0];
					const name = parts.slice(1).join(" ");
					dagManager.createDAG(id, name);
					ctx.ui.notify(`DAG created: ${id} (${name})\n`, "success");
				} else {
					ctx.ui.notify("Usage: /dag create <id> <name>", "warning");
				}
			} else if (subCommand.startsWith("status ")) {
				const dagId = subCommand.replace("status ", "").trim();
				const status = dagManager.getStatus(dagId);
				if (status) {
					const icon = status.allDone
						? "✅"
						: status.progress === 0
							? "⏸️"
							: "🔄";
					ctx.ui.notify(
						`\n${icon} DAG: ${status.name}\n  Progress: ${status.progress}% (${status.completed}/${status.total} tasks)\n  Completed: ${status.completed} | Failed: ${status.failed} | Pending: ${status.pending}\n  All Done: ${status.allDone ? "Yes" : "No"}\n`,
						status.allDone ? "success" : status.failed > 0 ? "warning" : "info",
					);
				} else {
					ctx.ui.notify(`DAG '${dagId}' not found.\n`, "warning");
				}
			} else if (
				subCommand === "visualize" ||
				subCommand === "viz" ||
				subCommand === "view"
			) {
				// Open interactive DAG visualizer UI
				const dags = dagManager.listDAGs();
				if (dags.length === 0) {
					ctx.ui.notify(
						"\nNo DAGs to visualize. Create one with: /dag create <id> <name>\n",
						"warning",
					);
				} else {
					ctx.ui.custom(
						(tui: TUI, theme: Theme, _keybindings: any, done: () => void) => {
							const visualizer = new DAGVisualizerComponent(
								dagManager,
								theme,
								() => {
									done();
								},
								"overview",
							);
							tui.showOverlay(visualizer);
						},
					);
				}
			} else if (subCommand === "help" || subCommand.startsWith("help ")) {
				ctx.ui.notify(
					`\nDAG Commands:\n  /dag list              — List all DAGs\n  /dag stats             — Show DAG statistics\n  /dag create <id> <name> — Create a new DAG\n  /dag status <id>       — Check DAG status\n  /dag visualize         — Open interactive DAG visualizer UI\n  /dag help              — Show this help\n`,
					"info",
				);
			} else {
				ctx.ui.notify(
					"Usage: /dag list | /dag stats | /dag create <id> <name> | /dag status <id> | /dag visualize\nFor more help: /dag help\n",
					"warning",
				);
			}
		},
	});
}
