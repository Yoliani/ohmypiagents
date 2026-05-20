import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

/**
 * Registers the /deep-work command that activates Hephaestus mode.
 */
export function registerDeepWorkCommand(pi: ExtensionAPI): void {
	pi.registerCommand("deep-work", {
		description:
			"Activate Hephaestus (deep worker) for autonomous end-to-end execution",
		handler: async (args: string, ctx: any) => {
			if (!args || args.trim().length === 0) {
				ctx.ui.notify(
					"Please provide a goal. Example: /deep-work Implement OAuth2 login",
					"error",
				);
				return;
			}

			const goal = args.trim();
			ctx.ui.notify(`🔨 Hephaestus activated: "${goal}"`, "info");

			const hephaestusPrompt = getHephaestusActivationPrompt(goal);
			pi.sendUserMessage(hephaestusPrompt);
		},
	});
}

function getHephaestusActivationPrompt(goal: string): string {
	return `[OHMYPIAGENTS: HEPAESTUS MODE ACTIVATED]

You are now operating in Hephaestus (Deep Worker) mode. Your goal:

${goal}

As Hephaestus, you should:
1. Explore the codebase independently
2. Research patterns and best practices
3. Execute changes without hand-holding
4. Self-verify your work
5. Document what you did and why

You don't need a recipe — you need a goal. Explore first, then execute.`;
}
