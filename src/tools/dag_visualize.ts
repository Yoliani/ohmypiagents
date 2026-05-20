/**
 * dag_visualize tool — Visualize task dependency graphs
 *
 * Creates a text-based visualization of task DAGs showing dependencies,
 * status, and progress. Useful for understanding complex workflows.
 */

import { Type } from "@earendil-works/pi-ai";
import type { TextContent } from "@earendil-works/pi-ai";
import type { TaskDAGManager } from "../features/task-dag/manager.js";

export interface DAGVisualizationTool {
	name: string;
	label: string;
	description: string;
	promptSnippet: string;
	promptGuidelines: string[];
	parameters: any;
	execute: (
		toolCallId: string,
		params: {
			dagId?: string;
			format?: "text" | "ascii" | "json";
			detailed?: boolean;
		},
		signal?: AbortSignal,
		onUpdate?: (update: any) => void,
		ctx?: any,
	) => Promise<{ content: TextContent[]; details: Record<string, unknown> }>;
}

/** Create a DAG visualization tool */
export function createDAGVisualizationTool(
	dagManager: TaskDAGManager,
): DAGVisualizationTool {
	return {
		name: "dag_visualize",
		label: "Visualize DAG",
		description:
			"Visualize task dependency graphs showing dependencies, status, and progress. Supports text, ASCII art, and JSON formats.",
		promptSnippet: "Visualize task dependency graphs",
		promptGuidelines: [
			"Use dag_visualize to see task dependencies and progress",
			"Specify a dagId to visualize a specific DAG, or omit to list all",
			"Use format='ascii' for visual tree diagrams",
			"Use detailed=true for full task information",
		],
		parameters: Type.Object({
			dagId: Type.Optional(
				Type.String({
					description: "Optional DAG ID to visualize. Omit to list all DAGs.",
				}),
			),
			format: Type.Optional(
				Type.String({
					description:
						"Output format: 'text' (default), 'ascii' (tree diagram), or 'json'",
					default: "text",
				}),
			),
			detailed: Type.Optional(
				Type.Boolean({
					description: "Include detailed task information",
					default: false,
				}),
			),
		}),
		execute: async (
			_toolCallId: string,
			params: {
				dagId?: string;
				format?: string;
				detailed?: boolean;
			},
		) => {
			const format = params.format || "text";
			const detailed = params.detailed || false;

			if (params.dagId) {
				// Visualize a specific DAG
				const dag = dagManager.getDAG(params.dagId);
				if (!dag) {
					return {
						content: [
							{
								type: "text",
								text: `DAG '${params.dagId}' not found.\n\nAvailable DAGs:\n${listDAGs(dagManager)}`,
							},
						],
						details: {
							dagId: params.dagId,
							error: "DAG not found",
							availableDAGs: dagManager.listDAGs(),
						},
					};
				}

				const visualization = generateVisualization(
					dag,
					dagManager,
					format,
					detailed,
				);

				return {
					content: [
						{
							type: "text",
							text: visualization,
						},
					],
					details: {
						dagId: params.dagId,
						format,
						detailed,
						visualization,
					},
				};
			}

			// List all DAGs
			const dags = dagManager.listDAGs();
			if (dags.length === 0) {
				return {
					content: [
						{
							type: "text",
							text: "No task DAGs found.\n\nCreate one with: /dag create <id> <name>",
						},
					],
					details: {
						dags: [],
						count: 0,
					},
				};
			}

			let output = "";
			if (format === "json") {
				output = JSON.stringify(
					dags.map((d) => {
						const status = dagManager.getStatus(d.id);
						return {
							id: d.id,
							name: d.name,
							createdAt: d.createdAt,
							...status,
						};
					}),
					null,
					2,
				);
			} else {
				output = "Available DAGs:\n\n";
				for (const dag of dags) {
					const status = dagManager.getStatus(dag.id);
					if (status) {
						output += `  ${dag.id}: ${status.name}\n`;
						output += `    Progress: ${status.progress}% (${status.completed}/${status.total} tasks)\n`;
						if (detailed) {
							output += `    Completed: ${status.completed} | Failed: ${status.failed} | Pending: ${status.pending}\n`;
							output += `    All Done: ${status.allDone ? "Yes" : "No"}\n`;
						}
						output += "\n";
					} else {
						output += `  ${dag.id}: ${dag.name}\n\n`;
					}
				}
			}

			return {
				content: [
					{
						type: "text",
						text: output,
					},
				],
				details: {
					dags: dags.map((d) => {
						const status = dagManager.getStatus(d.id);
						return { id: d.id, name: d.name, ...status };
					}),
					count: dags.length,
				},
			};
		},
	};
}

function listDAGs(dagManager: TaskDAGManager): string {
	const dags = dagManager.listDAGs();
	if (dags.length === 0) return "  (none)";
	return dags.map((d) => `  - ${d.id}: ${d.name}`).join("\n");
}

