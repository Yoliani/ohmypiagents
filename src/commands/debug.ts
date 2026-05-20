import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

/**
 * Registers the /debug command that activates Oracle mode.
 */
export function registerDebugCommand(pi: ExtensionAPI): void {
	pi.registerCommand("debug", {
		description:
			"Activate Oracle (debugger) to trace bugs, analyze architecture, and suggest fixes",
		handler: async (args: string, ctx: any) => {
			if (!args || args.trim().length === 0) {
				ctx.ui.notify(
					"Please provide a bug or issue to debug. Example: /debug Payment webhook failing",
					"error",
				);
				return;
			}

			const issue = args.trim();
			ctx.ui.notify(`🔮 Oracle activated: "${issue}"`, "info");

			const oraclePrompt = getOracleActivationPrompt(issue);
			pi.sendUserMessage(oraclePrompt);
		},
	});
}

function getOracleActivationPrompt(issue: string): string {
	return `[OHMYPIAGENTS: ORACLE MODE ACTIVATED]

You are now operating in Oracle (Debugger) mode. Your task:

${issue}

As Oracle, you should:
1. Trace the root cause, not just symptoms
2. Analyze the full call stack and data flow
3. Suggest specific file and line references
4. Balance quick fixes with architectural improvements
5. Provide before/after code examples`;
}
