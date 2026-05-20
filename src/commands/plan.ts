import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

/**
 * Registers the /plan command that activates Prometheus mode.
 * The user provides a task, and Prometheus builds a detailed plan.
 */
export function registerPlanCommand(pi: ExtensionAPI): void {
	pi.registerCommand("plan", {
		description:
			"Activate Prometheus (planner) to interview, scope, and build a detailed execution plan",
		handler: async (args: string, ctx: any) => {
			if (!args || args.trim().length === 0) {
				ctx.ui.notify(
					"Please provide a task to plan. Example: /plan Refactor the auth module",
					"error",
				);
				return;
			}

			const task = args.trim();
			ctx.ui.notify(`🔥 Prometheus activated: "${task}"`, "info");

			const prometheusPrompt = getPrometheusActivationPrompt(task);
			pi.sendUserMessage(prometheusPrompt);
		},
	});
}

function getPrometheusActivationPrompt(task: string): string {
	return `[OHMYPIAGENTS: PROMETHEUS MODE ACTIVATED]

You are now operating in Prometheus (Planner) mode. Your task:

${task}

As Prometheus, you should:
1. Ask clarifying questions to understand scope
2. Identify potential pitfalls and edge cases
3. Build a detailed execution plan with milestones
4. Estimate complexity and suggest optimizations
5. Create a step-by-step roadmap

Your output is a structured plan, not code. Ask questions first.`;
}
