/**
 * AST-Grep Tool
 *
 * Semantic code search using AST patterns.
 * Inspired by oh-my-openagent's ast-grep tool:
 * https://github.com/code-yeongyu/oh-my-openagent/tree/master/src/tools/ast-grep
 *
 * Features:
 * - AST-aware pattern matching (not text search)
 * - Language-specific parsing
 * - Meta-variables ($NAME, $$$BODY)
 * - Structured results with line numbers and context
 */

import { execSync } from "child_process";
import { existsSync } from "fs";
import { join } from "path";

/** AST-grep request */
export interface AstGrepRequest {
	pattern: string;
	lang: string;
	paths?: string[];
	selector?: string;
	context?: number;
}

/** AST-grep result */
export interface AstGrepResult {
	file: string;
	line: number;
	column: number;
	match: string;
	context: string;
	selection?: string;
}

/**
 * Check if sg (ast-grep CLI) is available.
 */
function hasAstGrep(): boolean {
	try {
		execSync("which sg", { stdio: "ignore" });
		return true;
	} catch {
		return false;
	}
}

/**
 * Run ast-grep search.
 */
function runAstGrepSearch(
	request: AstGrepRequest,
	projectDir: string,
): AstGrepResult[] {
	if (!hasAstGrep()) {
		return [
			{
				file: "N/A",
				line: 0,
				column: 0,
				match: "ast-grep (sg) CLI not found",
				context:
					"Install with: npm install -g @ast-grep/cli\nOr: brew install ast-grep",
			},
		];
	}

	const langMap: Record<string, string> = {
		typescript: "tsx",
		ts: "tsx",
		javascript: "jsx",
		js: "jsx",
		python: "python",
		go: "go",
		rust: "rust",
		java: "java",
		cpp: "cpp",
		c: "c",
		ruby: "ruby",
		php: "php",
		swift: "swift",
		kotlin: "kotlin",
		scala: "scala",
	};

	const lang = langMap[request.lang] ?? request.lang;
	const paths = request.paths ?? [projectDir];
	const contextFlag = request.context ? `-C ${request.context}` : "";
	const selectorFlag = request.selector ? `--selector ${request.selector}` : "";
	const pathArgs = paths.map((p) => join(projectDir, p)).join(" ");

	try {
		const output = execSync(
			`sg -p "${request.pattern}" -l ${lang} ${contextFlag} ${selectorFlag} ${pathArgs}`,
			{ encoding: "utf-8", timeout: 30000 },
		);

		if (!output.trim()) return [];

		// Parse sg output (format: file:line:col: match)
		const results: AstGrepResult[] = [];
		for (const line of output.trim().split("\n")) {
			const match = line.match(/^([^:]+):(\d+):(\d+):(.+)$/);
			if (match) {
				const [, file, lineStr, colStr, context] = match;
				results.push({
					file,
					line: Number(lineStr),
					column: Number(colStr),
					match: match[4],
					context: context.trim(),
				});
			}
		}

		return results;
	} catch {
		return [
			{
				file: "N/A",
				line: 0,
				column: 0,
				match: "Search failed or no matches found",
				context: `Pattern: ${request.pattern}\nLanguage: ${lang}`,
			},
		];
	}
}

/**
 * Create an AST-grep tool handler.
 */
export function createAstGrepTool() {
	return {
		id: "ast_grep",
		name: "AST-Grep",
		description: "Semantic code search using AST patterns",
		handler: async (
			input: {
				pattern: string;
				lang: string;
				paths?: string[];
				selector?: string;
				context?: number;
			},
			projectDir: string,
		): Promise<string> => {
			const request: AstGrepRequest = {
				pattern: input.pattern,
				lang: input.lang,
				paths: input.paths,
				selector: input.selector,
				context: input.context,
			};

			const results = runAstGrepSearch(request, projectDir);

			if (results.length === 0) {
				return "No matches found.";
			}

			const lines = [`Found ${results.length} match(es):\n`];

			for (const result of results.slice(0, 50)) {
				lines.push(
					`📍 ${result.file}:${result.line}:${result.column}`,
					`   Match: ${result.match}`,
					`   Context: ${result.context}`,
					"",
				);
			}

			if (results.length > 50) {
				lines.push(`... and ${results.length - 50} more results`);
			}

			return lines.join("\n");
		},
	};
}
