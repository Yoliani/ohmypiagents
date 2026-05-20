/**
 * Thinking Block Validator Hook
 *
 * Validates thinking blocks for quality and completeness.
 * Inspired by oh-my-openagent's thinking-block-validator hook.
 *
 * Checks for:
 * - Empty thinking blocks
 * - Low-quality thinking (too short, generic)
 * - Missing reasoning for complex tasks
 */

import type { HookEvent, HookContext, HookResult } from "../types.js";

/** Minimum thinking block length in characters */
const MIN_THINKING_LENGTH = 20;

/** Generic thinking patterns that indicate low-quality reasoning */
const GENERIC_PATTERNS = [
	"ok",
	"sure",
	"alright",
	"got it",
	"fine",
	"okay",
	"yes",
	"no",
	"maybe",
	"i think",
	"i believe",
	"probably",
	"likely",
];

/**
 * Assess the quality of a thinking block.
 * Returns a quality score and warning message if applicable.
 */
function assessThinkingQuality(thinking: string): {
	quality: "good" | "warning" | "poor";
	message?: string;
} {
	const trimmed = thinking.trim();

	// Check for empty thinking
	if (!trimmed || trimmed.length === 0) {
		return {
			quality: "poor",
			message: "Thinking block is empty. Provide reasoning for your approach.",
		};
	}

	// Check for very short thinking
	if (trimmed.length < MIN_THINKING_LENGTH) {
		return {
			quality: "poor",
			message: `Thinking block is too short (${trimmed.length} chars). Provide detailed reasoning.`,
		};
	}

	// Check for generic patterns
	const lower = trimmed.toLowerCase();
	const isGeneric = GENERIC_PATTERNS.some(
		(pattern) =>
			lower === pattern ||
			lower.startsWith(pattern + " ") ||
			lower.startsWith(pattern + "."),
	);

	if (isGeneric) {
		return {
			quality: "warning",
			message:
				"Thinking block appears generic. Provide specific reasoning for your approach.",
		};
	}

	// Check for substantive content
	const hasSubstance =
		trimmed.length > 100 ||
		/\b(consider|analyze|compare|evaluate|decide|approach|strategy|plan)\b/i.test(
			lower,
		);

	if (!hasSubstance) {
		return {
			quality: "warning",
			message:
				"Thinking block lacks substantive reasoning. Explain your approach.",
		};
	}

	return { quality: "good" };
}

/**
 * Hook that validates thinking blocks for quality and completeness.
 */
export function createThinkingBlockValidatorHook() {
	return {
		id: "thinking-block-validator",
		name: "Thinking Block Validator",
		description: "Validates thinking blocks for quality and completeness",
		events: ["agent_before_run"] as HookEvent[],
		priority: 5,
		handler: async (
			event: HookEvent,
			context: HookContext,
		): Promise<HookResult> => {
			if (event !== "agent_before_run") return { shouldContinue: true };

			const thinking = (context.data?.thinking as string | undefined) ?? "";
			if (!thinking) return { shouldContinue: true };

			const assessment = assessThinkingQuality(thinking);

			if (assessment.quality === "poor") {
				return {
					shouldContinue: true,
					message: assessment.message,
					modification: {
						qualityWarning: assessment.message,
					},
				};
			}

			if (assessment.quality === "warning") {
				return {
					shouldContinue: true,
					message: assessment.message,
				};
			}

			return { shouldContinue: true };
		},
	};
}
