import { Type } from "@earendil-works/pi-ai";
import type { TextContent } from "@earendil-works/pi-ai";

export interface SearchQuery {
	id: string;
	query: string;
	type: "code" | "docs" | "pattern";
	results?: string[];
	createdAt: number;
}

export function createSearchTool(state: { queries: SearchQuery[] }) {
	return {
		name: "search_docs",
		label: "Search Docs",
		description:
			"Search documentation, codebase, and patterns. Librarian finds API references, code usages, and relevant examples with file paths and line numbers.",
		promptSnippet:
			"Search documentation, codebase, and patterns with file paths",
		promptGuidelines: [
			"Use search_docs to find code usages, API references, and patterns",
			"Specify the search type: code, docs, or pattern",
			"Librarian always provides file paths and line numbers",
			"Group results by relevance and context",
		],
		parameters: Type.Object({
			query: Type.String({
				description:
					"The search query — function name, interface, pattern, or documentation topic",
			}),
			type: Type.String({
				description:
					"Search type: code (find usages), docs (API references), or pattern (code patterns)",
			}),
			scope: Type.Optional(
				Type.String({
					description:
						"Optional scope: file path, directory, or file pattern to limit search",
				}),
			),
		}),
		execute: async (
			_toolCallId: string,
			params: { query: string; type: string; scope?: string },
			_signal: AbortSignal | undefined,
			_onUpdate: ((update: any) => void) | undefined,
			_ctx: any,
		) => {
			const queryId = `search-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

			const queryRecord: SearchQuery = {
				id: queryId,
				query: params.query,
				type: params.type as SearchQuery["type"],
				results: [],
				createdAt: Date.now(),
			};

			state.queries.push(queryRecord);

			const content: TextContent[] = [
				{
					type: "text",
					text: `Search initiated (ID: ${queryId}).\n\nQuery: ${params.query}\nType: ${params.type}${params.scope ? `\nScope: ${params.scope}` : ""}\n\nSearch queued. Results will be available in the session history.`,
				},
			];
			return {
				content,
				details: {
					queryId,
					query: params.query,
					type: params.type,
					status: "queued",
				},
			};
		},
	};
}
