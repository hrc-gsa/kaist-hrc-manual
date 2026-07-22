import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const workspaceRoot = path.resolve(__dirname, "..");
const lawSourceDir = path.join(workspaceRoot, "콘텐츠_수정", "원규_수집");
const indexPath = path.join(lawSourceDir, "index.jsonl");
const outputPath = path.join(__dirname, "law-data.js");
const oldLawPrefix = "KAIST_원규_수집/";
const newLawPrefix = "콘텐츠_수정/원규_수집/";

function makeId(title) {
  return String(title || "")
    .replace(/\([^)]*\)/g, "")
    .replace(/[\/\s]+/g, "_")
    .replace(/[^\p{L}\p{N}_-]+/gu, "")
    .replace(/^_+|_+$/g, "");
}

function readTextFile(relativePath) {
  const fullPath = path.join(workspaceRoot, normalizeLawPath(relativePath));
  return fs.existsSync(fullPath) ? fs.readFileSync(fullPath, "utf8") : "";
}

function normalizeLawPath(relativePath) {
  return String(relativePath || "").replace(oldLawPrefix, newLawPrefix);
}

const laws = fs.readFileSync(indexPath, "utf8")
  .split(/\n+/)
  .map((line) => line.trim())
  .filter(Boolean)
  .map((line) => JSON.parse(line))
  .map((entry) => {
    const jsonPath = path.join(workspaceRoot, normalizeLawPath(entry.json_file));
    const detail = fs.existsSync(jsonPath)
      ? JSON.parse(fs.readFileSync(jsonPath, "utf8"))
      : {};

    const title = detail.title || entry.title;
    return {
      id: makeId(title),
      title,
      department: detail.department || entry.department || "",
      categoryPath: detail.category_path || entry.category_path || "",
      latestHistoryText: detail.latest_history_text || entry.latest_history_text || "",
      history: detail.history || [],
      detailUrl: detail.detail_url || entry.detail_url || "",
      contentUrl: detail.source_content_url || entry.content_url || "",
      textFile: normalizeLawPath(entry.text_file || detail.text_file || ""),
      htmlFile: normalizeLawPath(detail.html_file || ""),
      attachments: detail.attachments || [],
      contentText: detail.content_text || readTextFile(entry.text_file)
    };
  });

const bundle = {
  generatedAt: new Date().toISOString(),
  sourceCount: laws.length,
  laws
};

const script = `window.LAW_CONTENT = ${JSON.stringify(bundle, null, 2).replace(/<\/script/gi, "<\\/script")};\n`;
fs.writeFileSync(outputPath, script, "utf8");

console.log(`Generated ${laws.length} laws -> ${outputPath}`);
