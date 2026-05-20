/**
 * Agent Browser Skill — Browser automation for web testing and data extraction
 *
 * This skill enables agents to automate browser interactions using playwright-cli.
 * Features:
 * - Navigate to URLs and take screenshots
 * - Fill forms and click buttons
 * - Extract page content and data
 * - Wait for elements and handle dynamic content
 * - Execute JavaScript in the browser context
 *
 * Installation:
 *   npm install -g @playwright/cli
 *   npx playwright install chromium
 */

import type { SkillDefinition } from "../../../skills/types.js";

export function createAgentBrowserSkill(): SkillDefinition {
	return {
		name: "agent-browser",
		label: "Agent Browser",
		description:
			"Browser automation skill for web testing, form filling, screenshots, and data extraction using playwright-cli",
		icon: "🌐",
		category: "testing",
		enabled: true,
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

## Example: Data Extraction

\`\`\`bash
# 1. Open page
playwright-cli open https://example.com/data

# 2. Get page title
playwright-cli eval "document.title"

# 3. Extract specific content
playwright-cli eval "document.querySelector('.main').textContent"

# 4. Take screenshot for visual verification
playwright-cli screenshot --filename=data.png
\`\`\`

## Tips

- Always run \`playwright-cli snapshot\` before interacting to get current element refs
- Use \`--headed\` flag for debugging to see the browser window
- Use \`--persistent-profile\` to maintain session state across launches
- Refs (e1, e2, etc.) change after navigation or page updates — always re-snapshot`,
	};
}
