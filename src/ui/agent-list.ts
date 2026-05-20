import { matchesKey, truncateToWidth } from "@earendil-works/pi-tui";
import type { Theme } from "@earendil-works/pi-coding-agent";

interface DelegatedTask {
	id: string;
	agent: string;
	task: string;
	status: string;
	createdAt: number;
}

/**
 * UI component for the /agents command
 */
class AgentListComponent {
	private tasks: DelegatedTask[];
	private theme: Theme;
	private onClose: () => void;
	private cachedWidth?: number;
	private cachedLines?: string[];

	constructor(tasks: DelegatedTask[], theme: Theme, onClose: () => void) {
		this.tasks = tasks;
		this.theme = theme;
		this.onClose = onClose;
	}

	handleInput(data: string): void {
		if (matchesKey(data, "escape") || matchesKey(data, "ctrl+c")) {
			this.onClose();
		}
	}

	render(width: number): string[] {
		if (this.cachedLines && this.cachedWidth === width) {
			return this.cachedLines;
		}

		const lines: string[] = [];
		const th = this.theme;

		lines.push("");
		const title = th.fg("accent", " Agents ");
		const headerLine =
			th.fg("borderMuted", "─".repeat(3)) +
			title +
			th.fg("borderMuted", "─".repeat(Math.max(0, width - 8)));
		lines.push(truncateToWidth(headerLine, width));
		lines.push("");

		if (this.tasks.length === 0) {
			lines.push(
				truncateToWidth(
					`  ${th.fg("dim", "No active tasks. Use /orchestrate to start one!")}`,
					width,
				),
			);
		} else {
			const active = this.tasks.filter(
				(t) => t.status !== "complete" && t.status !== "error",
			).length;
			const total = this.tasks.length;
			lines.push(
				truncateToWidth(
					`  ${th.fg("muted", `${active}/${total} active`)}`,
					width,
				),
			);
			lines.push("");

			for (const task of this.tasks.slice(-10)) {
				const statusIcon =
					task.status === "complete"
						? th.fg("success", "✓")
						: task.status === "error"
							? th.fg("error", "✗")
							: th.fg("warning", "⟳");
				const agent = th.fg("accent", task.agent);
				const shortTask = truncateToWidth(task.task, Math.max(20, width - 30));
				lines.push(
					truncateToWidth(`  ${statusIcon} ${agent}: ${shortTask}`, width),
				);
			}
		}

		lines.push("");
		lines.push(
			truncateToWidth(`  ${th.fg("dim", "Press Escape to close")}`, width),
		);
		lines.push("");

		this.cachedWidth = width;
		this.cachedLines = lines;
		return lines;
	}

	invalidate(): void {
		this.cachedWidth = undefined;
		this.cachedLines = undefined;
	}
}

export { AgentListComponent };
