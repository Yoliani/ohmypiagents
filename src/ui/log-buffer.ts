/**
 * LogBuffer — In-memory log collection for the extension
 *
 * Collects log messages with level, timestamp, source, and message.
 * Maintains a fixed-size buffer (auto-trims oldest entries).
 * Used by LogPanelComponent for rendering in the TUI overlay.
 */

interface LogEntry {
	id: string;
	level: "debug" | "info" | "warning" | "error";
	message: string;
	source: string;
	timestamp: number;
}

interface LogStats {
	total: number;
	byLevel: Record<string, number>;
	bySource: Record<string, number>;
}

class LogBuffer {
	private entries: LogEntry[] = [];
	private counter = 0;
	private readonly maxSize: number;

	constructor(maxSize: number = 500) {
		this.maxSize = maxSize;
	}

	/** Add a log entry */
	add(level: LogEntry["level"], message: string, source: string): LogEntry {
		const entry: LogEntry = {
			id: `log_${++this.counter}_${Date.now()}`,
			level,
			message,
			source,
			timestamp: Date.now(),
		};

		this.entries.push(entry);

		// Auto-trim oldest entries when buffer exceeds max size
		if (this.entries.length > this.maxSize) {
			this.entries = this.entries.slice(-this.maxSize);
		}

		return entry;
	}

	/** Get log entries, optionally filtered by level and limited by count */
	getMessages(levelFilter?: LogEntry["level"], count?: number): LogEntry[] {
		let entries = this.entries;

		if (levelFilter) {
			entries = entries.filter((e) => e.level === levelFilter);
		}

		if (count) {
			entries = entries.slice(-count);
		}

		return entries;
	}

	/** Clear all log entries */
	clear(): void {
		this.entries = [];
	}

	/** Get statistics about the log buffer */
	getStats(): LogStats {
		const byLevel: Record<string, number> = {};
		const bySource: Record<string, number> = {};

		for (const entry of this.entries) {
			byLevel[entry.level] = (byLevel[entry.level] || 0) + 1;
			bySource[entry.source] = (bySource[entry.source] || 0) + 1;
		}

		return {
			total: this.entries.length,
			byLevel,
			bySource,
		};
	}

	/** Get the current number of entries */
	get length(): number {
		return this.entries.length;
	}
}

export { LogBuffer };
export type { LogEntry, LogStats };
