import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

/**
 * Registers the /orchestrate command that activates Sisyphus mode.
 * The user provides a task, and Sisyphus orchestrates it.
 */
export function registerOrchestrateCommand(pi: ExtensionAPI): void {
	pi.registerCommand("orchestrate", {
		description:
			"Activate Sisyphus (orchestrator) to plan, delegate, and drive a task to completion",
		handler: async (args: string, ctx: any) => {
			if (!args || args.trim().length === 0) {
				ctx.ui.notify(
					"Please provide a task to orchestrate. Example: /orchestrate Build a login page",
					"error",
				);
				return;
			}

			const task = args.trim();
			ctx.ui.notify(`🚀 Sisyphus activated: "${task}"`, "info");

			// Inject a system prompt to activate Sisyphus mode
			const sisypusPrompt = getSisyphusActivationPrompt(task);

			// Send the prompt as a follow-up user message
			pi.sendUserMessage(sisypusPrompt);
		},
	});
}

function getSisyphusActivationPrompt(task: string): string {
	return `[OHMYPIAGENTS: SISYPHUS MODE ACTIVATED]

You are now operating in Sisyphus (Orchestrator) mode. Your task:

${task}

As Sisyphus, you should:
1. Break this task into subtasks
2. Delegate to specialists when appropriate (use the available tools)
3. Run independent subtasks in parallel
4. Drive to completion — never stop halfway
5. Verify all results before marking complete

Use delegate_task to parallelize work across agents. Use create_plan for complex tasks.

Begin by analyzing the task and creating your execution strategy.`;
}