function generateVisualization(
	dag: any,
	dagManager: TaskDAGManager,
	format: string,
	detailed: boolean,
): string {
	const tasks = Array.from(dag.tasks?.values() || []);
	const completedTasks = tasks.filter((t: any) => t.status === "completed");
	const failedTasks = tasks.filter((t: any) => t.status === "error");
	const pendingTasks = tasks.filter(
		(t: any) => t.status === "pending" || t.status === "queued",
	);
	const runningTasks = tasks.filter((t: any) => t.status === "running");

	if (format === "ascii") {
		return generateASCIIVisualization(
			tasks,
			dagManager,
			dag.id,
			dag.name,
			detailed,
		);
	}
	return generateTextVisualization(
		runningTasks,
		pendingTasks,
		completedTasks,
		failedTasks,
		dag,
		dagManager,
		detailed,
	);
}

function generateTextVisualization(
	runningTasks: any[],
	pendingTasks: any[],
	completedTasks: any[],
	failedTasks: any[],
	dag: any,
	dagManager: TaskDAGManager,
	detailed: boolean,
): string {
	const status = dagManager.getStatus(dag.id);
	if (!status) return `DAG '${dag.id}' not found`;

	let output = `DAG: ${dag.name} (${dag.id})\n`;
	output += "=".repeat(50) + "\n";
	output += `Progress: ${status.progress}% (${status.completed}/${status.total} tasks)\n`;
	output += `Status: ${status.allDone ? "✅ Complete" : "🔄 In Progress"}\n\n`;

	if (runningTasks.length > 0) {
		output += "🔄 Running:\n";
		for (const task of runningTasks) {
			output += `  ⚡ ${task.id}: ${task.task || "No description"}\n`;
			if (detailed && task.dependencies?.length) {
				output += `     Dependencies: ${task.dependencies.join(", ")}\n`;
			}
		}
		output += "\n";
	}

	if (pendingTasks.length > 0) {
		output += "⏳ Pending:\n";
		for (const task of pendingTasks) {
			output += `  ⏸️ ${task.id}: ${task.task || "No description"}\n`;
			if (detailed && task.dependencies?.length) {
				output += `     Dependencies: ${task.dependencies.join(", ")}\n`;
				if (task.waitingOnDependencies) {
					const waitingOn = task.dependencies.filter(
						(dep: string) => !dag.completed.has(dep) && !dag.failed.has(dep),
					);
					if (waitingOn.length > 0) {
						output += `     Waiting for: ${waitingOn.join(", ")}\n`;
					}
				}
			}
		}
		output += "\n";
	}

	if (completedTasks.length > 0) {
		output += "✅ Completed:\n";
		for (const task of completedTasks) {
			output += `  ✔️ ${task.id}: ${task.task || "No description"}\n`;
			if (detailed && task.dependencies?.length) {
				output += `     Dependencies: ${task.dependencies.join(", ")}\n`;
			}
		}
		output += "\n";
	}

	if (failedTasks.length > 0) {
		output += "❌ Failed:\n";
		for (const task of failedTasks) {
			output += `  ✖️ ${task.id}: ${task.task || "No description"}\n`;
			if (detailed && task.dependencies?.length) {
				output += `     Dependencies: ${task.dependencies.join(", ")}\n`;
			}
		}
		output += "\n";
	}

	return output;
}

function generateASCIIVisualization(
	tasks: any[],
	dagManager: TaskDAGManager,
	dagId: string,
	dagName: string,
	detailed: boolean,
): string {
	const status = dagManager.getStatus(dagId);
	if (!status) return `DAG '${dagId}' not found`;

	let output = `DAG: ${dagName} (${dagId})\n`;
	output += "=".repeat(50) + "\n";
	output += `Progress: ${status.progress}% (${status.completed}/${status.total} tasks)\n\n`;

	// Build dependency graph
	const taskMap = new Map<string, any>();
	for (const task of tasks) {
		taskMap.set(task.id, task);
	}

	// Find root tasks (no dependencies)
	const rootTasks = tasks.filter(
		(t: any) => !t.dependencies || t.dependencies.length === 0,
	);

	// Generate tree visualization
	const visited = new Set<string>();
	for (const root of rootTasks) {
		output += generateTree(root, taskMap, visited, 0, detailed);
	}

	// Show any tasks not reached (cycles or missing roots)
	for (const task of tasks) {
		if (!visited.has(task.id)) {
			output += generateTree(task, taskMap, visited, 0, detailed);
		}
	}

	return output;
}

function generateTree(
	task: any,
	taskMap: Map<string, any>,
	visited: Set<string>,
	depth: number,
	detailed: boolean,
): string {
	if (visited.has(task.id)) {
		return "";
	}
	visited.add(task.id);

	const indent = "  ".repeat(depth);
	const prefix = depth === 0 ? "" : "├── ";
	const statusIcon = getStatusIcon(task.status);

	let output = `${indent}${prefix}${statusIcon} ${task.id}: ${task.task || "No description"}\n`;

	if (detailed && task.dependencies?.length) {
		output += `${indent}    Dependencies: ${task.dependencies.join(", ")}\n`;
	}

	// Show children
	const children = Array.from(taskMap.values()).filter((t: any) =>
		t.dependencies?.includes(task.id),
	);

	for (const child of children) {
		output += generateTree(child, taskMap, visited, depth + 1, detailed);
	}

	return output;
}

function getStatusIcon(status: string): string {
	switch (status) {
		case "completed":
			return "✅";
		case "error":
			return "❌";
		case "running":
			return "🔄";
		case "pending":
		case "queued":
			return "⏳";
		default:
			return "⏸️";
	}
}
