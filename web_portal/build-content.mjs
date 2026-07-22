import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const workspaceRoot = path.resolve(__dirname, "..");
const outputPath = path.join(__dirname, "content-data.js");

const sourceFiles = [
  "콘텐츠_수정/10대_매뉴얼/01_연구실_선택_진로_설계.md",
  "콘텐츠_수정/10대_매뉴얼/02_지도교수_변경_및_전과.md",
  "콘텐츠_수정/10대_매뉴얼/03_휴학_자퇴_제적.md",
  "콘텐츠_수정/10대_매뉴얼/04_졸업_취직.md",
  "콘텐츠_수정/10대_매뉴얼/05_과도한_업무_열악한_연구지원.md",
  "콘텐츠_수정/10대_매뉴얼/06_인건비_소득활동.md",
  "콘텐츠_수정/10대_매뉴얼/07_성희롱_성폭력_성차별.md",
  "콘텐츠_수정/10대_매뉴얼/08_학내폭력_폭언_폭행.md",
  "콘텐츠_수정/10대_매뉴얼/09_대외활동.md",
  "콘텐츠_수정/10대_매뉴얼/10_대인관계_기타.md",
  "콘텐츠_수정/10대_매뉴얼/공통_상담_매뉴얼.md",
  "콘텐츠_수정/10대_매뉴얼/공통_기관_연락처.md",
  "콘텐츠_수정/사업_CMCM/08_연도별_분기별_CMCM링크_상세정리.md",
  "콘텐츠_수정/실태조사_보고서/KAIST_대학원생_연구환경_인권실태조사_2021-2024_종합분석보고서.md",
  "콘텐츠_수정/자료실/AI_기반_유지보수_가이드.md"
];

const keywordTags = [
  ["지도교수", ["지도교수", "지도교수 변경", "전과", "학과장", "국비", "학생구분"]],
  ["전과", ["전과", "학적", "학생구분", "국비"]],
  ["졸업", ["졸업", "취직", "취업", "논문", "저자성", "추천서"]],
  ["성희롱", ["성희롱", "성폭력", "성차별", "스토킹", "디지털성범죄", "보호조치"]],
  ["폭언", ["폭언", "폭행", "괴롭힘", "가스라이팅", "스토킹", "경찰"]],
  ["인건비", ["인건비", "급여", "임금", "보수", "소득활동", "조교수당", "연구비", "학생연구자"]],
  ["휴학", ["휴학", "자퇴", "제적", "복학", "질병"]],
  ["연구실", ["연구실", "연구지원", "과도한 업무", "장비", "안전"]],
  ["대외활동", ["대외활동", "창업", "겸직", "보안", "전문연구요원"]],
  ["대인관계", ["대인관계", "외로움", "동료", "소문", "평판"]],
  ["인권윤리센터", ["인권윤리센터", "고충신청", "공식 접수", "징계", "위원회", "조사"]],
  ["상담센터", ["상담센터", "생명의전화", "우울", "불안", "자살"]],
  ["연락처", ["연락처", "전화", "기관", "부서", "경찰", "1366"]],
  ["원규", ["원규", "법령", "지침", "규정"]],
  ["실태조사", ["실태조사", "2024", "응답", "조사", "보고서"]],
  ["사업", ["사업", "CMCM", "HUG", "우수윤리교수상", "브랜딩", "전산화", "포럼"]],
  ["유지보수", ["유지보수", "AI", "GPT", "프롬프트", "업데이트", "최신화"]]
];

const documentMetadata = {
  "콘텐츠_수정/실태조사_보고서/KAIST_대학원생_연구환경_인권실태조사_2021-2024_종합분석보고서.md": {
    summary: "2021-2024년 KAIST 대학원생 인권실태조사를 상담, 예방, 제도 개선 관점에서 정리한 종합 분석 보고서다.",
    tags: ["실태조사", "연구환경"]
  },
  "콘텐츠_수정/자료실/AI_기반_유지보수_가이드.md": {
    summary: "매뉴얼, 기관 연락처, CMCM 사업, 실태조사 보고서, 원규, GitHub Pages를 AI와 함께 업데이트하는 방법을 정리한 운영 가이드다.",
    tags: ["AI 활용", "GitHub"]
  }
};

