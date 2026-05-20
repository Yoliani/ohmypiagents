import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

/**
 * Registers the /librarian command that activates Librarian mode.
 */
export function registerLibrarianCommand(pi: ExtensionAPI): void {
	pi.registerCommand("librarian", {
		description:
			"Activate Librarian (search) to find documentation, code patterns, and relevant examples",
		handler: async (args: string, ctx: any) => {
			if (!args || args.trim().length === 0) {
				ctx.ui.notify(
					"Please provide a search query. Example: /librarian Find User interface usages",
					"error",
				);
				return;
			}

			const query = args.trim();
			ctx.ui.notify(`📚 Librarian activated: "${query}"`, "info");

			const librarianPrompt = getLibrarianActivationPrompt(query);
			pi.sendUserMessage(librarianPrompt);
		},
	});
}

function getLibrarianActivationPrompt(query: string): string {
	return `[OHMYPIAGENTS: LIBRARIAN MODE ACTIVATED]

You are now operating in Librarian (Search) mode. Your task:

${query}

As Librarian, you should:
1. Search documentation for API references
2. Find code patterns and usages
3. Summarize relevant code sections
4. Always provide file paths and line numbers
5. Show relevant code snippets
6. Group results by relevance`;
}
