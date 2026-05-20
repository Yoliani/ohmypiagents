/**
 * Tool Output Truncator Hook
 *
 * Prevents large tool outputs from overwhelming the context window.
 * Inspired by oh-my-openagent's tool-output-truncator:
 * https://github.com/code-yeongyu/oh-my-openagent/tree/master/src/hooks/tool-output-truncator
 *
 * Truncates outputs from specific tools that commonly produce large output.
 */

import type { HookEvent, HookContext, HookResult } from "../types.js";

/** Default max tokens before truncation (~200k chars) */
const DEFAULT_MAX_TOKENS = 50_000;

/** Web fetch max tokens — web pages need aggressive truncation (~40k chars) */
const WEBFETCH_MAX_TOKENS = 10_000;

/** Tools whose outputs can be truncated */
const TRUNCATABLE_TOOLS = [
	"search",
	"grep",
	"Grep",
	"safe_grep",
	"glob",
	"Glob",
	"safe_glob",
	"lsp_diagnostics",
	"ast_grep_search",
	"interactive_bash",
	"Interactive_bash",
	"webfetch",
	"WebFetch",
] as const;

/** Tool-specific max tokens overrides */
const TOOL_SPECIFIC_MAX_TOKENS: Record<string, number> = {
	webfetch: WEBFETCH_MAX_TOKENS,
	WebFetch: WEBFETCH_MAX_TOKENS,
};

/**
 * Truncate a string to approximately the target number of tokens.
 * Assumes ~4 chars per token (conservative estimate).
 */
function truncateToTokens(
	input: string,
	targetTokens: number,
): { result: string; truncated: boolean } {
	const charsPerToken = 4;
	const maxChars = targetTokens * charsPerToken;

	if (input.length <= maxChars) {
		return { result: input, truncated: false };
	}

	const truncated = input.slice(0, maxChars);
	const summary =
		`\n\n--- OUTPUT TRUNCATED ---\n` +
		`Original output was ${input.length.toLocaleString()} characters (~${Math.ceil(input.length / charsPerToken).toLocaleString()} tokens).\n` +
		`Showing first ${maxChars.toLocaleString()} characters (~${targetTokens.toLocaleString()} tokens).\n` +
		`Use a more specific search or filter to get the data you need.\n` +
		`--- END TRUNCATION NOTICE ---\n`;

	return { result: truncated + summary, truncated: true };
}

/**
 * Hook that truncates tool outputs exceeding token limits.
 */
export function createToolOutputTruncatorHook() {
	return {
		id: "tool-output-truncator",
		name: "Tool Output Truncator",
		description:
			"Truncates large tool outputs to prevent context window overflow",
		events: ["tool_after_call"] as HookEvent[],
		priority: 150,
		handler: async (
			event: HookEvent,
			context: HookContext,
		): Promise<HookResult> => {
			if (event !== "tool_after_call") return { shouldContinue: true };

			const toolName = context.tool ?? "";
			if (!TRUNCATABLE_TOOLS.includes(toolName as any)) {
				return { shouldContinue: true };
			}

			const output = (context.data?.output as string | undefined) ?? "";
			if (!output || typeof output !== "string") {
				return { shouldContinue: true };
			}

			const targetMaxTokens =
				TOOL_SPECIFIC_MAX_TOKENS[toolName] ?? DEFAULT_MAX_TOKENS;
			const { result, truncated } = truncateToTokens(output, targetMaxTokens);

			if (truncated) {
				return {
					shouldContinue: true,
					message: `Tool output truncated to ~${targetMaxTokens} tokens`,
					modification: {
						truncatedOutput: result,
						originalLength: output.length,
						truncatedLength: result.length,
					},
				};
			}

			return { shouldContinue: true };
		},
	};
}
