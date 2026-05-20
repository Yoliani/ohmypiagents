import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

/**
 * Registers the /explore command that activates Explore mode.
 */
export function registerExploreCommand(pi: ExtensionAPI): void {
	pi.registerCommand("explore", {
		description: "Activate Explore (fast search) for quick codebase lookups",
		handler: async (args: string, ctx: any) => {
			if (!args || args.trim().length === 0) {
				ctx.ui.notify(
					"Please provide a search query. Example: /explore Find all usages of User interface",
					"error",
				);
				return;
			}

			const query = args.trim();
			ctx.ui.notify(`🔍 Explore activated: "${query}"`, "info");

			const explorePrompt = getExploreActivationPrompt(query);
			pi.sendUserMessage(explorePrompt);
		},
	});
}

function getExploreActivationPrompt(query: string): string {
	return `[OHMYPIAGENTS: EXPLORE MODE ACTIVATED]

You are now operating in Explore (Fast Search) mode. Your task:

${query}

As Explore, you should:
1. Be fast and direct
2. Provide file paths and line numbers
3. Show relevant snippets
4. Don't over-explain
5. Focus on accuracy over completeness`;
}
