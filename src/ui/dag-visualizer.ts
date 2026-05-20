/**
 * DAG Visualizer — Interactive UI component for visualizing task dependency graphs
 *
 * Renders a rich, themed, interactive view of DAGs showing:
 * - Progress bars and status summaries
 * - Dependency trees with status icons and colored edges
 * - Filterable task lists grouped by status
 * - Keyboard navigation (arrows, escape to close)
 *
 * Integrates with pi-tui's Component interface for overlay rendering.
 */

import { matchesKey, truncateToWidth } from "@earendil-works/pi-tui";
import type { Theme } from "@earendil-works/pi-coding-agent";
import type {
	TaskDAGManager,
	TaskDAG,
	DAGTask,
} from "../features/task-dag/manager.js";

/** Layout mode for the visualizer */
type DAGViewMode = "tree" | "list" | "overview";

interface DAGVisualizerState {
	mode: DAGViewMode;
	selectedDagIndex: number;
	selectedTaskIndex: number;
	showDetail: boolean;
}

/**
 * Interactive DAG visualization component.
 *
 * Provides a rich terminal UI for viewing task dependency graphs
 * with progress bars, dependency trees, and status summaries.
 */
class DAGVisualizerComponent {
	private dagManager: TaskDAGManager;
	private theme: Theme;
	private onClose: () => void;
	private state: DAGVisualizerState;

	private cachedWidth?: number;
	private cachedLines?: string[];

	constructor(
		dagManager: TaskDAGManager,
		theme: Theme,
		onClose: () => void,
		initialMode: DAGViewMode = "overview",
	) {
		this.dagManager = dagManager;
		this.theme = theme;
		this.onClose = onClose;
		this.state = {
			mode: initialMode,
			selectedDagIndex: 0,
			selectedTaskIndex: 0,
			showDetail: false,
		};
	}

	/** Get the currently selected DAG */
	private getSelectedDAG(): {
		dag: TaskDAG;
		status: ReturnType<TaskDAGManager["getStatus"]>;
	} | null {
		const dags = this.dagManager.listDAGs();
		if (dags.length === 0) return null;
		const idx = Math.min(this.state.selectedDagIndex, dags.length - 1);
		const dag = this.dagManager.getDAG(dags[idx].id);
		if (!dag) return null;
		const status = this.dagManager.getStatus(dag.id);
		return { dag, status };
	}

	/** Build a progress bar string */
	private progressBar(
		current: number,
		total: number,
		width: number,
		theme: Theme,
	): string {
		if (total === 0) {
			return theme.fg("dim", "░".repeat(width));
		}
		const filled = Math.round((current / total) * width);
		const empty = width - filled;
		const bar =
			theme.fg("success", "█".repeat(Math.max(0, filled))) +
			theme.fg("borderMuted", "░".repeat(Math.max(0, empty)));
		return bar;
	}

	/** Status icon with color */
	private statusIcon(status: string, theme: Theme): string {
		switch (status) {
			case "completed":
				return theme.fg("success", "✓");
			case "error":
				return theme.fg("error", "✗");
			case "running":
				return theme.fg("warning", "⟳");
			case "pending":
			case "cancelled":
				return theme.fg("dim", "○");
			default:
				return theme.fg("dim", "·");
		}
	}

	/** Status label with color */
	private statusLabel(status: string, theme: Theme): string {
		switch (status) {
			case "completed":
				return theme.fg("success", "Completed");
			case "error":
				return theme.fg("error", "Failed");
			case "running":
				return theme.fg("warning", "Running");
			case "pending":
			case "cancelled":
				return theme.fg("dim", "Cancelled");
			default:
				return theme.fg("dim", "Unknown");
		}
	}

