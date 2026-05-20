/**
 * LogPanel — Interactive TUI component for viewing extension logs
 *
 * Renders a scrollable, filterable log viewer overlay in the terminal UI.
 * Shows log entries grouped by level with color-coded icons and timestamps.
 */

import { matchesKey, truncateToWidth } from "@earendil-works/pi-tui";
import type { Theme } from "@earendil-works/pi-coding-agent";
import type { LogBuffer, LogEntry } from "./log-buffer.js";

/** Filter mode for the log panel */
type LogFilter = "all" | "debug" | "info" | "warning" | "error";

interface LogPanelState {
	filter: LogFilter;
	scrollOffset: number;
	maxEntries: number;
}

/**
 * Interactive log panel component.
 *
 * Displays extension logs in a themed terminal overlay with:
 * - Color-coded entries by level (info/warning/error/debug)
 * - Filterable by log level
 * - Scrollable with arrow keys
 * - Real-time stats display
 */
class LogPanelComponent {
	private logBuffer: LogBuffer;
	private theme: Theme;
	private onClose: () => void;
	private state: LogPanelState;

	private cachedWidth?: number;
	private cachedLines?: string[];

	constructor(
		logBuffer: LogBuffer,
		theme: Theme,
		onClose: () => void,
		maxEntries: number = 100,
	) {
		this.logBuffer = logBuffer;
		this.theme = theme;
		this.onClose = onClose;
		this.state = {
			filter: "all",
			scrollOffset: 0,
			maxEntries,
		};
	}

	/** Get currently filtered and paginated entries */
	private getEntries(): LogEntry[] {
		const all = this.logBuffer.getMessages(
			this.state.filter === "all" ? undefined : this.state.filter,
			this.state.maxEntries,
		);
		return all.slice(this.state.scrollOffset);
	}

	/** Format a timestamp to HH:MM:SS */
	private formatTimestamp(ts: number): string {
		const d = new Date(ts);
		return d.toLocaleTimeString("en-US", {
			hour12: false,
			hour: "2-digit",
			minute: "2-digit",
			second: "2-digit",
		});
	}

	/** Status icon and color for a log level */
	private levelIcon(level: LogEntry["level"], th: Theme): string {
		switch (level) {
			case "error":
				return th.fg("error", "✗");
			case "warning":
				return th.fg("warning", "⚠");
			case "info":
				return th.fg("success", "✓");
			case "debug":
				return th.fg("dim", "·");
		}
	}

	/** Color label for a log level */
	private levelLabel(level: LogEntry["level"], th: Theme): string {
		switch (level) {
			case "error":
				return th.fg("error", "ERROR");
			case "warning":
				return th.fg("warning", "WARN ");
			case "info":
				return th.fg("success", "INFO ");
			case "debug":
				return th.fg("dim", "DEBUG");
		}
	}

	/** Main render method with caching */
	render(width: number): string[] {
		if (this.cachedLines && this.cachedWidth === width) {
			return this.cachedLines;
		}

		const lines: string[] = [];
		const th = this.theme;
		const stats = this.logBuffer.getStats();
		const entries = this.getEntries();
		const total = this.logBuffer.getMessages().length;
		const shown = entries.length;

		// Header
		lines.push("");
		const title = th.fg("accent", " Logs ");
		const headerLine =
			th.fg("borderMuted", "─".repeat(3)) +
			title +
			th.fg("borderMuted", "─".repeat(Math.max(0, width - 6)));
		lines.push(truncateToWidth(headerLine, width));
		lines.push("");

		// Stats bar
		const filterLabel =
			this.state.filter === "all"
				? th.fg("accent", "all")
				: th.fg("accent", this.state.filter.toUpperCase());
		lines.push(
			truncateToWidth(
				`  ${th.fg("muted", `${stats.total} entries · Filter: ${filterLabel} · Showing ${shown}`)}`,
				width,
			),
		);
		lines.push("");

		if (total === 0) {
			lines.push(
				truncateToWidth(`  ${th.fg("dim", "No log entries yet.")}`, width),
			);
		} else if (entries.length === 0) {
			lines.push(
				truncateToWidth(
					`  ${th.fg("dim", "No entries match the current filter.")}`,
					width,
				),
			);
		} else {
			// Render each log entry
			for (const entry of entries) {
				const time = th.fg("dim", this.formatTimestamp(entry.timestamp));
				const icon = this.levelIcon(entry.level, th);
				const label = this.levelLabel(entry.level, th);
				const source = th.fg("muted", entry.source);
				const msg = entry.message;
				const availableWidth = Math.max(20, width - 12);
				const truncatedMsg = truncateToWidth(msg, availableWidth);

				lines.push(
					truncateToWidth(
						`  ${time} ${icon} ${label} ${source}: ${truncatedMsg}`,
						width,
					),
				);
			}
		}

		// Footer with controls
		lines.push("");
		lines.push(
			truncateToWidth(
				`  ${th.fg("dim", "↑↓ Scroll · f: filter · l: clear · q: close")}`,
				width,
			),
		);
		lines.push("");

		this.cachedWidth = width;
		this.cachedLines = lines;
		return lines;
	}

	/** Handle keyboard input */
	handleInput(data: string): void {
		if (
			matchesKey(data, "escape") ||
			matchesKey(data, "ctrl+c") ||
			matchesKey(data, "q")
		) {
			this.onClose();
			return;
		}

		const totalFiltered = this.logBuffer.getMessages(
			this.state.filter === "all" ? undefined : this.state.filter,
		).length;

		if (matchesKey(data, "up")) {
			if (this.state.scrollOffset < totalFiltered - 1) {
				this.state.scrollOffset++;
				this.invalidate();
			}
			return;
		}

		if (matchesKey(data, "down")) {
			if (this.state.scrollOffset > 0) {
				this.state.scrollOffset--;
				this.invalidate();
			}
			return;
		}

		// Cycle filter: all → debug → info → warning → error → all
		if (matchesKey(data, "f")) {
			const filters: LogFilter[] = ["all", "debug", "info", "warning", "error"];
			const currentIdx = filters.indexOf(this.state.filter);
			this.state.filter = filters[(currentIdx + 1) % filters.length];
			this.state.scrollOffset = 0;
			this.invalidate();
			return;
		}

		// Clear logs
		if (matchesKey(data, "l")) {
			this.logBuffer.clear();
			this.state.scrollOffset = 0;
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

export { LogPanelComponent };
