/**
 * Delegate Task Tool — enhanced with background execution support.
 *
 * Inspired by oh-my-openagent's delegate-task tool:
 * https://github.com/code-yeongyu/oh-my-openagent/blob/master/src/tools/delegate-task/tools.ts
 *
 * Key enhancements over the basic version:
 * - `run_in_background: boolean` — async execution returns immediately with task ID
 * - `load_skills: string[]` — inject skill names for the agent
 * - `category` / `subagent_type` — flexible agent selection
 * - BackgroundManager integration for parallel task execution
 */

import { Type } from "@earendil-works/pi-ai";
import type { TextContent } from "@earendil-works/pi-ai";
import type { BackgroundManager } from "../features/background-task/index";

export interface DelegatedTask {
	id: string;
	agent: string;
	task: string;
	context?: string;
	status: "delegated" | "running" | "complete" | "error";
	result?: string;
	error?: string;
	completedAt?: number;
	createdAt: number;
}

export interface DelegateTaskParams {
	agent: string;
	task: string;
	context?: string;
	id?: string;
	run_in_background?: boolean;
	load_skills?: string[];
	category?: string;
	subagent_type?: string;
}

export interface DelegateTaskResult {
	taskId: string;
	backgroundTaskId: string | undefined;
	agent: string;
	status: "launched" | "delegated" | "error";
	error: string | undefined;
}

export function createDelegateTool(
	state: { tasks: DelegatedTask[] },
	backgroundManager?: BackgroundManager,
) {
	return {
		name: "delegate_task",
		label: "Delegate Task",
		description:
			"Delegate a subtask to a specialist agent. Supports synchronous (waits for result) and asynchronous (background) execution for parallel work.",
		promptSnippet:
			"Delegate subtasks to specialist agents for parallel execution",
		promptGuidelines: [
			"Use delegate_task when you can parallelize independent subtasks",
			"Choose the right agent for each subtask based on their specialty",
			"Be specific about expected output and acceptance criteria",
			"Run independent subtasks simultaneously, not sequentially",
			"Always verify delegated results when they complete",
			"Use run_in_background=true for true parallel execution",
		],
		parameters: Type.Object({
			agent: Type.String({
				description:
					'Agent to delegate to: "sisyphus", "prometheus", "oracle", "librarian", "hephaestus", or "explore"',
			}),
			task: Type.String({
				description:
					"The task description — be specific about what to do and what output is expected",
			}),
			context: Type.Optional(
				Type.String({
					description:
						"Additional context the agent needs (file paths, error messages, architecture notes)",
				}),
			),
			id: Type.Optional(
				Type.String({
					description:
						"Task ID for tracking. If not provided, one will be generated.",
				}),
			),
			run_in_background: Type.Optional(
				Type.Boolean({
					description:
						"true=async background execution (returns task_id immediately), false=synchronous (waits for result). Default: false",
				}),
			),
			load_skills: Type.Optional(
				Type.Array(Type.String(), {
					description:
						'Skill names to inject for this task. Use [] for no skills, or ["git-master"], ["browser-automation"] for domain-specific capabilities.',
				}),
			),
			category: Type.Optional(
				Type.String({
					description:
						"Task category for routing: planning, debugging, search, execution. Mutually exclusive with subagent_type.",
				}),
			),
			subagent_type: Type.Optional(
				Type.String({
					description:
						"Specific agent name to use. Mutually exclusive with category.",
				}),
			),
		}),
		execute: async (
			_toolCallId: string,
			params: DelegateTaskParams,
			_signal: AbortSignal | undefined,
			_onUpdate: ((update: any) => void) | undefined,
			ctx: any,
		) => {
			const taskId =
				params.id ||
				`task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
			const agentName = params.agent;

			// ─── Background execution ───────────────────────────────────────
			if (params.run_in_background && backgroundManager) {
				const parentSessionID =
					ctx?.sessionManager?.sessionId || `session-${Date.now()}`;
				const parentMessageID = ctx?.messageId || `msg-${Date.now()}`;

				const taskRecord: DelegatedTask = {
					id: taskId,
					agent: agentName,
					task: params.task,
					context: params.context,
					status: "delegated",
					createdAt: Date.now(),
				};

				state.tasks.push(taskRecord);

				try {
					const bgTask = backgroundManager.launch({
						agent: agentName,
						description: params.task,
						prompt:
							params.task +
							(params.context ? `\n\nContext: ${params.context}` : ""),
						parentSessionID,
						parentMessageID,
						concurrencyKey: agentName,
					});

					const content: TextContent[] = [
						{
							type: "text",
							text: `Task launched in background (ID: ${taskId}).\n\nAgent: ${getAgentLabel(agentName)}\nTask: ${params.task}\nBackground Task ID: ${bgTask.id}\n\nYou can check the status later with get_task_output(taskId="${bgTask.id}")\n\nTo cancel: cancel_task(taskId="${bgTask.id}")`,
						},
					];

					return {
						content,
						details: buildResult(
							taskId,
							agentName,
							"launched",
							undefined,
							bgTask.id,
						).details,
					};
				} catch (error) {
					taskRecord.status = "error";
					taskRecord.error =
						error instanceof Error ? error.message : String(error);
					taskRecord.completedAt = Date.now();

					const content: TextContent[] = [
						{
							type: "text",
							text: `Background task failed: ${error instanceof Error ? error.message : String(error)}`,
						},
					];

					return {
						content,
						details: buildResult(
							taskId,
							agentName,
							"error",
							taskRecord.error,
							undefined,
						).details,
					};
				}
			}

			// ─── Synchronous execution ──────────────────────────────────────
			const taskRecord: DelegatedTask = {
				id: taskId,
				agent: agentName,
				task: params.task,
				context: params.context,
				status: "delegated",
				createdAt: Date.now(),
			};

			state.tasks.push(taskRecord);

			const content: TextContent[] = [
				{
					type: "text",
					text: `Task delegated to ${getAgentLabel(agentName)} (ID: ${taskId}).\n\nTask: ${params.task}${params.context ? `\n\nContext: ${params.context}` : ""}${params.load_skills && params.load_skills.length > 0 ? `\n\nSkills loaded: ${params.load_skills.join(", ")}` : ""}${params.category ? `\n\nCategory: ${params.category}` : ""}`,
				},
			];

			return {
				content,
				details: {
					taskId,
					backgroundTaskId: undefined,
					agent: agentName,
					status: "delegated" as const,
					error: undefined,
				},
			};
		},
	};
}

function buildResult(
	taskId: string,
	agent: string,
	status: "launched" | "delegated" | "error",
	error: string | undefined,
	backgroundTaskId: string | undefined,
): { content: TextContent[]; details: DelegateTaskResult } {
	return {
		content: [{ type: "text", text: "" } as TextContent],
		details: {
			taskId,
			agent,
			status,
			error,
			backgroundTaskId,
		},
	};
}

function getAgentLabel(agentName: string): string {
	const labels: Record<string, string> = {
		sisyphus: "Sisyphus (Orchestrator)",
		prometheus: "Prometheus (Planner)",
		oracle: "Oracle (Debugger)",
		librarian: "Librarian (Search)",
		hephaestus: "Hephaestus (Deep Worker)",
		explore: "Explore (Fast Search)",
	};
	return labels[agentName] || agentName;
}