	/** Build the overview mode rendering */
	private renderOverview(width: number): string[] {
		const lines: string[] = [];
		const th = this.theme;
		const dags = this.dagManager.listDAGs();
		const stats = this.dagManager.getStats();

		// Header
		lines.push("");
		const title = th.fg("accent", " DAG Visualizer ");
		const headerLine =
			th.fg("borderMuted", "─".repeat(3)) +
			title +
			th.fg("borderMuted", "─".repeat(Math.max(0, width - 14)));
		lines.push(truncateToWidth(headerLine, width));
		lines.push("");

		// Summary stats
		lines.push(
			truncateToWidth(
				`  ${th.fg("muted", `${stats.totalDAGs} DAGs · ${stats.totalTasks} tasks · ${stats.completionRate}% complete`)}`,
				width,
			),
		);
		lines.push("");

		if (dags.length === 0) {
			lines.push(
				truncateToWidth(
					`  ${th.fg("dim", "No DAGs yet. Create one with: /dag create <id> <name>")}`,
					width,
				),
			);
		} else {
			// DAG cards
			const maxDagsToShow = Math.min(dags.length, 10);
			for (let i = 0; i < maxDagsToShow; i++) {
				const dagInfo = dags[i];
				const status = this.dagManager.getStatus(dagInfo.id);
				if (!status) continue;

				const isSelected = i === this.state.selectedDagIndex;
				const prefix = isSelected ? th.fg("accent", "▸ ") : "  ";

				lines.push(
					truncateToWidth(
						`${prefix}${th.fg("accent", dagInfo.name)} (${dagInfo.id})`,
						width,
					),
				);

				// Progress bar
				const barWidth = Math.min(40, Math.max(10, width - 20));
				const bar = this.progressBar(
					status.completed,
					status.total,
					barWidth,
					th,
				);
				lines.push(
					truncateToWidth(
						`    ${bar} ${status.progress}% (${status.completed}/${status.total})`,
						width,
					),
				);

				// Status breakdown
				const completedLabel = th.fg("success", `✓ ${status.completed}`);
				const failedLabel =
					status.failed > 0
						? th.fg("error", ` ✗ ${status.failed}`)
						: th.fg("dim", ` · 0 failed`);
				const pendingLabel = th.fg("dim", ` ○ ${status.pending}`);
				lines.push(
					truncateToWidth(
						`    ${completedLabel}${failedLabel}${pendingLabel}`,
						width,
					),
				);

				// Completion badge
				if (status.allDone) {
					lines.push(
						truncateToWidth(
							`    ${th.fg("success", "🎉 All tasks completed!")}`,
							width,
						),
					);
				}

				lines.push("");
			}

			if (dags.length > 10) {
				lines.push(
					truncateToWidth(`  ... and ${dags.length - 10} more DAGs`, width),
				);
				lines.push("");
			}
		}

		// Footer with mode hints
		lines.push(
			truncateToWidth(
				`  ${th.fg("dim", "↑↓ Select DAG · t: Tree · l: List · o: Overview · Enter: Select · Esc: Close")}`,
				width,
			),
		);
		lines.push("");

		this.cachedWidth = width;
		this.cachedLines = lines;
		return lines;
	}

	/** Build the tree mode rendering */
	private renderTree(width: number): string[] {
		const lines: string[] = [];
		const th = this.theme;
		const selected = this.getSelectedDAG();

		// Header
		lines.push("");
		const title = selected
			? th.fg("accent", ` DAG: ${selected.dag.name} `)
			: th.fg("accent", " DAG Visualizer ");
		const headerLine =
			th.fg("borderMuted", "─".repeat(3)) +
			title +
			th.fg("borderMuted", "─".repeat(Math.max(0, width - title.length - 6)));
		lines.push(truncateToWidth(headerLine, width));
		lines.push("");

		if (!selected) {
			lines.push(
				truncateToWidth(
					`  ${th.fg("dim", "No DAGs available. Create one with: /dag create <id> <name>")}`,
					width,
				),
			);
		} else {
			const { dag, status } = selected;
			const tasks = Array.from(dag.tasks.values());

			// Summary
			const barWidth = Math.min(30, Math.max(10, width - 20));
			const bar = this.progressBar(
				status!.completed,
				status!.total,
				barWidth,
				th,
			);
			lines.push(
				truncateToWidth(
					`  ${bar} ${status!.progress}% (${status!.completed}/${status!.total})`,
					width,
				),
			);
			lines.push("");

			if (tasks.length === 0) {
				lines.push(
					truncateToWidth(
						`  ${th.fg("dim", "No tasks in this DAG. Add tasks with: /dag create <id> <name> then add tasks via delegate")}`,
						width,
					),
				);
			} else {
				// Group tasks by status
				const completedTasks = tasks.filter((t) => t.status === "completed");
				const failedTasks = tasks.filter((t) => t.status === "error");
				const runningTasks = tasks.filter((t) => t.status === "running");
				const pendingTasks = tasks.filter(
					(t) => t.status === "pending" || t.status === "cancelled",
				);

				// Build dependency tree
				const taskMap = new Map<string, DAGTask>();
				for (const task of tasks) {
					taskMap.set(task.id, task);
				}

				// Find root tasks (no dependencies or all deps satisfied)
				const rootTasks = tasks.filter(
					(t) => !t.dependencies || t.dependencies.length === 0,
				);

				// Draw tree
				const visited = new Set<string>();
				const treeWidth = Math.min(width - 6, 60);

				if (rootTasks.length > 0) {
					for (const root of rootTasks) {
						const treeLines = this.buildTreeLines(
							root,
							taskMap,
							visited,
							0,
							treeWidth,
							th,
						);
						lines.push(...treeLines);
					}
				}

				// Show orphan tasks (not reached from roots)
				for (const task of tasks) {
					if (!visited.has(task.id)) {
						const treeLines = this.buildTreeLines(
							task,
							taskMap,
							visited,
							0,
							treeWidth,
							th,
						);
						lines.push(...treeLines);
					}
				}

				// Legend
				lines.push("");
				lines.push(
					truncateToWidth(
						`  ${th.fg("success", "✓")} Completed  ${th.fg("error", "✗")} Failed  ${th.fg("warning", "⟳")} Running  ${th.fg("dim", "○")} Pending`,
						width,
					),
				);
			}
		}

		// Footer
		lines.push("");
		lines.push(
			truncateToWidth(
				`  ${th.fg("dim", "↑↓ Select DAG · t: Tree · l: List · o: Overview · Esc: Close")}`,
				width,
			),
		);
		lines.push("");

		this.cachedWidth = width;
		this.cachedLines = lines;
		return lines;
	}

