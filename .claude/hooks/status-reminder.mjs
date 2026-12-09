// PostToolUse hook (Edit|Write). After the first edit outside docs/ in a session, remind Claude once
// of the Living Documentation Rule (docs/STATUS.md entry, docs/ARCHITECTURE.md on architecture changes).
// The pre-commit hook enforces the STATUS entry; this hook only reminds early so it is not forgotten.
import { existsSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let input = "";
for await (const chunk of process.stdin) input += chunk;
const data = JSON.parse(input || "{}");
const root = (process.env.CLAUDE_PROJECT_DIR ?? process.cwd()).replaceAll("\\", "/");
const file = String(data.tool_input?.file_path ?? "").replaceAll("\\", "/");
const rel = file.startsWith(root) ? file.slice(root.length + 1) : file;

if (!rel || /^(docs\/|\.claude\/|\.github\/|README|CHANGELOG)/.test(rel)) process.exit(0);

const marker = join(tmpdir(), `claude-status-reminder-${data.session_id ?? "nosession"}`);
if (existsSync(marker)) process.exit(0);
writeFileSync(marker, new Date().toISOString());

console.log(
  JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "PostToolUse",
      additionalContext:
        "Living Documentation Rule: before you call this task done, add a dated entry to docs/STATUS.md " +
        "(what changed, where the detail is, what stays open) and update docs/ARCHITECTURE.md if architecture, " +
        "API contract or DB schema changed. The pre-commit hook blocks commits that change code without STATUS.",
    },
  }),
);
