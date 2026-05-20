/**
 * Skills manager for ohmypiagents
 *
 * Manages loading, enabling, and applying skills to agent prompts.
 */

import type {
	SkillDefinition,
	SkillInstance,
	SkillsRegistry,
} from "./types.js";

let _skillsLog: ((level: "info" | "error", message: string) => void) | null =
	null;

/** Set the shared log function for skills manager */
export function setSkillsLog(
	log: (level: "info" | "error", message: string) => void,
): void {
	_skillsLog = log;
}

export class SkillsManager {
	private registry: SkillsRegistry = {
		skills: new Map(),
		enabledSkills: [],
	};

	/** Load a skill definition into the registry */
	load(skill: SkillDefinition, agent: string): SkillInstance {
		const instance: SkillInstance = {
			...skill,
			id: `skill-${skill.name}-${Date.now()}`,
			loadedAt: Date.now(),
			agent,
			enabled: skill.enabled !== false,
		};

		this.registry.skills.set(skill.name, instance);
		if (instance.enabled) {
			this.registry.enabledSkills.push(instance);
		}

		_skillsLog?.(
			"info",
			`Skill loaded: ${skill.name} (${instance.enabled ? "enabled" : "disabled"})`,
		);
		return instance;
	}

	/** Load multiple skills at once */
	loadBatch(skills: SkillDefinition[], agent: string): SkillInstance[] {
		return skills.map((s) => this.load(s, agent));
	}

	/** Get all enabled skills */
	getEnabled(): SkillInstance[] {
		return this.registry.enabledSkills;
	}

	/** Get a skill by name */
	get(name: string): SkillInstance | undefined {
		return this.registry.skills.get(name);
	}

	/** Check if a skill exists */
	has(name: string): boolean {
		return this.registry.skills.has(name);
	}

	/** Disable a skill by name */
	disable(name: string): boolean {
		const skill = this.registry.skills.get(name);
		if (!skill) return false;

		skill.enabled = false;
		this.registry.enabledSkills = this.registry.enabledSkills.filter(
			(s) => s.name !== name,
		);

		_skillsLog?.("info", `Skill disabled: ${name}`);
		return true;
	}

	/** Enable a skill by name */
	enable(name: string): boolean {
		const skill = this.registry.skills.get(name);
		if (!skill) return false;

		skill.enabled = true;
		if (!this.registry.enabledSkills.find((s) => s.name === name)) {
			this.registry.enabledSkills.push(skill);
		}

		_skillsLog?.("info", `Skill enabled: ${name}`);
		return true;
	}

	/** Build prompt instructions for all enabled skills */
	buildPromptInstructions(): string {
		if (this.registry.enabledSkills.length === 0) {
			return "";
		}

		const sections = this.registry.enabledSkills.map((skill) => {
			const contextHint = skill.context
				? `\n  **Context**: ${skill.context.includes?.join(", ") || "default"}`
				: "";
			const toolsHint = skill.requiredTools
				? `\n  **Required Tools**: ${skill.requiredTools.join(", ")}`
				: "";
			return `### ${skill.icon || "⚡"} ${skill.name}
${skill.description}
${skill.instructions}${contextHint}${toolsHint}`;
		});

		return `## Active Skills
You have the following skills available. Use them when appropriate:

${sections.join("\n\n")}\n`;
	}

	/** Get stats about the skills registry */
	getStats(): {
		total: number;
		enabled: number;
		disabled: number;
		byCategory: Record<string, number>;
	} {
		const total = this.registry.skills.size;
		const enabled = this.registry.enabledSkills.length;
		const disabled = total - enabled;

		const byCategory: Record<string, number> = {};
		for (const skill of this.registry.skills.values()) {
			const cat = skill.category || "other";
			byCategory[cat] = (byCategory[cat] || 0) + 1;
		}

		return { total, enabled, disabled, byCategory };
	}
}