	/** Build tree lines for a single task and its children */
	private buildTreeLines(
		task: DAGTask,
		taskMap: Map<string, DAGTask>,
		visited: Set<string>,
		depth: number,
		maxWidth: number,
		th: Theme,
	): string[] {
		if (visited.has(task.id)) {
			return [];
		}
		visited.add(task.id);

		const lines: string[] = [];
		const indent = "  ".repeat(depth);
		const prefix = depth === 0 ? "" : "├── ";
		const shortId = task.id.length > 12 ? task.id.slice(0, 10) + "…" : task.id;
		const shortTask = task.description
			? truncateToWidth(
					task.description,
					Math.max(20, maxWidth - shortId.length - 8),
				)
			: "";

		const statusIcon = this.statusIcon(task.status, th);
		const statusColor =
			task.status === "completed"
				? th.fg("success", statusIcon)
				: task.status === "error"
					? th.fg("error", statusIcon)
					: task.status === "running"
						? th.fg("warning", statusIcon)
						: th.fg("dim", statusIcon);

		const taskLine = `${indent}${prefix}${statusColor} ${th.fg("accent", shortId)}${shortTask ? ` — ${truncateToWidth(shortTask, maxWidth - shortId.length - 12)}` : ""}`;
		lines.push(truncateToWidth(taskLine, maxWidth + 6));

		// Show dependencies
		if (task.dependencies && task.dependencies.length > 0) {
			const depShorts = task.dependencies
				.map((d) => (d.length > 10 ? d.slice(0, 8) + "…" : d))
				.join(", ");
			lines.push(
				truncateToWidth(
					`${indent}    ${th.fg("dim", `depends on: ${depShorts}`)}`,
					maxWidth + 6,
				),
			);
		}

		// Show children
		const children = Array.from(taskMap.values()).filter((t) =>
			t.dependencies?.includes(task.id),
		);

		for (const child of children) {
			const childLines = this.buildTreeLines(
				child,
				taskMap,
				visited,
				depth + 1,
				maxWidth,
				th,
			);
			lines.push(...childLines);
		}

		return lines;
	}