const contactCategoryMetadata = {
  "긴급·안전": { id: "emergency", note: "현재 위험, 응급, 교내 안전상황" },
  "인권·상담·학생지원": { id: "human-rights", note: "인권침해, 심리상담, 학생지원, 장학·생활" },
  "학사·학적·국제": { id: "academic", note: "전과, 지도교수, 졸업, 국제학생, 전문연구요원" },
  "연구·인건비·보안·창업": { id: "research", note: "연구비, 학생연구자, 보안, 법무, 창업" },
  "외부기관": { id: "external", note: "경찰, 성폭력·디지털성범죄, 인권위, 법률·노동" }
};

function getType(relativePath) {
  if (relativePath.startsWith("콘텐츠_수정/실태조사_보고서/")) return "report";
  if (relativePath.startsWith("콘텐츠_수정/자료실/")) return "maintenance";
  if (relativePath.startsWith("콘텐츠_수정/사업_CMCM/")) return "business";
  if (/콘텐츠_수정\/10대_매뉴얼\/\d{2}_/.test(relativePath)) return "manual";
  return "reference";
}

function getOrderScore(relativePath, index) {
  const match = /\/(\d{2})_/.exec(relativePath);
  if (match) return Number(match[1]);
  if (relativePath.includes("공통_상담_매뉴얼")) return 70;
  if (relativePath.includes("공통_기관_연락처")) return 91;
  if (relativePath.startsWith("콘텐츠_수정/사업_CMCM/")) return 75;
  if (relativePath.startsWith("콘텐츠_수정/실태조사_보고서/")) return 80;
  if (relativePath.startsWith("콘텐츠_수정/자료실/")) return 81;
  return 100 + index;
}

function makeId(relativePath) {
  return relativePath
    .replace(/\.md$/i, "")
    .replace(/[\/\s]+/g, "_")
    .replace(/[^\p{L}\p{N}_-]+/gu, "");
}

function extractTitle(markdown, relativePath) {
  const match = /^#\s+(.+)$/m.exec(markdown);
  if (match) return match[1].trim();
  return path.basename(relativePath, ".md").replace(/_/g, " ");
}

