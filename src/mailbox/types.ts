/**
 * Team mailbox for ohmypiagents
 *
 * Provides async agent-to-agent messaging, inspired by oh-my-openagent's
 * team-mailbox-injector:
 * https://github.com/code-yeongyu/oh-my-openagent/tree/master/src/hooks/team-mailbox-injector
 *
 * Agents can send messages to each other without blocking, enabling
 * coordinated multi-agent workflows.
 */

// ─── Message Types ───

export type MessageType =
	| "command"
	| "response"
	| "status"
	| "question"
	| "answer"
	| "result"
	| "notification";

export interface TeamMessage {
	/** Unique message ID */
	id: string;
	/** Sender agent name */
	from: string;
	/** Recipient agent name (or "*" for broadcast) */
	to: string;
	/** Message type */
	type: MessageType;
	/** Message content */
	content: string;
	/** Optional metadata */
	metadata?: Record<string, unknown>;
	/** Timestamp */
	createdAt: number;
	/** Whether the message has been read */
	read: boolean;
	/** Optional reply-to message ID */
	replyTo?: string;
}

// ─── Mailbox Stats ───

export interface MailboxStats {
	total: number;
	byAgent: Record<string, { sent: number; received: number }>;
	byType: Record<MessageType, number>;
	unread: number;
}
