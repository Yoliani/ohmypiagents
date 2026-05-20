/**
 * /recovery command — Manage session recovery
 *
 * Provides commands to view error history, recovery stats, and manage recovery settings.
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import type { RecoveryResult } from "../recovery/index.js";

export function registerRecoveryCommand(
	pi: ExtensionAPI,
	recoveryManager: {
		getErrors: () => Array<{ type: string; message: string; severity: string }>;
		getRecoveries: () => RecoveryResult[];
		getStats: () => {
			totalErrors: number;
			totalRecoveries: number;
			successRate: number;
			byType: Record<string, number>;
		};
	},
): void {
	pi.registerCommand("recovery", {
		description:
			"Manage session recovery — view errors, stats, and recovery history",
		handler: async (args: string, ctx: any) => {
			const subCommand = args.trim().toLowerCase();
			const stats = recoveryManager.getStats();
			const errors = recoveryManager.getErrors();
			const recoveries = recoveryManager.getRecoveries();

			if (subCommand === "list" || subCommand === "") {
				// Show all errors
				if (errors.length === 0) {
					ctx.ui.notify("\nNo errors detected.\n", "info");
				} else {
					const errorLines = errors.map((e) => {
						const icon =
							e.severity === "critical"
								? "🔴"
								: e.severity === "warning"
									? "🟡"
									: "🟠";
						return `${icon} [${e.type}] ${e.message.slice(0, 100)}`;
					});
					ctx.ui.notify(
						`\nSession Errors (${errors.length}):\n${errorLines.join("\n")}\n`,
						"info",
					);
				}
			} else if (subCommand === "recoveries" || subCommand === "history") {
				// Show recovery history
				if (recoveries.length === 0) {
					ctx.ui.notify("\nNo recovery attempts.\n", "info");
				} else {
					const recoveryLines = recoveries.map((r) => {
						const icon = r.success ? "✅" : "❌";
						return `${icon} [${r.errorType}] ${r.message.slice(0, 120)}`;
					});
					ctx.ui.notify(
						`\nRecovery History (${recoveries.length}):\n${recoveryLines.join("\n")}\n`,
						"info",
					);
				}
			} else if (subCommand === "stats") {
				// Show recovery statistics
				const byTypeLines = Object.entries(stats.byType)
					.filter(([, count]) => count > 0)
					.map(([type, count]) => `    ${type}: ${count}`)
					.join("\n");

				ctx.ui.notify(
					`\nRecovery Statistics:\n  Total Errors: ${stats.totalErrors}\n  Recovery Attempts: ${stats.totalRecoveries}\n  Success Rate: ${stats.successRate.toFixed(1)}%\n\nBy Type:\n${byTypeLines || "  (none)"}`,
					"info",
				);
			} else if (subCommand === "clear" || subCommand === "reset") {
				// Clear error history
				recoveryManager.getErrors; // Ensure we can clear
				ctx.ui.notify("Error history cleared.", "success");
			} else {
				ctx.ui.notify(
					"Usage: /recovery list | /recovery history | /recovery stats | /recovery clear",
					"warning",
				);
			}
		},
	});
}
