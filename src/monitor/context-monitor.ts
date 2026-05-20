/**
 * Context window monitor for ohmypiagents
 *
 * Tracks token usage and warns/reminds agents before hitting context limits.
 * Inspired by oh-my-openagent's context-window-monitor:
 * https://github.com/code-yeongyu/oh-my-openagent/tree/master/src/hooks/context-window-monitor
 *
 * Monitors message sizes and alerts when approaching model token limits.
 */

// ─── Model Token Limits ───

export interface ModelTokenLimits {
	/** Maximum context window size in tokens */
	maxTokens: number;
	/** Warning threshold (percentage of maxTokens) */
	warningThreshold: number;
	/** Critical threshold (percentage of maxTokens) */
	criticalThreshold: number;
}

export const DEFAULT_TOKEN_LIMITS: Record<string, ModelTokenLimits> = {
	default: {
		maxTokens: 128000,
		warningThreshold: 0.7,
		criticalThreshold: 0.9,
	},
	"claude-sonnet-4-20250514": {
		maxTokens: 200000,
		warningThreshold: 0.7,
		criticalThreshold: 0.9,
	},
	"claude-opus-4-20250514": {
		maxTokens: 200000,
		warningThreshold: 0.7,
		criticalThreshold: 0.9,
	},
	"gpt-4o": {
		maxTokens: 128000,
		warningThreshold: 0.7,
		criticalThreshold: 0.9,
	},
	sonnet: {
		maxTokens: 200000,
		warningThreshold: 0.7,
		criticalThreshold: 0.9,
	},
};

// ─── Token Estimate ───

/** Rough estimate of token count from text (1 token ≈ 4 chars for English) */
export function estimateTokenCount(text: string): number {
	if (!text) return 0;
	return Math.ceil(text.length / 4);
}

// ─── Context Status ───

export interface ContextStatus {
	/** Current token count (estimated) */
	currentTokens: number;
	/** Maximum tokens for the model */
	maxTokens: number;
	/** Usage percentage (0-1) */
	usagePercentage: number;
	/** Current status level */
	status: "normal" | "warning" | "critical";
	/** Tokens remaining */
	tokensRemaining: number;
}

// ─── Context Monitor ───

export class ContextMonitor {
	private messageSizes: number[] = [];
	private totalTokens: number = 0;
	private currentModel: string = "default";
	private limits: ModelTokenLimits = DEFAULT_TOKEN_LIMITS.default;
	private _onWarning?: (status: ContextStatus) => void;
	private _onCritical?: (status: ContextStatus) => void;

	/** Configure the monitor with a specific model */
	configure(model: string, limits?: ModelTokenLimits): void {
		this.currentModel = model;
		this.limits =
			limits || DEFAULT_TOKEN_LIMITS[model] || DEFAULT_TOKEN_LIMITS.default;
	}

	/** Set warning callback */
	setWarningCallback(callback: (status: ContextStatus) => void): void {
		this._onWarning = callback;
	}

	/** Set critical callback */
	setCriticalCallback(callback: (status: ContextStatus) => void): void {
		this._onCritical = callback;
	}

	/** Add a message to tracking */
	addMessage(text: string): ContextStatus {
		const tokens = estimateTokenCount(text);
		this.messageSizes.push(tokens);
		this.totalTokens += tokens;

		const status = this.getStatus();

		if (status.status === "warning" && this._onWarning) {
			this._onWarning(status);
		}
		if (status.status === "critical" && this._onCritical) {
			this._onCritical(status);
		}

		return status;
	}

	/** Get current context status */
	getStatus(): ContextStatus {
		const usagePercentage = Math.min(
			this.totalTokens / this.limits.maxTokens,
			1,
		);
		const tokensRemaining = Math.max(
			this.limits.maxTokens - this.totalTokens,
			0,
		);

		let status: "normal" | "warning" | "critical" = "normal";
		if (usagePercentage >= this.limits.criticalThreshold) {
			status = "critical";
		} else if (usagePercentage >= this.limits.warningThreshold) {
			status = "warning";
		}

		return {
			currentTokens: this.totalTokens,
			maxTokens: this.limits.maxTokens,
			usagePercentage,
			status,
			tokensRemaining,
		};
	}

	/** Check if we should warn about context limits */
	shouldWarn(): boolean {
		return this.getStatus().status !== "normal";
	}

	/** Get a human-readable context summary */
	getSummary(): string {
		const status = this.getStatus();
		const percentage = (status.usagePercentage * 100).toFixed(1);

		return `Context: ${status.currentTokens.toLocaleString()} / ${status.maxTokens.toLocaleString()} tokens (${percentage}%) — ${status.status.toUpperCase()} [${this.currentModel}]`;
	}

	/** Reset tracking */
	reset(): void {
		this.messageSizes = [];
		this.totalTokens = 0;
	}

	/** Get message count */
	get messageCount(): number {
		return this.messageSizes.length;
	}

	/** Get average message size */
	get averageMessageSize(): number {
		if (this.messageSizes.length === 0) return 0;
		return Math.round(
			this.messageSizes.reduce((sum, size) => sum + size, 0) /
				this.messageSizes.length,
		);
	}
}
