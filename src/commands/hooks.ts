/**
 * /hooks command — Manage hooks system
 *
 * Provides commands to list, enable, disable, and get stats for hooks.
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import type { HookDefinition } from "../hooks/types.js";

export function registerHooksCommand(
	pi: ExtensionAPI,
	hooksManager: any,
): void {
	pi.registerCommand("hooks", {
		description: "Manage hooks — list, enable, disable available hooks",
		handler: async (args: string, ctx: any) => {
			const subCommand = args.trim().toLowerCase();
			const stats = hooksManager.getStats();

			if (subCommand === "list" || subCommand === "") {
				// Show all hooks with their status
				const allHooks = hooksManager.list();
				const hookLines = allHooks.map(
					(h: HookDefinition) =>
						`${h.enabled !== false ? "✓" : "✗"} ${h.name.padEnd(30)} — ${h.description} [${h.events.join(", ")}]`,
				);
				ctx.ui.notify(
					`\nHooks (${stats.enabled} enabled, ${stats.disabled} disabled, ${stats.total} total):\n${hookLines.join("\n")}\n`,
					"info",
				);
			} else if (subCommand === "enable" || subCommand.startsWith("enable ")) {
				const hookId = subCommand.replace("enable ", "").trim();
				if (hookId) {
					const success = hooksManager.enable(hookId);
					ctx.ui.notify(
						success
							? `Hook '${hookId}' enabled.`
							: `Hook '${hookId}' not found.`,
						success ? "success" : "warning",
					);
				} else {
					ctx.ui.notify("Usage: /hooks enable <hook-id>", "warning");
				}
			} else if (
				subCommand === "disable" ||
				subCommand.startsWith("disable ")
			) {
				const hookId = subCommand.replace("disable ", "").trim();
				if (hookId) {
					const success = hooksManager.disable(hookId);
					ctx.ui.notify(
						success
							? `Hook '${hookId}' disabled.`
							: `Hook '${hookId}' not found.`,
						success ? "success" : "warning",
					);
				} else {
					ctx.ui.notify("Usage: /hooks disable <hook-id>", "warning");
				}
			} else if (subCommand === "stats") {
				const byEventLines = Object.entries(stats.byEvent)
					.map(([event, count]) => `    ${event}: ${count}`)
					.join("\n");
				ctx.ui.notify(
					`\nHooks Statistics:\n  Total: ${stats.total}\n  Enabled: ${stats.enabled}\n  Disabled: ${stats.disabled}\n\nBy Event:\n${byEventLines}\n`,
					"info",
				);
			} else if (subCommand === "show" || subCommand.startsWith("show ")) {
				const hookId = subCommand.replace("show ", "").trim();
				if (hookId) {
					const hook = hooksManager.get(hookId);
					if (hook) {
						ctx.ui.notify(
							`\nHook: ${hook.name}\nID: ${hook.id}\nDescription: ${hook.description}\nEvents: ${hook.events.join(", ")}\nEnabled: ${hook.enabled !== false}\nPriority: ${hook.priority ?? "default"}\n`,
							"info",
						);
					} else {
						ctx.ui.notify(`Hook '${hookId}' not found.`, "warning");
					}
				} else {
					ctx.ui.notify("Usage: /hooks show <hook-id>", "warning");
				}
			} else {
				ctx.ui.notify(
					"Usage: /hooks list | /hooks enable <id> | /hooks disable <id> | /hooks stats | /hooks show <id>",
					"warning",
				);
			}
		},
	});
}
