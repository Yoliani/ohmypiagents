/**
 * Subagent Tool — Full programmatic API for spawning child pi processes.
 *
 * Supports: single, parallel, and chain execution modes.
 * Spawns child `pi --mode json -p` processes with agent system prompts.
 */

import { Type } from "@earendil-works/pi-ai";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { getAllAgents } from "../subagents/agents";
import { executeSubagent } from "../subagents/executor";
import type { SubagentDetails } from "../subagents/executor";

export function createSubagentTool(_pi: ExtensionAPI): any {
	return {
		name: "subagent",
		label: "Subagent",
		description: [
			"Delegate tasks to specialized subagents with isolated context.",
			"Modes: single (agent + task), parallel (tasks array), chain (sequential with {previous} placeholder).",
			'Context: "fresh" (default) or "fork" (inherits parent session history).',
			"Worktree: true enables git worktree isolation for parallel tasks.",
			'Default agent scope is "both" (builtins + user/project agents).',
		].join(" "),
		promptSnippet:
			"Delegate tasks to specialized subagents with isolated context",
		promptGuidelines: [
			"Use subagent for parallel, chain, or single-agent execution",
			"Use chain for sequential pipelines with {previous} placeholder",
			"Use parallel for independent concurrent tasks",
			"Use single for one-off agent execution",
			'Use context: "fork" to inherit parent session history',
			"Use worktree: true for isolated parallel task filesystems",
		],
		parameters: Type.Object({
			agent: Type.Optional(
				Type.String({
					description: "Name of the agent to invoke (for single mode)",
				}),
			),
			task: Type.Optional(
				Type.String({
					description: "Task to delegate (for single mode)",
				}),
			),
			tasks: Type.Optional(
				Type.Array(
					Type.Object({
						agent: Type.String({ description: "Name of the agent to invoke" }),
						task: Type.String({ description: "Task to delegate" }),
						cwd: Type.Optional(
							Type.String({
								description: "Working directory for the agent process",
							}),
						),
					}),
					{ description: "Array of {agent, task} for parallel execution" },
				),
			),
			chain: Type.Optional(
				Type.Array(
					Type.Object({
						agent: Type.String({ description: "Name of the agent to invoke" }),
						task: Type.String({
							description:
								"Task with optional {previous} placeholder for prior output",
						}),
						cwd: Type.Optional(
							Type.String({
								description: "Working directory for the agent process",
							}),
						),
					}),
					{ description: "Array of {agent, task} for sequential execution" },
				),
			),
			agentScope: Type.Optional(
				Type.String({
					enum: ["user", "project", "both"],
					description: 'Which agent directories to use. Default: "both".',
					default: "both",
				}),
			),
			cwd: Type.Optional(
				Type.String({
					description: "Working directory for the agent process (single mode)",
				}),
			),
			context: Type.Optional(
				Type.String({
					enum: ["fresh", "fork"],
					description:
						"'fresh' (default) = no session history. 'fork' = inherits parent session history via branched session copy.",
				}),
			),
			worktree: Type.Optional(
				Type.Boolean({
					description:
						"Create isolated git worktrees for parallel tasks. Prevents filesystem conflicts. Requires clean git state.",
				}),
			),
		}),
		execute: async (
			_toolCallId: string,
			params: any,
			signal: AbortSignal | undefined,
			onUpdate: ((update: any) => void) | undefined,
			ctx: any,
		) => {
			const agents = getAllAgents(
				ctx.cwd,
				(params.agentScope as any) || "both",
			);

			const result = await executeSubagent(
				{
					agent: params.agent,
					task: params.task,
					tasks: params.tasks,
					chain: params.chain,
					agentScope: params.agentScope,
					cwd: params.cwd,
					context: params.context,
					worktree: params.worktree,
				},
				{
					cwd: ctx.cwd,
					agents: agents.agents,
					agentScope: (params.agentScope as any) || "both",
					projectAgentsDir: agents.projectAgentsDir,
					parentSessionFile: ctx.sessionFile,
					signal,
					onUpdate: onUpdate
						? (partial) => {
								onUpdate({
									content: partial.content,
									details: partial.details,
								});
							}
						: undefined,
				},
			);

			return {
				content: result.content,
				details: result.details as SubagentDetails,
				isError: result.isError,
			};
		},
	};
}
