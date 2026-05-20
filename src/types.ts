/**
 * Shared type definitions for ohmypiagents
 */

export interface AgentConfig {
	name: string;
	label: string;
	icon: string;
	model: string | "auto";
	temperature: number;
	systemPrompt: string;
	enabled: boolean;
	permissions?: string[];
}

export interface AgentState {
	id: string;
	name: string;
	status: "idle" | "planning" | "working" | "delegated" | "complete" | "error";
	currentTask?: string;
	progress: number;
	messages: AgentMessage[];
	startedAt: number;
	completedAt?: number;
}

export interface AgentMessage {
	role: "user" | "assistant" | "system";
	content: string;
	timestamp: number;
	toolCalls?: ToolCall[];
	toolResults?: ToolResult[];
}

export interface ToolCall {
	id: string;
	name: string;
	args: Record<string, any>;
}

export interface ToolResult {
	id: string;
	content: string;
	isError: boolean;
}

export interface Task {
	id: string;
	description: string;
	agent: string;
	status: "pending" | "running" | "complete" | "error";
	subtasks?: Task[];
	result?: string;
}

export interface OhmypiagentsConfig {
	agents: Record<string, Partial<AgentConfig>>;
	background: {
		maxConcurrent: number;
		timeout: number;
	};
	defaults: {
		orchestrator: string;
		planner: string;
		debugger: string;
	};
}

export interface CommandContext {
	args: string;
	sessionManager: {
		getEntries: () => Array<{ type: string; customType?: string; data?: any }>;
	};
	ui: {
		notify: (
			message: string,
			type: "info" | "success" | "error" | "warning",
		) => void;
	};
}
