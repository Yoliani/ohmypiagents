/**
 * Background task types — adapted from oh-my-openagent's background agent system.
 *
 * Reference:
 * https://github.com/code-yeongyu/oh-my-openagent/blob/master/src/features/background-agent/types.ts
 */

export type BackgroundTaskStatus =
	| "pending"
	| "running"
	| "completed"
	| "error"
	| "cancelled";

export interface TaskProgress {
	toolCalls: number;
	lastTool?: string;
	lastUpdate: Date;
	lastMessage?: string;
	lastMessageAt?: Date;
}

export interface BackgroundTask {
	id: string;
	status: BackgroundTaskStatus;
	parentSessionID: string;
	parentMessageID: string;
	description: string;
	agent: string;
	model?: string;
	prompt: string;
	sessionID?: string;
	concurrencyKey?: string;
	concurrencyGroup?: string;
	queuedAt: Date;
	startedAt?: Date;
	completedAt?: Date;
	progress?: TaskProgress;
	result?: string;
	error?: string;
}

export interface LaunchTaskInput {
	agent: string;
	model?: string;
	description: string;
	prompt: string;
	parentSessionID: string;
	parentMessageID: string;
	concurrencyKey?: string;
}

export interface GetTaskOutputInput {
	taskId: string;
}

export interface CancelTaskInput {
	taskId: string;
}

export interface ListTasksInput {
	parentSessionID?: string;
	status?: BackgroundTaskStatus;
}

export interface BackgroundTaskConfig {
	maxConcurrent: number;
	pollingIntervalMs?: number;
	taskTTL?: number;
	minStabilityTimeMs?: number;
	staleTimeoutMs?: number;
	minRuntimeBeforeStaleMs?: number;
}
