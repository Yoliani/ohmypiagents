/**
 * Edit Error Recovery Hook
 *
 * Detects when the AI makes Edit tool mistakes and injects a recovery reminder.
 * Inspired by oh-my-openagent's edit-error-recovery:
 * https://github.com/code-yeongyu/oh-my-openagent/tree/master/src/hooks/edit-error-recovery
 *
 * Catches common Edit tool failures:
 * - oldString and newString must be different (trying to "edit" to same content)
 * - oldString not found (wrong assumption about file content)
 * - oldString found multiple times (ambiguous match, need more context)
 */

import type { HookEvent, HookContext, HookResult } from "../types.js";

/** Known Edit tool error patterns that indicate the AI made a mistake */
export const EDIT_ERROR_PATTERNS = [
	"oldString and newString must be different",
	"oldString not found",
	"oldString found multiple times",
] as const;

/**
 * System reminder injected when Edit tool fails due to AI mistake.
 * Short, direct, and commanding — forces immediate corrective action.
 */
export const EDIT_ERROR_REMINDER = `
[EDIT ERROR - IMMEDIATE ACTION REQUIRED]

You made an Edit mistake. STOP and do this NOW:

1. READ the file immediately to see its ACTUAL current state
2. VERIFY what the content really looks like (your assumption was wrong)
3. APOLOGIZE briefly to the user for the error
4. CONTINUE with corrected action based on the real file content

DO NOT attempt another edit until you've read and verified the file state.
`.trim();

/**
 * Detects Edit tool errors caused by AI mistakes and injects a recovery reminder.
 */
export function createEditErrorRecoveryHook() {
	return {
		id: "edit-error-recovery",
		name: "Edit Error Recovery",
		description: "Detects Edit tool errors and injects a recovery reminder",
		events: ["tool_after_call"] as HookEvent[],
		priority: 10,
		handler: async (
			event: HookEvent,
			context: HookContext,
		): Promise<HookResult> => {
			if (event !== "tool_after_call") return { shouldContinue: true };

			const tool = (context.tool ?? "").toLowerCase();
			if (tool !== "edit") return { shouldContinue: true };

			const output = (context.data?.output as string | undefined) ?? "";
			if (!output) return { shouldContinue: true };

			const outputLower = output.toLowerCase();
			const hasEditError = EDIT_ERROR_PATTERNS.some((pattern) =>
				outputLower.includes(pattern.toLowerCase()),
			);

			if (hasEditError) {
				return {
					shouldContinue: true,
					message: `Edit error detected. Recovery reminder injected.`,
					modification: {
						recoveryReminder: EDIT_ERROR_REMINDER,
					},
				};
			}

			return { shouldContinue: true };
		},
	};
}
