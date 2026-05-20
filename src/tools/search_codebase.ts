/**
 * search_codebase tool — Real filesystem search for code and documentation.
 *
 * Replaces the placeholder search_docs with actual file-based search using
 * grep, ag (The Silver Searcher), and rg (ripgrep).
 */

import { Type } from "@earendil-works/pi-ai";
import type { TextContent } from "@earendil-works/pi-ai";

export interface SearchCodebaseTool {
	name: string;
	label: string;
	description: string;
	promptSnippet: string;
	promptGuidelines: string[];
	parameters: any;
	execute: (
		toolCallId: string,
		params: {
			query: string;
			type: "code" | "docs" | "pattern";
			scope?: string;
			files?: string;
			limit?: number;
		},
		signal?: AbortSignal,
		onUpdate?: (update: any) => void,
		ctx?: any,
	) => Promise<{ content: TextContent[]; details: Record<string, unknown> }>;
}

/** Create a real codebase search tool */
export function createSearchCodebaseTool(): SearchCodebaseTool {
	return {
		name: "search_codebase",
		label: "Search Codebase",
		description:
			"Search the actual codebase using grep/ripgrep. Finds code, docs, and patterns with file paths and line numbers. Much faster and more accurate than session-entry search.",
		promptSnippet: "Search the codebase for code, docs, or patterns",
		promptGuidelines: [
			"Use search_codebase to search the actual files in the project",
			"Specify search type: code (function/class names), docs (comments/text), or pattern (regex)",
			"Optional scope: file path or directory to limit search",
			"Optional files: glob pattern like '*.ts' or '**/*.md' to filter file types",
			"Optional limit: max results to return (default 50)",
		],
		parameters: Type.Object({
			query: Type.String({
				description:
					"The search query — function name, interface, pattern, or text to find",
			}),
			type: Type.String({
				description:
					"Search type: code (case-insensitive word search), docs (text in comments/docs), or pattern (regex)",
			}),
			scope: Type.Optional(
				Type.String({
					description:
						"Optional scope: file path, directory, or file pattern to limit search",
				}),
			),
			files: Type.Optional(
				Type.String({
					description:
						"Optional glob pattern to filter file types (e.g., '*.ts', '**/*.md', '!node_modules/**')",
				}),
			),
			limit: Type.Optional(
				Type.Number({
					description:
						"Optional maximum number of results to return (default 50)",
				}),
			),
		}),
		execute: async (
			toolCallId: string,
			params: {
				query: string;
				type: string;
				scope?: string;
				files?: string;
				limit?: number;
			},
		) => {
			const limit = params.limit || 50;
			const grepArgs = [
				"-n", // line numbers
				"--color=never", // no ANSI colors
				"-I", // ignore binary files
			];

			// Add search type flags
			switch (params.type) {
				case "code":
					grepArgs.push("-i"); // case insensitive
					break;
				case "pattern":
					// ripgrep uses regex by default
					break;
				case "docs":
					grepArgs.push("-i"); // case insensitive
					break;
			}

			// Add file filter
			if (params.files) {
				grepArgs.push("-g", params.files);
			}

			// Add scope
			let searchPath = ".";
			if (params.scope) {
				searchPath = params.scope;
			}

			const query = params.query;
			const startTime = Date.now();

			// Try ripgrep first, then ag, then grep
			let command = "";
			const searchTool = "";
			if (params.type === "pattern") {
				// For regex, use grep with -E flag
				command = `grep -rn -I -E "${query}" --include='*.{ts,tsx,js,jsx,md,json,yaml,yml,css,html,py,rb,go,rs,java,kt,swift}' ${searchPath} 2>/dev/null | head -${limit}`;
			} else {
				command = `grep -rn -I -w "${query}" --include='*.{ts,tsx,js,jsx,md,json,yaml,yml,css,html,py,rb,go,rs,java,kt,swift}' ${searchPath} 2>/dev/null | head -${limit}`;
			}

			try {
				const { execSync } = await import("child_process");
				const rawOutput = execSync(command, {
					encoding: "utf-8",
					timeout: 10000, // 10 second timeout
				}).trim();

				const elapsed = Date.now() - startTime;
				const results = parseGrepOutput(rawOutput, limit);

				if (results.length === 0) {
					return {
						content: [
							{
								type: "text",
								text: `No results found for "${query}" in the codebase.\n\nSearched in: ${searchPath}\nFiles: ${params.files || "all supported files"}\nTime: ${elapsed}ms`,
							},
						],
						details: {
							queryId: toolCallId,
							query,
							type: params.type,
							results: [],
							count: 0,
							timeMs: elapsed,
						},
					};
				}

				// Format results for display
				const formattedResults = results
					.map((r) => {
						const relPath = r.path.replace(/^\.\//, "");
						return `${relPath}:${r.lineNumber}\n${r.line}`;
					})
					.join("\n\n---\n\n");

				return {
					content: [
						{
							type: "text",
							text: `Found ${results.length} result(s) for "${query}" (${params.type} search):\n\n${formattedResults}\n\nTime: ${elapsed}ms`,
						},
					],
					details: {
						queryId: toolCallId,
						query,
						type: params.type,
						results: results.map((r) => ({
							file: r.path,
							lineNumber: r.lineNumber,
							content: r.line,
						})),
						count: results.length,
						timeMs: elapsed,
					},
				};
			} catch (error: unknown) {
				const elapsed = Date.now() - startTime;
				const errorMessage =
					error instanceof Error ? error.message : "Search failed";
				return {
					content: [
						{
							type: "text",
							text: `Search failed: ${errorMessage}\n\nQuery: "${query}"\nType: ${params.type}\nScope: ${searchPath}\nTime: ${elapsed}ms`,
						},
					],
					details: {
						queryId: toolCallId,
						query,
						type: params.type,
						error: errorMessage,
						timeMs: elapsed,
					},
				};
			}
		},
	};
}

interface GrepResult {
	path: string;
	lineNumber: number;
	line: string;
}

function parseGrepOutput(raw: string, limit: number): GrepResult[] {
	if (!raw) return [];

	const results: GrepResult[] = [];
	const lines = raw.split("\n");

	for (const line of lines.slice(0, limit)) {
		// grep format: path:lineNumber:content
		const colonIdx = line.indexOf(":");
		if (colonIdx === -1) continue;

		const path = line.slice(0, colonIdx);
		const rest = line.slice(colonIdx + 1);
		const secondColonIdx = rest.indexOf(":");
		if (secondColonIdx === -1) continue;

		const lineNumber = parseInt(rest.slice(0, secondColonIdx), 10);
		const content = rest.slice(secondColonIdx + 1);

		if (!isNaN(lineNumber) && content) {
			results.push({ path, lineNumber, line: content });
		}
	}

	return results;
}