function cleanMarkdown(value) {
  return String(value || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]+\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#+\s*/gm, "")
    .replace(/[#>*_`|~-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractSummary(markdown) {
  const paragraphs = markdown
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph && !paragraph.startsWith("#") && !paragraph.startsWith("|") && !paragraph.startsWith("```"));

  const summary = cleanMarkdown(paragraphs[0] || markdown).slice(0, 220);
  return summary || "요약 정보가 없습니다.";
}

function slugify(value) {
  const slug = String(value || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "section";
}

function extractSections(markdown) {
  const used = new Map();
  const sections = [];
  const regex = /^(#{2,4})\s+(.+)$/gm;
  let match;
  while ((match = regex.exec(markdown)) !== null) {
    const title = match[2].trim();
    const baseSlug = slugify(title);
    const count = used.get(baseSlug) || 0;
    used.set(baseSlug, count + 1);
    sections.push({
      depth: match[1].length,
      title,
      slug: count ? `${baseSlug}-${count + 1}` : baseSlug
    });
  }
  return sections;
}

function getManualTags(relativePath, title) {
  const manualTagSets = [
    [/01_/, ["연구실", "진로"]],
    [/02_/, ["지도교수", "전과"]],
    [/03_/, ["휴학", "자퇴", "제적"]],
    [/04_/, ["졸업", "취직"]],
    [/05_/, ["과도한 업무", "연구지원"]],
    [/06_/, ["인건비", "소득활동"]],
    [/07_/, ["성희롱", "성폭력", "성차별"]],
    [/08_/, ["폭언", "폭행"]],
    [/09_/, ["대외활동", "창업"]],
    [/10_/, ["대인관계", "기타"]]
  ];

  const found = manualTagSets.find(([pattern]) => pattern.test(relativePath));
  if (found) return found[1];

  return title
    .replace(/^\d+\.\s*/, "")
    .split(/\s*[-–]\s*|\s+/)
    .map((tag) => tag.trim())
    .filter(Boolean)
    .slice(0, 3);
}

function inferTags(markdown, relativePath, title) {
  if (documentMetadata[relativePath]?.tags) {
    return documentMetadata[relativePath].tags;
  }

  const type = getType(relativePath);
  if (type === "manual") return getManualTags(relativePath, title);

  const haystack = `${relativePath} ${title} ${extractSummary(markdown)}`;
  const tags = [];

  for (const [tag, words] of keywordTags) {
    if (words.some((word) => haystack.includes(word))) tags.push(tag);
  }

  if (type === "report") tags.unshift("연구환경 보고서");
  if (type === "maintenance") tags.unshift("유지보수 가이드");
  if (type === "business") tags.unshift("사업 아카이브");
  if (type === "reference") tags.unshift("공통 자료");

  return Array.from(new Set(tags));
}

function parseContactCell(value) {
  const link = /\[([^\]]+)\]\((https?:\/\/[^)]+)\)/.exec(value);
  return {
    text: value
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, "$1")
      .replace(/\s+/g, " ")
      .trim(),
    url: link?.[2] || ""
  };
}

function parseContactGroups(markdown) {
  const groups = [];
  let currentGroup = null;

  for (const line of markdown.split("\n")) {
    const heading = /^##\s+(.+)$/.exec(line.trim());
    if (heading) {
      const title = heading[1].trim();
      const metadata = contactCategoryMetadata[title];
      currentGroup = metadata ? { id: metadata.id, title, note: metadata.note, items: [] } : null;
      if (currentGroup) groups.push(currentGroup);
      continue;
    }

    if (!currentGroup || !line.trim().startsWith("|")) continue;

    const cells = line
      .trim()
      .split("|")
      .slice(1, -1)
      .map((cell) => cell.trim());

    if (cells.length < 4 || cells[0] === "기관" || cells.every((cell) => /^:?-{3,}:?$/.test(cell))) continue;

    const parsedCells = cells.map(parseContactCell);
    const url = parsedCells.find((cell) => cell.url)?.url || "";
    currentGroup.items.push({
      name: parsedCells[0].text,
      contact: parsedCells[1].text,
      situation: parsedCells[2].text,
      note: parsedCells[3].text,
      ...(url ? { url } : {})
    });
  }

  return groups;
}

const documents = sourceFiles.map((relativePath, index) => {
  const fullPath = path.join(workspaceRoot, relativePath);
  const content = fs.readFileSync(fullPath, "utf8");
  const title = extractTitle(content, relativePath);
  const metadata = documentMetadata[relativePath] || {};
  return {
    id: makeId(relativePath),
    path: relativePath,
    title,
    type: getType(relativePath),
    orderScore: getOrderScore(relativePath, index),
    summary: metadata.summary || extractSummary(content),
    tags: inferTags(content, relativePath, title),
    sections: extractSections(content),
    content
  };
});

const bundle = {
  generatedAt: new Date().toISOString(),
  sourceCount: documents.length,
  documents,
  contacts: parseContactGroups(documents.find((doc) => doc.id.includes("공통_기관_연락처"))?.content || "")
};

const script = `window.PORTAL_CONTENT = ${JSON.stringify(bundle, null, 2).replace(/<\/script/gi, "<\\/script")};\n`;
fs.writeFileSync(outputPath, script, "utf8");

console.log(`Generated ${documents.length} documents -> ${outputPath}`);
