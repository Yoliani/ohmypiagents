/**
 * JSON Error Recovery Hook
 *
 * Detects JSON parse errors in tool outputs and attempts automatic recovery.
 * Inspired by oh-my-openagent's json-error-recovery hook.
 *
 * Catches common JSON issues:
 * - Trailing commas in objects/arrays
 * - Single quotes instead of double quotes
 * - Unquoted property names
 * - Missing closing braces/brackets
 */

import type { HookEvent, HookContext, HookResult } from "../types.js";

/** Reminder injected when JSON error is detected */
export const JSON_ERROR_REMINDER = `
[JSON ERROR - AUTOMATIC RECOVERY ATTEMPTED]

The tool output contained invalid JSON. I attempted to fix common issues:

1. Removed trailing commas
2. Converted single quotes to double quotes
3. Fixed unquoted property names

If the JSON is still invalid, please reformat it properly with:
- Double quotes around all keys and string values
- No trailing commas in objects or arrays
- Properly escaped special characters (newlines, quotes, backslashes)
`.trim();

/**
 * Attempt to fix common JSON issues.
 * Returns the fixed string and whether any fixes were applied.
 */
function attemptJsonFix(input: string): { fixed: string; modified: boolean } {
	let result = input;
	let changes = 0;

	// Fix 1: Remove trailing commas before } or ]
	const trailingCommaPattern = /,(\s*[\]}])/g;
	if (trailingCommaPattern.test(result)) {
		result = result.replace(trailingCommaPattern, "$1");
		changes++;
	}

	// Fix 2: Convert single-quoted strings to double-quoted
	// Match 'key': 'value' patterns
	const singleQuotePattern = /'([^']*)'/g;
	if (singleQuotePattern.test(result)) {
		result = result.replace(singleQuotePattern, '"$1"');
		changes++;
	}

	// Fix 3: Quote unquoted property names
	// Match { key: or , key: patterns
	const unquotedKeyPattern = /([{,]\s*)([a-zA-Z_$][a-zA-Z0-9_$]*)(\s*:)/g;
	if (unquotedKeyPattern.test(result)) {
		result = result.replace(unquotedKeyPattern, '$1"$2"$3');
		changes++;
	}

	// Fix 4: Add missing closing braces/brackets
	const openBraces = (result.match(/{/g) || []).length;
	const closeBraces = (result.match(/}/g) || []).length;
	const openBrackets = (result.match(/\[/g) || []).length;
	const closeBrackets = (result.match(/\]/g) || []).length;

	if (openBraces > closeBraces) {
		result += "}".repeat(openBraces - closeBraces);
		changes++;
	}
	if (openBrackets > closeBrackets) {
		result += "]".repeat(openBrackets - closeBrackets);
		changes++;
	}

	return { fixed: result, modified: changes > 0 };
}

/**
 * Hook that detects JSON parse errors and attempts automatic recovery.
 */
export function createJsonErrorRecoveryHook() {
	return {
		id: "json-error-recovery",
		name: "JSON Error Recovery",
		description: "Detects JSON parse errors and attempts automatic recovery",
		events: ["tool_after_call"] as HookEvent[],
		priority: 160,
		handler: async (
			event: HookEvent,
			context: HookContext,
		): Promise<HookResult> => {
			if (event !== "tool_after_call") return { shouldContinue: true };

			const output = (context.data?.output as string | undefined) ?? "";
			if (!output || typeof output !== "string") {
				return { shouldContinue: true };
			}

			// Try to parse the output as JSON
			try {
				JSON.parse(output);
				// Valid JSON, no recovery needed
				return { shouldContinue: true };
			} catch {
				// Invalid JSON, attempt recovery
				const { fixed, modified: changes } = attemptJsonFix(output);

				if (changes) {
					// Try parsing the fixed version
					try {
						JSON.parse(fixed);
						return {
							shouldContinue: true,
							message: "JSON error recovered automatically",
							modification: {
								fixedOutput: fixed,
								reminders: JSON_ERROR_REMINDER,
							},
						};
					} catch {
						// Still invalid, provide guidance
						return {
							shouldContinue: true,
							message: "JSON error detected, manual fix required",
							modification: {
								reminders: JSON_ERROR_REMINDER,
							},
						};
					}
				}

				return {
					shouldContinue: true,
					message: "JSON error detected, manual fix required",
					modification: {
						reminders: JSON_ERROR_REMINDER,
					},
				};
			}
		},
	};
}
