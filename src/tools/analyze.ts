import { Type } from "@earendil-works/pi-ai";
import type { TextContent } from "@earendil-works/pi-ai";

export interface AnalysisResult {
	id: string;
	target: string;
	type: "security" | "performance" | "architecture" | "refactoring";
	findings?: string[];
	createdAt: number;
}

export function createAnalyzeTool(state: { analyses: AnalysisResult[] }) {
	return {
		name: "analyze_code",
		label: "Analyze Code",
		description:
			"Deep code analysis for security, performance, architecture, or refactoring opportunities. Analyzes files, functions, or code patterns.",
		promptSnippet:
			"Analyze code for security, performance, architecture, or refactoring",
		promptGuidelines: [
			"Use analyze_code for deep analysis of files, functions, or patterns",
			"Specify the analysis type: security, performance, architecture, or refactoring",
			"Provide the target file path or code snippet",
			"Analysis results are stored and can be referenced later",
		],
		parameters: Type.Object({
			target: Type.String({
				description: "File path, function name, or code pattern to analyze",
			}),
			type: Type.String({
				description:
					"Analysis type: security, performance, architecture, or refactoring",
			}),
			context: Type.Optional(
				Type.String({
					description: "Additional context or specific concerns to focus on",
				}),
			),
		}),
		execute: async (
			_toolCallId: string,
			params: { target: string; type: string; context?: string },
			_signal: AbortSignal | undefined,
			_onUpdate: ((update: any) => void) | undefined,
			_ctx: any,
		) => {
			const analysisId = `analysis-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

			const analysisRecord: AnalysisResult = {
				id: analysisId,
				target: params.target,
				type: params.type as AnalysisResult["type"],
				findings: [],
				createdAt: Date.now(),
			};

			state.analyses.push(analysisRecord);

			const content: TextContent[] = [
				{
					type: "text",
					text: `Code analysis initiated (ID: ${analysisId}).\n\nTarget: ${params.target}\nType: ${params.type}${params.context ? `\nContext: ${params.context}` : ""}\n\nAnalysis queued. Results will be available in the session history.`,
				},
			];
			return {
				content,
				details: {
					analysisId,
					target: params.target,
					type: params.type,
					status: "queued",
				},
			};
		},
	};
}
