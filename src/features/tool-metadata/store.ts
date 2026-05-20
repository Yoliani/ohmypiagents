/**
 * Tool Metadata Store
 *
 * Caches tool execution metadata for analytics and optimization.
 *
 * Features:
 * - Tracks tool execution times
 * - Caches tool output sizes
 * - Records error rates per tool
 * - Provides analytics queries
 */

import { readFileSync, writeFileSync, existsSync } from "fs";
import { join } from "path";

/** Tool execution metadata */
export interface ToolMetadata {
	tool: string;
	sessionId: string;
	callId: string;
	inputSize: number;
	outputSize: number;
	duration: number;
	success: boolean;
	error?: string;
	timestamp: number;
}

/** Metadata store configuration */
export interface ToolMetadataStoreConfig {
	dataDir?: string;
	maxEntries?: number;
}

/** Default data directory */
const DEFAULT_DATA_DIR = join(
	process.env.HOME ?? "",
	".ohmypiagents",
	"metadata",
);

/**
 * Create a tool metadata store.
 */
export function createToolMetadataStore(config: ToolMetadataStoreConfig = {}) {
	const dataDir = config.dataDir ?? DEFAULT_DATA_DIR;
	const maxEntries = config.maxEntries ?? 10_000;
	const metadataFile = join(dataDir, "tool-metadata.json");

	/** Load existing metadata */
	function loadMetadata(): ToolMetadata[] {
		if (!existsSync(metadataFile)) return [];

		try {
			const content = readFileSync(metadataFile, "utf-8");
			return JSON.parse(content) as ToolMetadata[];
		} catch {
			return [];
		}
	}

	/** Save metadata to disk */
	function saveMetadata(metadata: ToolMetadata[]): void {
		// Enforce max entries
		const trimmed = metadata.slice(-maxEntries);

		try {
			writeFileSync(metadataFile, JSON.stringify(trimmed, null, 2), "utf-8");
		} catch {
			// Silently fail — metadata is non-critical
		}
	}

	/** Record tool execution metadata */
	function recordMetadata(entry: Omit<ToolMetadata, "timestamp">): void {
		const metadata = loadMetadata();
		metadata.push({
			...entry,
			timestamp: Date.now(),
		});

		// Enforce max entries
		if (metadata.length > maxEntries) {
			metadata.splice(0, metadata.length - maxEntries);
		}

		saveMetadata(metadata);
	}

	/** Get statistics for a specific tool */
	function getToolStats(tool: string): {
		totalCalls: number;
		successCount: number;
		errorCount: number;
		avgDuration: number;
		avgOutputSize: number;
		errorRate: number;
	} {
		const metadata = loadMetadata();
		const toolEntries = metadata.filter((m) => m.tool === tool);

		if (toolEntries.length === 0) {
			return {
				totalCalls: 0,
				successCount: 0,
				errorCount: 0,
				avgDuration: 0,
				avgOutputSize: 0,
				errorRate: 0,
			};
		}

		const totalCalls = toolEntries.length;
		const successCount = toolEntries.filter((m) => m.success).length;
		const errorCount = totalCalls - successCount;
		const avgDuration =
			toolEntries.reduce((sum, m) => sum + m.duration, 0) / totalCalls;
		const avgOutputSize =
			toolEntries.reduce((sum, m) => sum + m.outputSize, 0) / totalCalls;
		const errorRate = errorCount / totalCalls;

		return {
			totalCalls,
			successCount,
			errorCount,
			avgDuration,
			avgOutputSize,
			errorRate,
		};
	}

	/** Get overall statistics */
	function getOverallStats(): {
		totalTools: number;
		totalCalls: number;
		avgDuration: number;
		avgOutputSize: number;
		overallErrorRate: number;
		topTools: { tool: string; calls: number }[];
	} {
		const metadata = loadMetadata();
		const totalCalls = metadata.length;

		if (totalCalls === 0) {
			return {
				totalTools: 0,
				totalCalls: 0,
				avgDuration: 0,
				avgOutputSize: 0,
				overallErrorRate: 0,
				topTools: [],
			};
		}

		const uniqueTools = new Set(metadata.map((m) => m.tool)).size;
		const avgDuration =
			metadata.reduce((sum, m) => sum + m.duration, 0) / totalCalls;
		const avgOutputSize =
			metadata.reduce((sum, m) => sum + m.outputSize, 0) / totalCalls;
		const errorCount = metadata.filter((m) => !m.success).length;
		const overallErrorRate = errorCount / totalCalls;

		// Count calls per tool
		const toolCounts = new Map<string, number>();
		for (const m of metadata) {
			toolCounts.set(m.tool, (toolCounts.get(m.tool) ?? 0) + 1);
		}

		const topTools = Array.from(toolCounts.entries())
			.map(([tool, calls]) => ({ tool, calls }))
			.sort((a, b) => b.calls - a.calls)
			.slice(0, 10);

		return {
			totalTools: uniqueTools,
			totalCalls,
			avgDuration,
			avgOutputSize,
			overallErrorRate,
			topTools,
		};
	}

	/** Clear all metadata */
	function clear(): void {
		try {
			writeFileSync(metadataFile, "[]", "utf-8");
		} catch {
			// Silently fail
		}
	}

	return {
		recordMetadata,
		getToolStats,
		getOverallStats,
		clear,
	};
}
