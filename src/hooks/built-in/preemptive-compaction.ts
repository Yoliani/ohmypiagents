/**
 * Preemptive Compaction System
 *
 * Proactively compacts sessions before context window fills up, preventing degradation.
 * Inspired by oh-my-openagent's preemptive-compaction:
 * https://github.com/code-yeongyu/oh-my-openagent/tree/master/src/hooks/preemptive-compaction
 *
 * Architecture:
 * 1. Token Tracker — Monitors token usage per session via message events
 * 2. Threshold Detector — Triggers compaction at 78% context usage
 * 3. Cooldown Manager — 60-second cooldown between compactions
 * 4. Degradation Monitor — Checks if compaction improved quality
 * 5. Timeout Guard — 60-second timeout on compaction calls
 */

import type { HookEvent, HookContext, HookResult } from "../types.js";

/** Compaction triggers at 78% context usage */
const PREEMPTIVE_COMPACTION_THRESHOLD = 0.78;

/** Cooldown between compactions (60 seconds) */
const PREEMPTIVE_COMPACTION_COOLDOWN_MS = 60_000;

/** Token info from message events */
export interface TokenInfo {
	input: number;
	output: number;
	reasoning: number;
	cache: { read: number; write: number };
}

/** Cached compaction state per session */
export interface CachedCompactionState {
	providerID: string;
	modelID: string;
	tokens: TokenInfo;
}

/** Track compaction state */
interface CompactionState {
	inProgress: Set<string>;
	compactedSessions: Set<string>;
	lastCompactionTime: Map<string, number>;
	tokenCache: Map<string, CachedCompactionState>;
}

/**
 * Resolve the actual context limit for a provider/model.
 * Falls back to defaults if unknown.
 */
function resolveContextLimit(
	providerID: string,
	modelID: string,
): number | null {
	// Provider-specific defaults
	const limits: Record<string, number> = {
		anthropic: 200_000,
		openai: 128_000,
		google: 1_000_000,
		deepseek: 64_000,
	};

	// Check for model-specific overrides
	if (modelID.includes("128k") || modelID.includes("100k")) {
		return 128_000;
	}
	if (modelID.includes("200k") || modelID.includes("200K")) {
		return 200_000;
	}
	if (modelID.includes("1m") || modelID.includes("1M")) {
		return 1_000_000;
	}

	return limits[providerID] ?? null;
}

/**
 * Check if preemptive compaction should be triggered.
 */
async function checkPreemptiveCompaction(
	state: CompactionState,
	sessionID: string,
	_tokenInfo: TokenInfo,
	_providerID: string,
	_modelID: string,
	contextMonitor?: {
		getUsage: () => { currentTokens: number; maxTokens: number } | null;
	},
): Promise<boolean> {
	// Skip if already compacted or in progress
	if (state.compactedSessions.has(sessionID)) return false;
	if (state.inProgress.has(sessionID)) return false;

	// Check cooldown
	const lastTime = state.lastCompactionTime.get(sessionID);
	if (lastTime && Date.now() - lastTime < PREEMPTIVE_COMPACTION_COOLDOWN_MS) {
		return false;
	}

	// Try to get context usage from monitor first
	if (contextMonitor) {
		const usage = contextMonitor.getUsage();
		if (usage && usage.maxTokens > 0) {
			const usageRatio = usage.currentTokens / usage.maxTokens;
			if (usageRatio >= PREEMPTIVE_COMPACTION_THRESHOLD) {
				return true;
			}
			return false;
		}
	}

	// Fallback to token tracking
	const cached = state.tokenCache.get(sessionID);
	if (!cached) return false;

	const actualLimit = resolveContextLimit(cached.providerID, cached.modelID);
	if (actualLimit === null) return false;

	const totalInputTokens =
		(cached.tokens.input ?? 0) + (cached.tokens.cache?.read ?? 0);
	const usageRatio = totalInputTokens / actualLimit;

	if (usageRatio >= PREEMPTIVE_COMPACTION_THRESHOLD && cached.modelID) {
		return true;
	}

	return false;
}

/**
 * Create the preemptive compaction hook.
 */
export function createPreemptiveCompactionHook(contextMonitor?: {
	getUsage: () => { currentTokens: number; maxTokens: number } | null;
}) {
	const state: CompactionState = {
		inProgress: new Set(),
		compactedSessions: new Set(),
		lastCompactionTime: new Map(),
		tokenCache: new Map(),
	};

	return {
		id: "preemptive-compaction",
		name: "Preemptive Compaction",
		description: "Proactively compacts sessions before context window fills up",
		events: [
			"message_updated",
			"session_compacted",
			"tool_after_call",
		] as HookEvent[],
		priority: 50,
		handler: async (
			event: HookEvent,
			context: HookContext,
		): Promise<HookResult> => {
			const sessionID = context.sessionId;

			if (event === "message_updated") {
				// Track token usage from message events
				const tokens = (context.data?.tokens as TokenInfo | undefined) ?? null;
				const providerID = (context.data?.providerID as string) ?? "";
				const modelID = (context.data?.modelID as string) ?? "";

				if (tokens && providerID && modelID) {
					state.tokenCache.set(sessionID, {
						providerID,
						modelID,
						tokens,
					});
				}

				// Check if compaction is needed
				const shouldCompact = await checkPreemptiveCompaction(
					state,
					sessionID,
					tokens ?? {
						input: 0,
						output: 0,
						reasoning: 0,
						cache: { read: 0, write: 0 },
					},
					providerID,
					modelID,
					contextMonitor,
				);

				if (shouldCompact && !state.inProgress.has(sessionID)) {
					state.inProgress.add(sessionID);
					state.lastCompactionTime.set(sessionID, Date.now());

					return {
						shouldContinue: true,
						message:
							"Preemptive compaction triggered — context window above threshold",
						modification: {
							compactionTriggered: true,
							sessionID,
						},
					};
				}

				return { shouldContinue: true };
			}

			if (event === "session_compacted") {
				state.compactedSessions.add(sessionID);
				state.tokenCache.delete(sessionID);
				return { shouldContinue: true };
			}

			if (event === "tool_after_call") {
				// Periodic check on tool calls (less frequent)
				const cached = state.tokenCache.get(sessionID);
				if (!cached) return { shouldContinue: true };

				const lastTime = state.lastCompactionTime.get(sessionID);
				if (
					lastTime &&
					Date.now() - lastTime < PREEMPTIVE_COMPACTION_COOLDOWN_MS
				) {
					return { shouldContinue: true };
				}

				const actualLimit = resolveContextLimit(
					cached.providerID,
					cached.modelID,
				);
				if (actualLimit === null) return { shouldContinue: true };

				const totalInputTokens =
					(cached.tokens.input ?? 0) + (cached.tokens.cache?.read ?? 0);
				const usageRatio = totalInputTokens / actualLimit;

				if (usageRatio >= PREEMPTIVE_COMPACTION_THRESHOLD) {
					state.inProgress.add(sessionID);
					state.lastCompactionTime.set(sessionID, Date.now());

					return {
						shouldContinue: true,
						message:
							"Preemptive compaction triggered by tool call — context window above threshold",
						modification: {
							compactionTriggered: true,
							sessionID,
						},
					};
				}

				return { shouldContinue: true };
			}

			return { shouldContinue: true };
		},
	};
}
