// Fails when any tracked text file contains an em dash (U+2014) or en dash (U+2013).
// CLAUDE.md hard rule 5: use commas, colons or "to" instead. Run: node scripts/check-dashes.mjs
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

const TEXT_FILE =
  /\.(ts|js|mjs|cjs|json|md|yml|yaml|txt|example|editorconfig|prettierrc)$|^\.?[^./]+$/;
const files = execSync("git ls-files --cached --others --exclude-standard", { encoding: "utf8" })
  .split("\n")
  .filter(
    (f) =>
      f && TEXT_FILE.test(f) && !f.startsWith("node_modules/") && !f.endsWith("pnpm-lock.yaml"),
  );

let failures = 0;
for (const file of files) {
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    continue;
  }
  text.split("\n").forEach((line, i) => {
    if (/[\u2013\u2014]/.test(line)) {
      failures++;
      console.error(`${file}:${String(i + 1)}: contains an em or en dash`);
    }
  });
}
if (failures > 0) {
  console.error(
    `\n${String(failures)} line(s) with dashes. Replace them with commas, colons or "to".`,
  );
  process.exit(1);
}
console.log(`check-dashes: ${String(files.length)} files clean`);