/** Pre-built skill definitions for common use cases */
export const BUILT_IN_SKILLS: SkillDefinition[] = [
	{
		name: "typescript-expert",
		label: "TypeScript Expert",
		description:
			"Expert TypeScript coding with strict typing, generics, and modern patterns",
		category: "development",
		instructions: `When writing TypeScript:
- Use strict typing with explicit interfaces for complex objects
- Prefer type inference where types are obvious
- Use generics for reusable functions
- Avoid 'any' — use 'unknown' when type is truly unknown
- Leverage discriminated unions for state management
- Use const assertions for readonly objects`,
		icon: "📘",
		requiredTools: ["read", "edit", "write"],
		context: {
			includes: ["**/*.ts", "**/*.tsx", "tsconfig.json"],
		},
	},
	{
		name: "testing-best-practices",
		label: "Testing Best Practices",
		description:
			"Write comprehensive tests with proper mocking, assertions, and edge cases",
		category: "testing",
		instructions: `When writing tests:
- Write unit tests for pure functions and business logic
- Use descriptive test names: "should X when Y"
- Follow Arrange-Act-Assert pattern
- Mock external dependencies (APIs, file system, database)
- Test edge cases: empty inputs, errors, timeouts
- Include integration tests for critical paths
- Aim for meaningful coverage, not just line coverage`,
		icon: "🧪",
		requiredTools: ["read", "write"],
	},
	{
		name: "documentation-writer",
		label: "Documentation Writer",
		description:
			"Write clear, comprehensive documentation with examples and API references",
		category: "documentation",
		instructions: `When writing documentation:
- Use clear, concise language
- Include code examples for all public APIs
- Document parameters, return types, and side effects
- Add "Usage" and "Examples" sections
- Reference related functions and types
- Use consistent formatting (headings, lists, code blocks)
- Update docs when code changes`,
		icon: "📝",
		requiredTools: ["read", "write"],
	},
	{
		name: "security-auditor",
		label: "Security Auditor",
		description:
			"Identify security vulnerabilities and apply secure coding practices",
		category: "security",
		instructions: `When auditing code for security:
- Check for SQL injection, XSS, and CSRF vulnerabilities
- Validate and sanitize all user inputs
- Use parameterized queries for database operations
- Implement proper authentication and authorization
- Hash passwords (never store plain text)
- Use HTTPS for all communications
- Keep dependencies updated
- Follow least privilege principle`,
		icon: "🔒",
		requiredTools: ["read", "lsp_diagnostics"],
	},
	{
		name: "performance-optimizer",
		label: "Performance Optimizer",
		description: "Identify and fix performance bottlenecks in code",
		category: "development",
		instructions: `When optimizing performance:
- Profile before optimizing — measure first
- Avoid unnecessary re-renders in React
- Use memoization for expensive computations
- Implement lazy loading for large modules
- Use efficient data structures (Map/Set vs Array)
- Batch DOM updates
- Use Web Workers for CPU-intensive tasks
- Implement proper caching strategies`,
		icon: "⚡",
		requiredTools: ["read", "lsp_diagnostics"],
	},
	{
		name: "git-workflow",
		label: "Git Workflow",
		description:
			"Follow best practices for Git branching, commits, and code review",
		category: "devops",
		instructions: `When working with Git:
- Use meaningful commit messages (conventional commits)
- Keep commits atomic — one logical change per commit
- Use feature branches for all work
- Create pull requests for review
- Squash commits before merging
- Tag releases with semantic versioning
- Never commit secrets or credentials`,
		icon: "🔀",
		requiredTools: ["bash"],
	},
	{
		name: "react-patterns",
		label: "React Patterns",
		description:
			"Write clean, maintainable React components with modern patterns",
		category: "development",
		instructions: `When working with React:
- Use functional components with hooks
- Prefer composition over inheritance
- Extract reusable custom hooks
- Use React.memo for expensive re-renders
- Keep components small and focused
- Use TypeScript for props interfaces
- Avoid unnecessary state — derive from props when possible`,
		icon: "⚛️",
		requiredTools: ["read", "edit", "write"],
		context: { includes: ["**/*.tsx", "**/*.ts"] },
	},
	{
		name: "api-design",
		label: "API Design",
		description:
			"Design RESTful APIs with proper error handling and documentation",
		category: "development",
		instructions: `When designing APIs:
- Use proper HTTP methods (GET, POST, PUT, DELETE)
- Return appropriate status codes (200, 201, 400, 404, 500)
- Use consistent error response format
- Document all endpoints with examples
- Implement pagination for list endpoints
- Use versioning (e.g., /api/v1/...)
- Add rate limiting for public APIs`,
		icon: "🔌",
		requiredTools: ["read", "write"],
	},
	{
		name: "database-optimization",
		label: "Database Optimization",
		description: "Optimize queries, schemas, and connections for performance",
		category: "development",
		instructions: `When working with databases:
- Index columns used in WHERE, JOIN, ORDER BY
- Avoid SELECT * — only fetch needed columns
- Use connection pooling
- Implement caching for frequent reads
- Use transactions for data consistency
- Monitor slow queries and optimize
- Use EXPLAIN to analyze query plans`,
		icon: "🗄️",
		requiredTools: ["read", "bash"],
	},
	{
		name: "docker-dev",
		label: "Docker Development",
		description:
			"Write efficient Dockerfiles and docker-compose configurations",
		category: "devops",
		instructions: `When working with Docker:
- Use multi-stage builds to reduce image size
- Pin base image versions
- Use .dockerignore to exclude unnecessary files
- Combine RUN commands to reduce layers
- Use non-root users in containers
- Set health checks
- Use docker-compose for local development`,
		icon: "🐳",
		requiredTools: ["read", "write", "bash"],
	},
	{
		name: "nodejs-best-practices",
		label: "Node.js Best Practices",
		description: "Write efficient, production-ready Node.js applications",
		category: "development",
		instructions: `When working with Node.js:
- Use async/await consistently, avoid callback hell
- Handle errors with try/catch and proper error classes
- Use environment variables for configuration
- Implement proper logging (structured logs)
- Use process.exit() sparingly
- Handle unhandledRejection and uncaughtException
- Use graceful shutdown for servers`,
		icon: "🟢",
		requiredTools: ["read", "write", "bash"],
		context: { includes: ["**/*.js", "**/*.ts", "package.json"] },
	},
	{
		name: "error-handling",
		label: "Error Handling",
		description: "Implement robust error handling and recovery patterns",
		category: "development",
		instructions: `When implementing error handling:
- Create custom error classes for domain-specific errors
- Use try/catch at appropriate boundaries
- Log errors with context (stack trace, inputs)
- Return meaningful error messages to users
- Implement retry logic with exponential backoff
- Use error boundaries in UI applications
- Never swallow errors silently`,
		icon: "🛡️",
		requiredTools: ["read", "edit", "write"],
	},
	{
		name: "code-review",
		label: "Code Review",
		description:
			"Perform thorough code reviews focusing on quality and security",
		category: "testing",
		instructions: `When reviewing code:
- Check for correctness and edge cases
- Verify error handling is adequate
- Look for security vulnerabilities
- Ensure consistent style and naming
- Check for performance issues
- Verify tests cover new code
- Suggest improvements, not just criticisms`,
		icon: "👁️",
		requiredTools: ["read", "lsp_diagnostics"],
	},
	{
		name: "refactoring",
		label: "Refactoring",
		description:
			"Safely refactor code to improve structure without changing behavior",
		category: "development",
		instructions: `When refactoring code:
- Make small, incremental changes
- Run tests after each change
- Extract functions and classes to reduce complexity
- Remove dead code and duplicates
- Improve naming for clarity
- Use extract method, extract variable patterns
- Preserve existing behavior — tests are your safety net`,
		icon: "🔧",
		requiredTools: ["read", "edit", "write"],
	},
	{
		name: "mobile-dev",
		label: "Mobile Development",
		description:
			"Build cross-platform mobile apps with React Native or Flutter",
		category: "development",
		instructions:
			"When working with mobile development:\n- Use platform-specific code only when necessary\n- Handle different screen sizes and orientations\n- Implement proper navigation patterns\n- Use safe area insets for notched devices\n- Optimize bundle size for mobile\n- Test on both iOS and Android\n- Use proper gestures and touch feedback",
		icon: "📱",
		requiredTools: ["read", "edit", "write"],
	},
	{
		name: "ml-quickstart",
		label: "ML Quick Start",
		description:
			"Build machine learning models with best practices for data and evaluation",
		category: "testing",
		instructions:
			"When working with ML:\n- Start with simple baselines before complex models\n- Split data properly (train/validation/test)\n- Handle missing values and outliers\n- Use cross-validation for model selection\n- Track experiments and metrics\n- Avoid data leakage\n- Document data sources and preprocessing",
		icon: "🧠",
		requiredTools: ["read", "write", "bash"],
	},
	{
		name: "devops-ci-cd",
		label: "DevOps CI/CD",
		description: "Set up continuous integration and deployment pipelines",
		category: "devops",
		instructions:
			"When setting up CI/CD:\n- Use GitHub Actions, GitLab CI, or Jenkins\n- Run tests on every PR\n- Lint and format check in CI\n- Build Docker images with proper caching\n- Use environment-specific configurations\n- Implement rollback strategies\n- Add monitoring and alerting",
		icon: "🚀",
		requiredTools: ["read", "write", "bash"],
	},
	{
		name: "cloud-aws",
		label: "AWS Cloud",
		description: "Deploy and manage applications on AWS with best practices",
		category: "devops",
		instructions:
			"When working with AWS:\n- Use IAM roles instead of access keys\n- Enable encryption at rest and in transit\n- Use managed services when possible\n- Implement proper logging and monitoring\n- Use Infrastructure as Code (CloudFormation/Terraform)\n- Set up proper VPC and security groups\n- Use auto-scaling for variable workloads",
		icon: "☁️",
		requiredTools: ["read", "write", "bash"],
	},
	{
		name: "graphql-api",
		label: "GraphQL API",
		description: "Design and implement GraphQL APIs with resolvers and schema",
		category: "development",
		instructions:
			"When working with GraphQL:\n- Design schema-first with proper types\n- Use resolvers for data fetching\n- Implement DataLoader for N+1 prevention\n- Add proper error handling\n- Use fragments for reusable fields\n- Implement pagination (cursor-based)\n- Add query complexity limits",
		icon: "◈",
		requiredTools: ["read", "edit", "write"],
	},
	{
		name: "kubernetes",
		label: "Kubernetes",
		description: "Deploy and manage containerized applications with Kubernetes",
		category: "devops",
		instructions:
			"When working with Kubernetes:\n- Use proper resource requests and limits\n- Implement health checks (liveness/readiness)\n- Use ConfigMaps and Secrets for configuration\n- Implement proper service discovery\n- Use horizontal pod autoscaling\n- Set up proper logging and monitoring\n- Use namespaces for isolation",
		icon: "☸️",
		requiredTools: ["read", "write", "bash"],
	},
	{
		name: "accessibility",
		label: "Accessibility (a11y)",
		description: "Make applications accessible to users with disabilities",
		category: "development",
		instructions:
			"When implementing accessibility:\n- Use semantic HTML elements\n- Add alt text for images\n- Ensure proper color contrast\n- Support keyboard navigation\n- Use ARIA attributes when needed\n- Test with screen readers\n- Follow WCAG 2.1 guidelines\n- Include focus management",
		icon: "♿",
		requiredTools: ["read", "edit", "write"],
	},
	{
		name: "websocket-realtime",
		label: "WebSocket/Real-time",
		description:
			"Build real-time applications with WebSockets and event streaming",
		category: "development",
		instructions:
			"When building real-time features:\n- Use WebSockets for bidirectional communication\n- Implement reconnection logic\n- Add message validation and sanitization\n- Use proper error handling for disconnected clients\n- Consider fallback to Server-Sent Events\n- Implement message queuing for reliability\n- Monitor connection counts and performance",
		icon: "📡",
		requiredTools: ["read", "edit", "write"],
	},
	{
		name: "microservices",
		label: "Microservices",
		description: "Design and implement microservices architecture patterns",
		category: "development",
		instructions:
			"When designing microservices:\n- Define clear service boundaries\n- Use API Gateway for routing\n- Implement service discovery\n- Add circuit breakers for resilience\n- Use message queues for async communication\n- Implement distributed tracing\n- Design for failure — services should be independent",
		icon: "🔗",
		requiredTools: ["read", "edit", "write"],
	},
	{
		name: "data-pipeline",
		label: "Data Pipeline",
		description: "Build ETL pipelines and data processing workflows",
		category: "testing",
		instructions:
			"When building data pipelines:\n- Use proper data validation\n- Implement idempotent operations\n- Add monitoring and alerting\n- Handle schema evolution\n- Use incremental processing when possible\n- Implement proper error handling and retries\n- Document data lineage",
		icon: "🔄",
		requiredTools: ["read", "write", "bash"],
	},
	{
		name: "agent-browser",
		label: "Agent Browser",
		description:
			"Browser automation for web testing, form filling, screenshots, and data extraction",
		category: "testing",
		instructions: `# Browser Automation with playwright-cli

## Quick Start

1. Install playwright-cli globally: \`npm install -g @playwright/cli\`
2. Install Chromium: \`npx playwright install chromium\`
3. Use the commands below for browser automation

## Core Workflow

1. **Navigate**: \`playwright-cli open <url>\` to open a page
2. **Snapshot**: \`playwright-cli snapshot\` to get interactive elements with refs (e.g., e1, e2)
3. **Interact**: Use refs from snapshot to click, fill, type elements
4. **Re-snapshot**: After navigation or significant DOM changes

## Navigation

\`\`\`bash
playwright-cli open https://example.com        # Open new browser
playwright-cli goto https://example.com        # Navigate to URL
playwright-cli back                            # Go back
playwright-cli forward                         # Go forward
playwright-cli reload                          # Reload page
playwright-cli close                           # Close browser
\`\`\`

## Snapshot (Page Analysis)

\`\`\`bash
playwright-cli snapshot              # Full accessibility tree
playwright-cli snapshot --compact    # Compact output
playwright-cli snapshot --depth 3    # Limit depth to 3
\`\`\`

Snapshots return interactive elements with refs like \`e1\`, \`e2\` that you use for interactions.

## Interactions (use refs from snapshot)

\`\`\`bash
playwright-cli click e1              # Click element
playwright-cli dblclick e1           # Double-click
playwright-cli fill e1 "text"        # Fill text into editable element
playwright-cli type "search query"   # Type text into focused element
playwright-cli select e1 "value"     # Select dropdown option
playwright-cli check e1              # Check checkbox
playwright-cli uncheck e1            # Uncheck checkbox
playwright-cli hover e1              # Hover over element
playwright-cli drag e1 e2            # Drag and drop
playwright-cli upload e1 ./file.pdf  # Upload file
\`\`\`

## Get Information

\`\`\`bash
playwright-cli eval "document.title"           # Get page title
playwright-cli eval "el => el.textContent" e1  # Get element text
playwright-cli eval "JSON.stringify(localStorage)"  # Get localStorage
\`\`\`

## Screenshots

\`\`\`bash
playwright-cli screenshot                      # Take screenshot
playwright-cli screenshot --full               # Full page screenshot
playwright-cli screenshot --filename=output.png  # Save to file
\`\`\`

## DevTools

\`\`\`bash
playwright-cli console              # View console messages
playwright-cli console --min-level  # Filter by level (debug, info, warn, error)
playwright-cli errors               # View page errors
\`\`\`

## Browser Settings

\`\`\`bash
playwright-cli open https://example.com --headed    # Show browser window
playwright-cli open --browser=firefox               # Use Firefox
playwright-cli open --browser=webkit                # Use WebKit
playwright-cli open --persistent-profile            # Use persistent profile (cookies, localStorage)
\`\`\`

## Example: Form Submission

\`\`\`bash
# 1. Navigate to form
playwright-cli open https://example.com/form

# 2. Get interactive elements
playwright-cli snapshot
# Output: textbox "Email" [ref=e1], textbox "Password" [ref=e2], button "Submit" [ref=e3]

# 3. Fill form
playwright-cli fill e1 "user@example.com"
playwright-cli fill e2 "password123"

# 4. Submit
playwright-cli click e3

# 5. Verify result
playwright-cli snapshot
\`\`\`

## Tips

- Always run \`playwright-cli snapshot\` before interacting to get current element refs
- Use \`--headed\` flag for debugging to see the browser window
- Use \`--persistent-profile\` to maintain session state across launches
- Refs (e1, e2, etc.) change after navigation or page updates — always re-snapshot`,
		icon: "🌐",
		requiredTools: ["bash"],
	},
	{
		name: "git-master",
		label: "Git Master",
		description:
			"Atomic commits, rebase surgery, cherry-pick workflows, and git best practices",
		category: "devops",
		instructions: `When working with Git:
- Use meaningful commit messages (conventional commits)
- Keep commits atomic — one logical change per commit
- Use feature branches for all work
- Interactive rebase for cleanup: \`git rebase -i HEAD~n\`
- Cherry-pick for selective merges: \`git cherry-pick <commit>\`
- Use \`git add -p\` to stage selectively
- Verify before commit: \`git diff --staged\`
- Never commit secrets or credentials
- Tag releases with semantic versioning`,
		icon: "🔀",
		requiredTools: ["bash"],
	},
	{
		name: "frontend-ui-ux",
		label: "Frontend UI/UX",
		description:
			"Design-first UI development with accessibility, responsive design, and modern CSS",
		category: "development",
		instructions: `When working with frontend UI/UX:
- Mobile-first responsive design
- Accessibility (WCAG 2.1) as first-class concern
- Consistent design tokens (colors, spacing, typography)
- Performance: lazy loading, code splitting, image optimization
- Use CSS custom properties for theming
- Implement proper focus management
- Support keyboard navigation
- Test with screen readers
- Use semantic HTML elements`,
		icon: "🎨",
		requiredTools: ["read", "edit", "write"],
	},
	{
		name: "security-research",
		label: "Security Research",
		description:
			"Security auditing, vulnerability assessment, and secure coding patterns",
		category: "security",
		instructions: `When conducting security research:
- Perform threat modeling for new features
- Check for OWASP Top 10 vulnerabilities
- Audit dependencies for known CVEs
- Implement proper authentication and authorization
- Use parameterized queries for database operations
- Validate and sanitize all user inputs
- Implement rate limiting
- Use HTTPS for all communications
- Keep dependencies updated`,
		icon: "🔐",
		requiredTools: ["read", "lsp_diagnostics", "bash"],
	},
	{
		name: "data-engineering",
		label: "Data Engineering",
		description:
			"ETL pipelines, data warehousing, and big data processing patterns",
		category: "data",
		instructions: `When building data engineering solutions:
- Design idempotent ETL pipelines
- Use proper data validation and schema enforcement
- Implement incremental processing
- Add monitoring and alerting for pipeline failures
- Handle schema evolution gracefully
- Use distributed processing for large datasets
- Implement proper error handling and retries
- Document data lineage and transformations`,
		icon: "📊",
		requiredTools: ["read", "write", "bash"],
	},
	{
		name: "ml-ops",
		label: "MLOps",
		description:
			"Machine learning operations, model deployment, and experiment tracking",
		category: "devops",
		instructions: `When implementing MLOps:
- Track experiments with MLflow or Weights & Biases
- Version datasets and models
- Implement CI/CD for ML pipelines
- Use containerization for model serving
- Monitor model performance in production
- Implement A/B testing for model variants
- Automate retraining pipelines
- Document model cards and data sheets`,
		icon: "🤖",
		requiredTools: ["read", "write", "bash"],
	},
];

/** Default skills registry factory */
export function createDefaultSkillsManager(): SkillsManager {
	const manager = new SkillsManager();

	// Load built-in skills for the default orchestrator
	for (const skill of BUILT_IN_SKILLS) {
		manager.load(skill, "sisyphus");
	}

	_skillsLog?.("info", `Loaded ${BUILT_IN_SKILLS.length} built-in skills`);
	return manager;
}
