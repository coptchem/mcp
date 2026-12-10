// PreToolUse hook (Bash). Before Claude runs `git commit`, this script:
//   1. refuses forbidden staged files (.env, keys, dumps, oversized files),
//   2. scans the staged diff for secrets and forbidden debug patterns,
//   3. requires a docs/STATUS.md change when code changed (Living Documentation Rule),
//   4. runs the steps from .claude/hooks/precommit.config.json (lint, types, changed tests).
// Any failure denies the commit and tells Claude why. Generic: project specifics live in the config.
import { execSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

let input = "";
for await (const chunk of process.stdin) input += chunk;
const command = JSON.parse(input || "{}").tool_input?.command ?? "";
// `git [global options] commit`: a path such as hooks/pre-commit.mjs after `git add` is not a commit.
if (!/\bgit\b(?:\s+(?:-C|-c|--git-dir|--work-tree)\s+\S+|\s+-\S+)*\s+commit\b/.test(command)) process.exit(0);
if (/--no-verify|\s-n\b/.test(command)) deny("`git commit --no-verify` is not allowed in this repo.");

const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const configPath = join(root, ".claude", "hooks", "precommit.config.json");
const cfg = existsSync(configPath) ? JSON.parse(readFileSync(configPath, "utf8")) : {};

const sh = (cmd) => execSync(cmd, { cwd: root, stdio: "pipe", encoding: "utf8" });

// 1. staged files
const staged = sh("git diff --cached --name-only --diff-filter=ACMR").split("\n").filter(Boolean);
if (staged.length === 0) {
  // The hook runs before the command, so `git add ... && git commit` in one command would stage
  // after this check and bypass everything below. Require staging in a separate command.
  if (/\bgit\b[^|;&]*\badd\b/.test(command)) {
    deny("Stage files in a separate command before `git commit`, so this hook can check what is staged.");
  }
  process.exit(0); // e.g. `git commit --amend` with nothing staged: let git decide
}

for (const re of cfg.forbiddenStagedFiles ?? []) {
  const hit = staged.find((f) => new RegExp(re).test(f) && !/\.env\.example$/.test(f));
  if (hit) deny(`Forbidden file staged: ${hit} (matches ${re}). Unstage it with \`git restore --staged ${hit}\`.`);
}
const maxBytes = cfg.maxStagedFileBytes ?? 5_000_000;
for (const f of staged) {
  const p = join(root, f);
  if (existsSync(p) && statSync(p).size > maxBytes) deny(`Staged file ${f} is larger than ${maxBytes} bytes. Large artefacts do not belong in git.`);
}

// 2. secrets and forbidden patterns in added lines
const diff = sh("git diff --cached -U0 --no-color");
const added = [];
let file = "";
for (const line of diff.split("\n")) {
  if (line.startsWith("+++ b/")) file = line.slice(6);
  else if (line.startsWith("+") && !line.startsWith("+++")) added.push({ file, text: line.slice(1) });
}
for (const re of cfg.secretPatterns ?? []) {
  const rx = toRegExp(re);
  const hit = added.find((l) => rx.test(l.text) && !/\.env\.example$|precommit\.config\.json$/.test(l.file));
  if (hit) deny(`Possible secret in ${hit.file}: matches ${re}. Move it to .env and reference it by name.`);
}
for (const rule of cfg.forbiddenPatterns ?? []) {
  if (!rule.pattern || /\{\{/.test(rule.pattern)) continue; // unfilled template placeholder
  const rx = toRegExp(rule.pattern);
  const files = rule.files ? new RegExp(rule.files) : /./;
  const exclude = rule.exclude ? new RegExp(rule.exclude) : null;
  const hit = added.find((l) => files.test(l.file) && !(exclude && exclude.test(l.file)) && rx.test(l.text));
  if (hit) deny(`${rule.message ?? "Forbidden pattern"}: ${hit.file}: ${hit.text.trim()}`);
}

// 3. STATUS entry
if (cfg.requireStatusEntry) {
  const statusFile = cfg.statusFile ?? "docs/STATUS.md";
  const exempt = new RegExp(cfg.statusExemptPaths ?? "^(docs/|\\.claude/|\\.github/)");
  const codeChanged = staged.some((f) => !exempt.test(f));
  if (existsSync(join(root, statusFile)) && codeChanged && !staged.includes(statusFile)) {
    deny(`Code changed but ${statusFile} is not staged. Add a dated entry (what changed, where is the detail, what is open) and stage it with the code (Living Documentation Rule).`);
  }
}

// 4. steps
for (const step of cfg.steps ?? []) {
  if (!step.run || /\{\{/.test(step.run)) continue; // unfilled template placeholder
  try {
    sh(step.run);
  } catch (err) {
    const out = `${err.stdout ?? ""}${err.stderr ?? ""}`.trim().split("\n").slice(-30).join("\n");
    deny(`Commit blocked: step "${step.name ?? step.run}" failed (\`${step.run}\`). Fix it and commit again.\n${out}`);
  }
}
process.exit(0);

function toRegExp(src) {
  // allow "(?i)" prefix as in the config for case-insensitive patterns
  try {
    if (src.startsWith("(?i)")) return new RegExp(src.slice(4), "i");
    return new RegExp(src);
  } catch (err) {
    deny(`Invalid regular expression in .claude/hooks/precommit.config.json: ${src} (${err.message}). Fix the config, then commit again.`);
  }
}

function deny(reason) {
  console.log(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: reason,
      },
    }),
  );
  process.exit(0);
}