	/** Build the list mode rendering */
	private renderList(width: number): string[] {
		const lines: string[] = [];
		const th = this.theme;
		const selected = this.getSelectedDAG();

		// Header
		lines.push("");
		const title = selected
			? th.fg("accent", ` Tasks: ${selected.dag.name} `)
			: th.fg("accent", " DAG Visualizer ");
		const headerLine =
			th.fg("borderMuted", "─".repeat(3)) +
			title +
			th.fg("borderMuted", "─".repeat(Math.max(0, width - title.length - 6)));
		lines.push(truncateToWidth(headerLine, width));
		lines.push("");

		if (!selected) {
			lines.push(
				truncateToWidth(`  ${th.fg("dim", "No DAGs available.")}`, width),
			);
		} else {
			const { dag, status } = selected;
			const tasks = Array.from(dag.tasks.values());

			if (tasks.length === 0) {
				lines.push(
					truncateToWidth(`  ${th.fg("dim", "No tasks in this DAG.")}`, width),
				);
			} else {
				// Group by status
				const groups: Array<{
					label: string;
					color: string;
					tasks: DAGTask[];
				}> = [
					{
						label: "Running",
						color: "warning",
						tasks: tasks.filter((t) => t.status === "running"),
					},
					{
						label: "Pending",
						color: "dim",
						tasks: tasks.filter(
							(t) => t.status === "pending" || t.status === "cancelled",
						),
					},
					{
						label: "Completed",
						color: "success",
						tasks: tasks.filter((t) => t.status === "completed"),
					},
					{
						label: "Failed",
						color: "error",
						tasks: tasks.filter((t) => t.status === "error"),
					},
				];

				let taskIndex = 0;
				for (const group of groups) {
					if (group.tasks.length === 0) continue;

					lines.push(
						truncateToWidth(
							`  ${th.fg(group.color as keyof Theme["fg"] & string, `── ${group.label} (${group.tasks.length}) ──`)}`,
							width,
						),
					);

					for (const task of group.tasks) {
						const isSelected = taskIndex === this.state.selectedTaskIndex;
						const prefix = isSelected ? th.fg("accent", "▸ ") : "  ";
						const statusIcon = this.statusIcon(task.status, th);
						const shortId =
							task.id.length > 15 ? task.id.slice(0, 13) + "…" : task.id;
						const shortTask = task.description
							? truncateToWidth(task.description, Math.max(20, width - 30))
							: "";

						lines.push(
							truncateToWidth(
								`${prefix}${th.fg(group.color as keyof Theme["fg"] & string, statusIcon)} ${th.fg("accent", shortId)}${shortTask ? ` — ${shortTask}` : ""}`,
								width,
							),
						);

						if (task.dependencies && task.dependencies.length > 0) {
							const depShorts = task.dependencies
								.map((d) => (d.length > 10 ? d.slice(0, 8) + "…" : d))
								.join(", ");
							lines.push(
								truncateToWidth(
									`    ${th.fg("dim", `depends on: ${depShorts}`)}`,
									width,
								),
							);
						}

						taskIndex++;
					}

					lines.push("");
				}
			}
		}

		// Footer
		lines.push("");
		lines.push(
			truncateToWidth(
				`  ${th.fg("dim", "↑↓ Select DAG · t: Tree · l: List · o: Overview · Esc: Close")}`,
				width,
			),
		);
		lines.push("");

		this.cachedWidth = width;
		this.cachedLines = lines;
		return lines;
	}

	/** Main render method */
	render(width: number): string[] {
		if (this.cachedLines && this.cachedWidth === width) {
			return this.cachedLines;
		}

		switch (this.state.mode) {
			case "tree":
				return this.renderTree(width);
			case "list":
				return this.renderList(width);
			case "overview":
			default:
				return this.renderOverview(width);
		}
	}

	/** Handle keyboard input */
	handleInput(data: string): void {
		const dags = this.dagManager.listDAGs();

		if (matchesKey(data, "escape") || matchesKey(data, "ctrl+c")) {
			this.onClose();
			return;
		}

		if (matchesKey(data, "up") && dags.length > 0) {
			this.state.selectedDagIndex =
				(this.state.selectedDagIndex - 1 + dags.length) % dags.length;
			this.invalidate();
			return;
		}

		if (matchesKey(data, "down") && dags.length > 0) {
			this.state.selectedDagIndex =
				(this.state.selectedDagIndex + 1) % dags.length;
			this.invalidate();
			return;
		}

		// Mode switching
		if (matchesKey(data, "t")) {
			this.state.mode = "tree";
			this.invalidate();
			return;
		}

		if (matchesKey(data, "l")) {
			this.state.mode = "list";
			this.invalidate();
			return;
		}

		if (matchesKey(data, "o")) {
			this.state.mode = "overview";
			this.invalidate();
			return;
		}
	}

	/** Invalidate cached render */
	invalidate(): void {
		this.cachedWidth = undefined;
		this.cachedLines = undefined;
	}
}

export { DAGVisualizerComponent };
export type { DAGViewMode };
