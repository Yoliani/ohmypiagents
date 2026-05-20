/**
 * Team mailbox manager for ohmypiagents
 *
 * Manages async agent-to-agent messaging.
 */

import type { TeamMessage, MessageType, MailboxStats } from "./types.js";

export class TeamMailbox {
	private messages: TeamMessage[] = [];
	private messageCounter = 0;
	private log?: (level: "info" | "error", message: string) => void;

	/** Set the log callback */
	setLog(log: (level: "info" | "error", message: string) => void): void {
		this.log = log;
	}


	/** Generate a unique message ID */
	private nextId(): string {
		return `msg_${++this.messageCounter}_${Date.now()}`;
	}

	/** Send a message to another agent */
	send(
		from: string,
		to: string,
		content: string,
		type: MessageType = "notification",
		metadata?: Record<string, unknown>,
		replyTo?: string,
	): TeamMessage {
		const message: TeamMessage = {
			id: this.nextId(),
			from,
			to,
			type,
			content,
			metadata,
			createdAt: Date.now(),
			read: false,
			replyTo,
		};

		this.log?.("info", `Mailbox: ${from} → ${to} [${type}]: ${content.slice(0, 100)}`);

		this.messages.push(message);
		return message;
	}

	/** Read all unread messages for an agent */
	readAll(agent: string): TeamMessage[] {
		const unread = this.messages.filter((m) => m.to === agent && !m.read);
		for (const msg of unread) {
			msg.read = true;
		}
		return unread;
	}

	/** Read a specific message */
	readOne(agent: string, messageId: string): TeamMessage | undefined {
		const message = this.messages.find(
			(m) => m.id === messageId && m.to === agent,
		);
		if (message) {
			message.read = true;
		}
		return message;
	}

	/** List messages for an agent with optional filters */
	list(
		agent: string,
		options?: {
			type?: MessageType;
			from?: string;
			unreadOnly?: boolean;
			limit?: number;
		},
	): TeamMessage[] {
		let filtered = this.messages.filter((m) => m.to === agent);

		if (options?.type) {
			filtered = filtered.filter((m) => m.type === options.type);
		}
		if (options?.from) {
			filtered = filtered.filter((m) => m.from === options.from);
		}
		if (options?.unreadOnly) {
			filtered = filtered.filter((m) => !m.read);
		}

		// Sort by creation time (newest first)
		filtered.sort((a, b) => b.createdAt - a.createdAt);

		// Apply limit
		if (options?.limit) {
			filtered = filtered.slice(0, options.limit);
		}

		return filtered;
	}

	/** Delete old messages (older than TTL in ms) */
	cleanup(ttlMs: number = 24 * 60 * 60 * 1000): number {
		const cutoff = Date.now() - ttlMs;
		const before = this.messages.length;
		this.messages = this.messages.filter((m) => m.createdAt > cutoff);
		return before - this.messages.length;
	}

	/** Get mailbox statistics */
	getStats(): MailboxStats {
		const byAgent: Record<string, { sent: number; received: number }> = {};
		const byType: Record<MessageType, number> = {
			command: 0,
			response: 0,
			status: 0,
			question: 0,
			answer: 0,
			result: 0,
			notification: 0,
		};
		let unread = 0;

		for (const msg of this.messages) {
			// By agent
			if (!byAgent[msg.from]) {
				byAgent[msg.from] = { sent: 0, received: 0 };
			}
			byAgent[msg.from].sent++;

			if (!byAgent[msg.to]) {
				byAgent[msg.to] = { sent: 0, received: 0 };
			}
			byAgent[msg.to].received++;

			// By type
			byType[msg.type] = (byType[msg.type] || 0) + 1;

			// Unread count
			if (!msg.read) unread++;
		}

		return {
			total: this.messages.length,
			byAgent,
			byType,
			unread,
		};
	}

	/** Clear all messages */
	clear(): void {
		this.messages = [];
	}

	/** Get message count */
	get count(): number {
		return this.messages.length;
	}
}

/** Pre-built mailbox instance for extension use */
export function createDefaultMailbox(): TeamMailbox {
	return new TeamMailbox();
}
