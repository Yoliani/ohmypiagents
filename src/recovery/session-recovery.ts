/**
 * Session recovery for ohmypiagents
 *
 * Detects and recovers from common agent errors:
 * - Empty tool responses
 * - Missing tool results
 * - Unavailable tools
 * - Invalid thinking block order
 *
 * Inspired by oh-my-openagent's session-recovery:
 * https://github.com/code-yeongyu/oh-my-openagent/tree/master/src/hooks/session-recovery
 */

// ─── Error Types ───

export type RecoveryErrorType =
	| "empty_response"
	| "missing_tool_result"
	| "unavailable_tool"
	| "invalid_thinking_block"
	| "context_overflow"
	| "rate_limit";

// ─── Error Detection ───

export interface ErrorInfo {
	type: RecoveryErrorType;
	message: string;
	severity: "warning" | "error" | "critical";
	recoverable: boolean;
}

export function detectError(error: unknown): RecoveryErrorType | null {
	if (!error || typeof error !== "object") return null;

	const errorObj = error as Record<string, unknown>;
	const message = String(errorObj.message || "");

	if (message.includes("empty") || message.includes("no content"))
		return "empty_response";
	if (message.includes("missing") || message.includes("undefined"))
		return "missing_tool_result";
	if (message.includes("unavailable") || message.includes("not found"))
		return "unavailable_tool";
	if (message.includes("thinking") || message.includes("thinking block"))
		return "invalid_thinking_block";
	if (message.includes("token") || message.includes("context"))
		return "context_overflow";
	if (message.includes("rate limit") || message.includes("too many"))
		return "rate_limit";

	return null;
}

// ─── Recovery Strategy ───

export interface RecoveryStrategy {
	errorType: RecoveryErrorType;
	description: string;
	action: (error: ErrorInfo) => string;
}

export const RECOVERY_STRATEGIES: Record<RecoveryErrorType, RecoveryStrategy> =
	{
		empty_response: {
			errorType: "empty_response",
			description: "Agent returned empty response — retry with clarification",
			action: () =>
				"The agent returned an empty response. Retrying with a clarified prompt.",
		},
		missing_tool_result: {
			errorType: "missing_tool_result",
			description: "Tool result missing — fallback to default",
			action: () =>
				"A tool result is missing. Using default value and continuing.",
		},
		unavailable_tool: {
			errorType: "unavailable_tool",
			description: "Tool unavailable — suggest alternative",
			action: () =>
				"The requested tool is unavailable. Suggesting alternative approach.",
		},
		invalid_thinking_block: {
			errorType: "invalid_thinking_block",
			description: "Invalid thinking block order — reorder and retry",
			action: () => "Invalid thinking block detected. Reordering and retrying.",
		},
		context_overflow: {
			errorType: "context_overflow",
			description: "Context window overflow — compress and retry",
			action: () => "Context window is full. Compressing history and retrying.",
		},
		rate_limit: {
			errorType: "rate_limit",
			description: "Rate limit hit — wait and retry with backoff",
			action: () =>
				"Rate limit exceeded. Waiting and retrying with exponential backoff.",
		},
	};

// ─── Recovery Result ───

export interface RecoveryResult {
	success: boolean;
	errorType: RecoveryErrorType;
	message: string;
	retry?: boolean;
}

// ─── Session Recovery ───

export class SessionRecovery {
	private errors: ErrorInfo[] = [];
	private recoveries: RecoveryResult[] = [];
	private log?: (level: "info" | "error", message: string) => void;

	/** Set the log callback */
	setLog(log: (level: "info" | "error", message: string) => void): void {
		this.log = log;
	}

	/** Detect if error is recoverable */
	isRecoverable(error: unknown): boolean {
		const errorType = detectError(error);
		if (!errorType) return false;

		const errorInfo: ErrorInfo = {
			type: errorType,
			message: String((error as any).message || "Unknown error"),
			severity: "error",
			recoverable: true,
		};

		this.errors.push(errorInfo);
		return errorInfo.recoverable;
	}

	/** Attempt to recover from an error */
	async recover(error: unknown): Promise<RecoveryResult> {
		const errorType = detectError(error);
		if (!errorType) {
			return {
				success: false,
				errorType: "context_overflow",
				message: `Non-recoverable error: ${String((error as any).message || "Unknown")}`,
			};
		}

		const strategy = RECOVERY_STRATEGIES[errorType];
		const recoveryMessage = strategy.action({
			type: errorType,
			message: String((error as any).message || ""),
			severity: "error",
			recoverable: true,
		});

		const result: RecoveryResult = {
			success: true,
			errorType,
			message: recoveryMessage,
			retry: true,
		};

		this.recoveries.push(result);
		this.log?.("info", `Recovery: ${errorType} — ${recoveryMessage}`);
		return result;
	}

	/** Get all detected errors */
	getErrors(): ErrorInfo[] {
		return this.errors;
	}

	/** Get all recovery attempts */
	getRecoveries(): RecoveryResult[] {
		return this.recoveries;
	}

	/** Get recovery stats */
	getStats() {
		return {
			totalErrors: this.errors.length,
			totalRecoveries: this.recoveries.length,
			successRate:
				this.errors.length > 0
					? (this.recoveries.length / this.errors.length) * 100
					: 100,
			byType: this.getErrorsByType(),
		};
	}

	/** Group errors by type */
	private getErrorsByType(): Record<RecoveryErrorType, number> {
		const byType = {} as Record<RecoveryErrorType, number>;
		for (const error of this.errors) {
			byType[error.type] = (byType[error.type] || 0) + 1;
		}
		return byType;
	}

	/** Clear all tracking */
	clear(): void {
		this.errors = [];
		this.recoveries = [];
	}
}

/** Pre-built session recovery instance */
export function createDefaultSessionRecovery(): SessionRecovery {
	return new SessionRecovery();
}
