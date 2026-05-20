import { Type } from "@earendil-works/pi-ai";
import type { TextContent } from "@earendil-works/pi-ai";

export interface SavedPlan {
	id: string;
	task: string;
	constraints?: string;
	questions?: string[];
	status: "created" | "executing" | "complete" | "error";
	milestones?: string[];
	result?: string;
	createdAt: number;
}

export function createPlanTool(state: { plans: SavedPlan[] }) {
	return {
		name: "create_plan",
		label: "Create Plan",
		description:
			"Build a detailed execution plan for a task. Prometheus interviews you about scope, identifies risks, and creates a step-by-step roadmap with milestones.",
		promptSnippet:
			"Create detailed execution plans with milestones, risks, and parallelization opportunities",
		promptGuidelines: [
			"Use create_plan before starting complex tasks",
			"Plans should include milestones, dependencies, and risk assessments",
			"Suggest parallelization where possible",
			"Always ask clarifying questions if scope is unclear",
		],
		parameters: Type.Object({
			task: Type.String({
				description: "The task to plan — be as detailed as possible",
			}),
			constraints: Type.Optional(
				Type.String({
					description:
						"Any constraints (time, resources, technical limitations)",
				}),
			),
			questions: Type.Optional(
				Type.Array(
					Type.String({
						description: "Specific questions you want answered in the plan",
					}),
				),
			),
		}),
		execute: async (
			_toolCallId: string,
			params: { task: string; constraints?: string; questions?: string[] },
			_signal: AbortSignal | undefined,
			_onUpdate: ((update: any) => void) | undefined,
			_ctx: any,
		) => {
			const planId = `plan-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

			const planRecord: SavedPlan = {
				id: planId,
				task: params.task,
				constraints: params.constraints,
				questions: params.questions,
				status: "created",
				createdAt: Date.now(),
			};

			state.plans.push(planRecord);

			const content: TextContent[] = [
				{
					type: "text",
					text: `Plan created (ID: ${planId}).\n\nTask: ${params.task}${params.constraints ? `\nConstraints: ${params.constraints}` : ""}${params.questions ? `\nQuestions: ${params.questions.join(", ")}` : ""}\n\nThis plan has been stored. You can reference it during execution.\n\nSuggested milestones:\n• Phase 1: Analysis — Understand current state and requirements\n• Phase 2: Design — Create architecture and implementation plan\n• Phase 3: Implementation — Build the solution in parallel subtasks\n• Phase 4: Verification — Test and validate the implementation\n• Phase 5: Documentation — Update docs and knowledge base`,
				},
			];
			return {
				content,
				details: {
					planId,
					status: "created",
				},
			};
		},
	};
}
