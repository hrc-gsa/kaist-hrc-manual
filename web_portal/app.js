const contentBundle = window.PORTAL_CONTENT || { documents: [] };
const documents = contentBundle.documents || [];
const lawBundle = window.LAW_CONTENT || { laws: [] };
const laws = lawBundle.laws || [];

const state = {
  tab: "manuals",
  query: "",
  selectedId: null,
  selectedLawId: null,
  previousDocId: null,
  targetSectionSlug: "",
  contactCategory: "emergency",
  businessYear: "all",
  businessType: "all"
};

const byId = new Map(documents.map((doc) => [doc.id, doc]));
const byPath = new Map(documents.map((doc) => [doc.path, doc.id]));
const lawsById = new Map(laws.map((law) => [law.id, law]));
const lawsByTitleKey = new Map();

for (const law of laws) {
  for (const key of getLawTitleKeys(law.title)) {
    if (!lawsByTitleKey.has(key)) lawsByTitleKey.set(key, law);
  }
}

const manualDocs = documents
  .filter((doc) => doc.type === "manual")
  .sort((a, b) => a.orderScore - b.orderScore);

const commonDoc = documents.find((doc) => doc.id.includes("공통_상담_매뉴얼"));
const contactDoc = documents.find((doc) => doc.id.includes("공통_기관_연락처"));
const businessDoc = documents.find((doc) => doc.type === "business");
const resourceDocs = documents
  .filter((doc) => doc.type === "report" || doc.type === "maintenance")
  .sort((a, b) => a.orderScore - b.orderScore);
let businessRecords = [];

const elements = {
  searchInput: document.querySelector("#searchInput"),
  clearSearch: document.querySelector("#clearSearch"),
  manualsView: document.querySelector("#manualsView"),
  commonView: document.querySelector("#commonView"),
  contactsView: document.querySelector("#contactsView"),
  businessView: document.querySelector("#businessView"),
  resourcesView: document.querySelector("#resourcesView"),
  docView: document.querySelector("#docView"),
  lawView: document.querySelector("#lawView"),
  manualGrid: document.querySelector("#manualGrid"),
  manualCount: document.querySelector("#manualCount"),
  manualSearchHint: document.querySelector("#manualSearchHint"),
  commonContent: document.querySelector("#commonContent"),
  commonTocList: document.querySelector("#commonTocList"),
  contactCategoryRow: document.querySelector("#contactCategoryRow"),
  contactList: document.querySelector("#contactList"),
  businessStats: document.querySelector("#businessStats"),
  businessYearRow: document.querySelector("#businessYearRow"),
  businessTypeRow: document.querySelector("#businessTypeRow"),
  businessTimeline: document.querySelector("#businessTimeline"),
  resourceGrid: document.querySelector("#resourceGrid"),
  docMeta: document.querySelector("#docMeta"),
  docContent: document.querySelector("#docContent"),
  tocList: document.querySelector("#tocList"),
  sourceLink: document.querySelector("#sourceLink"),
  backToTab: document.querySelector("#backToTab"),
  backFromLaw: document.querySelector("#backFromLaw"),
  lawMeta: document.querySelector("#lawMeta"),
  lawContent: document.querySelector("#lawContent"),
  lawTocList: document.querySelector("#lawTocList"),
  lawLocalHtmlLink: document.querySelector("#lawLocalHtmlLink"),
  lawOfficialLink: document.querySelector("#lawOfficialLink"),
  mainWorkspace: document.querySelector("#mainWorkspace")
};

const searchPlaceholders = {
  manuals: "10대 매뉴얼에서 검색",
  common: "공통 상담 매뉴얼에서 검색",
  contacts: "기관 연락처에서 검색",
  business: "사업에서 검색",
  resources: "자료실에서 검색"
};

const contactGroups = contentBundle.contacts || [];

const businessTypeFilters = [
  { id: "all", label: "전체", keywords: [] },
  { id: "operation", label: "상담 운영", keywords: ["상담 운영", "운영", "상담 창구", "케어링", "기반 가치"] },
  { id: "cooperation", label: "인권윤리센터 협력", keywords: ["협력", "인권윤리센터", "유관부서"] },
  { id: "education", label: "상담 전문성 교육", keywords: ["전문성", "교육", "증진교육"] },
  { id: "hug", label: "HUG", keywords: ["HUG", "허그"] },
  { id: "award", label: "시상", keywords: ["우수윤리", "교수상", "선후배상", "시상"] },
  { id: "forum", label: "포럼·캠페인", keywords: ["포럼", "캠페인", "마니또", "공동체"] },
  { id: "system", label: "브랜딩·전산화", keywords: ["브랜딩", "전산화", "익명접수"] },
  { id: "renewal", label: "리뉴얼·접근성", keywords: ["리뉴얼", "접근성", "Open HRC"] }
];

businessRecords = parseBusinessRecords(businessDoc);

function normalize(value) {
  return String(value || "").toLowerCase().replace(/\s+/g, " ").trim();
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function lawKey(value) {
  return String(value || "")
    .replace(/\([^)]*\)/g, "")
    .replace(/\s+/g, "")
    .replace(/[ㆍ·.]/g, "")
    .toLowerCase()
    .trim();
}

function getLawTitleKeys(title) {
  const cleaned = String(title || "").replace(/\([^)]*\)/g, "").trim();
  const keys = new Set([lawKey(title), lawKey(cleaned)]);
  if (cleaned.startsWith("KAIST ")) keys.add(lawKey(cleaned.replace(/^KAIST\s+/, "KAIST")));
  if (cleaned.startsWith("KAIST") && !cleaned.startsWith("KAIST ")) {
    keys.add(lawKey(cleaned.replace(/^KAIST/, "KAIST ")));
  }
  return Array.from(keys).filter(Boolean);
}

function findLawByTitle(title) {
  return lawsByTitleKey.get(lawKey(title)) || null;
}

function slugify(value) {
  const slug = normalize(value)
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "section";
}

function typeLabel(type) {
  if (type === "manual") return "매뉴얼";
  if (type === "report") return "보고서";
  if (type === "maintenance") return "유지보수";
  if (type === "business") return "사업";
  return "공통 자료";
}

function uniqueTags(tags, limit = 4) {
  return Array.from(new Set(tags || [])).slice(0, limit);
}

function cleanMarkdown(value) {
  return String(value || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]+\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[#>*_`|~-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function highlight(value, query) {
  const text = escapeHtml(value);
  const words = normalize(query).split(" ").filter((word) => word.length >= 2).slice(0, 6);
  if (!words.length) return text;
  const pattern = new RegExp(`(${words.map(escapeRegExp).join("|")})`, "gi");
  return text.replace(pattern, "<mark>$1</mark>");
}

function scoreDocument(doc, query = state.query) {
  const normalizedQuery = normalize(query);
  if (!normalizedQuery) return 1000 - doc.orderScore;

  const title = normalize(doc.title);
  const summary = normalize(doc.summary);
  const tags = normalize((doc.tags || []).join(" "));
  const content = normalize(doc.content);
  const words = normalizedQuery.split(" ").filter(Boolean);
  let score = 0;

  for (const word of words) {
    if (title.includes(word)) score += 80;
    if (tags.includes(word)) score += 45;
    if (summary.includes(word)) score += 25;
    if (content.includes(word)) score += 8;
  }

  return score > 0 ? score + (100 - doc.orderScore) / 100 : -1;
}

function getSearchDocsForTab(tab = state.tab) {
  if (tab === "manuals") return manualDocs;
  if (tab === "common") return commonDoc ? [commonDoc] : [];
  if (tab === "contacts") return [];
  if (tab === "business") return businessDoc ? [businessDoc] : [];
  return resourceDocs;
}

function filterDocs(docs) {
  return docs
    .map((doc) => ({ doc, score: scoreDocument(doc) }))
    .filter((item) => item.score >= 0)
    .sort((a, b) => b.score - a.score || a.doc.orderScore - b.doc.orderScore)
    .map((item) => item.doc);
}

function getExcerpt(doc) {
  const query = normalize(state.query);
  if (!query) return doc.summary;
  const clean = cleanMarkdown(doc.content);
  const lower = clean.toLowerCase();
  const firstWord = query.split(" ").find((word) => lower.includes(word));
  if (!firstWord) return doc.summary;
  const index = Math.max(0, lower.indexOf(firstWord) - 70);
  const excerpt = clean.slice(index, index + 220);
  return `${index > 0 ? "..." : ""}${excerpt}${index + 220 < clean.length ? "..." : ""}`;
}

function findBestSection(doc, query = state.query) {
  const words = normalize(query).split(" ").filter((word) => word.length >= 2);
  if (!words.length || !doc.sections?.length) return null;

  const sectionRanges = getSectionRanges(doc);
  let best = null;

  for (const section of sectionRanges) {
    const title = normalize(section.title);
    const content = normalize(section.content);
    let score = 0;

    for (const word of words) {
      if (title.includes(word)) score += 70;
      if (content.includes(word)) score += 12;
    }

    if (score > 0 && (!best || score > best.score)) {
      best = { ...section, score };
    }
  }

  return best;
}

function getSectionRanges(doc) {
  const ranges = [];
  const regex = /^(#{2,4})\s+(.+)$/gm;
  let match;
  let sectionIndex = 0;

  while ((match = regex.exec(doc.content)) !== null) {
    const section = doc.sections[sectionIndex];
    if (section) {
      ranges.push({
        ...section,
        start: match.index,
        contentStart: regex.lastIndex
      });
    }
    sectionIndex += 1;
  }

  return ranges.map((section, index) => ({
    ...section,
    content: doc.content.slice(section.contentStart, ranges[index + 1]?.start || doc.content.length)
  }));
}

function parseBusinessRecords(doc) {
  if (!doc?.content) return [];

  const refs = new Map();
  const refPattern = /^\[([^\]]+)]:\s*<?([^>\n]+)>?/gm;
  let refMatch;
  while ((refMatch = refPattern.exec(doc.content)) !== null) {
    refs.set(refMatch[1], refMatch[2].trim());
  }

  const records = [];
  let currentYear = "";

  for (const line of doc.content.split("\n")) {
    const yearMatch = /^##\s+(\d{4})년/.exec(line.trim());
    if (yearMatch) {
      currentYear = yearMatch[1];
      continue;
    }

    const trimmed = line.trim();
    if (!currentYear || !trimmed.startsWith("|") || /^\|\s*-/.test(trimmed) || trimmed.includes("| 분기 |")) continue;

    const cells = splitTableRow(trimmed);
    if (cells.length < 4 || !/^\d분기$/.test(cells[0])) continue;

    const typeText = cells[1];
    const summary = cells[2];
    const links = parseBusinessLinks(cells[3], refs);
    const searchable = `${currentYear} ${cells[0]} ${typeText} ${summary} ${links.map((link) => displayBusinessLinkLabel(link.label)).join(" ")}`;
    const typeIds = businessTypeFilters
      .filter((filter) => filter.id !== "all" && filter.keywords.some((keyword) => normalize(searchable).includes(normalize(keyword))))
      .map((filter) => filter.id);
    const typeLabels = businessTypeFilters
      .filter((filter) => typeIds.includes(filter.id))
      .map((filter) => filter.label);

    records.push({
      id: `${currentYear}-${cells[0]}`,
      year: currentYear,
      quarter: cells[0],
      typeText,
      summary,
      links,
      typeIds,
      typeLabels,
      searchable
    });
  }

  return records;
}

function splitTableRow(row) {
  return row
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((cell) => cell.trim());
}

function parseBusinessLinks(value, refs) {
  const links = [];
  const pattern = /\[([^\]]+)]\[([^\]]+)]/g;
  let match;
  while ((match = pattern.exec(value)) !== null) {
    const url = refs.get(match[2]);
    links.push({
      label: match[1],
      ref: match[2],
      url: url || ""
    });
  }
  return links;
}

function displayBusinessLinkLabel(label) {
  return String(label || "").replace(/^\d+\s+/, "").trim();
}

function safeDecodeUrl(value) {
  try {
    return decodeURIComponent(value || "");
  } catch {
    return value || "";
  }
}

function businessLinkKind(link) {
  const haystack = normalize(`${displayBusinessLinkLabel(link.label)} ${safeDecodeUrl(link.url)}`);
  if (haystack.includes("계획") || haystack.includes("의결안건") || haystack.includes("인준")) return "plan";
  if (haystack.includes("보고") || haystack.includes("보고안건")) return "report";
  return "reference";
}

function getActiveBusinessTypeFilter() {
  return businessTypeFilters.find((item) => item.id === state.businessType) || businessTypeFilters[0];
}

function businessLinkMatchesType(link, filter = getActiveBusinessTypeFilter()) {
  if (!filter || filter.id === "all") return true;
  const haystack = normalize(`${displayBusinessLinkLabel(link.label)} ${link.url || ""}`);
  return filter.keywords.some((keyword) => haystack.includes(normalize(keyword)));
}

function getVisibleBusinessLinks(record) {
  if (state.businessType === "all") return record.links;
  return record.links.filter((link) => businessLinkMatchesType(link));
}

function manualNumber(doc) {
  const match = /\/(\d{2})_/.exec(doc.path);
  return match ? match[1] : "";
}

function renderManuals() {
  const list = filterDocs(manualDocs);
  elements.manualCount.textContent = `${list.length}/10`;
  elements.manualSearchHint.textContent = state.query
    ? `"${state.query}" 검색 결과`
    : "전체 10개 매뉴얼";

  if (!list.length) {
    elements.manualGrid.innerHTML = `<div class="empty-state">10대 매뉴얼 안에서 검색 결과가 없습니다. 검색어를 더 넓게 바꿔보세요.</div>`;
    return;
  }

  elements.manualGrid.innerHTML = list.map((doc) => renderDocCard(doc, {
    className: "manual-card",
    number: manualNumber(doc),
    query: state.query
  })).join("");
  bindDocButtons(elements.manualGrid);
}

function renderCommonManual() {
  if (!commonDoc) {
    elements.commonContent.innerHTML = `<div class="empty-state">공통 상담 매뉴얼을 찾지 못했습니다.</div>`;
    elements.commonTocList.innerHTML = "";
    return;
  }

  elements.commonContent.innerHTML = markdownToHtml(commonDoc.content, commonDoc);
  highlightMatchesInElement(elements.commonContent);
  renderToc(commonDoc, elements.commonTocList, elements.commonContent);
}

function renderContacts() {
  renderContactCategories();

  const query = normalize(state.query);
  if (query) {
    const matchingGroups = contactGroups
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => contactMatches(group, item, query))
      }))
      .filter((group) => group.items.length > 0);

    elements.contactList.innerHTML = matchingGroups.length
      ? matchingGroups.map((group) => renderContactGroup(group, true)).join("")
      : `<div class="empty-state">기관 연락처에서 검색 결과가 없습니다. 검색어를 더 넓게 바꿔보세요.</div>`;
    return;
  }

  const selectedGroup = contactGroups.find((group) => group.id === state.contactCategory) || contactGroups[0];
  state.contactCategory = selectedGroup.id;
  elements.contactList.innerHTML = renderContactGroup(selectedGroup, false);
}

function renderBusiness() {
  if (!businessDoc || !businessRecords.length) {
    elements.businessStats.innerHTML = "";
    elements.businessYearRow.innerHTML = "";
    elements.businessTypeRow.innerHTML = "";
    elements.businessTimeline.innerHTML = `<div class="empty-state">사업 자료를 찾지 못했습니다.</div>`;
    return;
  }

  renderBusinessFilters();
  const filtered = filterBusinessRecords();
  renderBusinessStats(filtered);

  if (!filtered.length) {
    elements.businessTimeline.innerHTML = `<div class="empty-state">사업 검색 결과가 없습니다. 연도, 유형, 검색어를 넓혀보세요.</div>`;
    return;
  }

  const grouped = groupByYear(filtered);
  elements.businessTimeline.innerHTML = Object.entries(grouped)
    .sort(([a], [b]) => Number(b) - Number(a))
    .map(([year, records]) => `
      <section class="business-year-block">
        <div class="business-year-heading">
          <h3>${escapeHtml(year)}년</h3>
          <span>${records.length}개 분기</span>
        </div>
        <div class="business-card-grid">
          ${records.map((record) => renderBusinessCard(record)).join("")}
        </div>
      </section>
    `).join("");
}

function renderBusinessFilters() {
  const years = Array.from(new Set(businessRecords.map((record) => record.year))).sort();
  const yearButtons = [{ id: "all", label: "전체" }, ...years.map((year) => ({ id: year, label: `${year}년` }))];

  elements.businessYearRow.innerHTML = yearButtons.map((item) => `
    <button class="filter-button ${state.businessYear === item.id ? "is-active" : ""}" type="button" data-business-year="${escapeHtml(item.id)}">
      ${escapeHtml(item.label)}
    </button>
  `).join("");

  elements.businessTypeRow.innerHTML = businessTypeFilters.map((item) => `
    <button class="filter-button ${state.businessType === item.id ? "is-active" : ""}" type="button" data-business-type="${escapeHtml(item.id)}">
      ${escapeHtml(item.label)}
    </button>
  `).join("");

  elements.businessYearRow.querySelectorAll("[data-business-year]").forEach((button) => {
    button.addEventListener("click", () => {
      state.businessYear = button.dataset.businessYear || "all";
      updateHash();
      render();
    });
  });

  elements.businessTypeRow.querySelectorAll("[data-business-type]").forEach((button) => {
    button.addEventListener("click", () => {
      state.businessType = button.dataset.businessType || "all";
      updateHash();
      render();
    });
  });
}

function filterBusinessRecords() {
  const query = normalize(state.query);
  return businessRecords.filter((record) => {
    const yearMatches = state.businessYear === "all" || record.year === state.businessYear;
    const typeMatches = state.businessType === "all" || record.typeIds.includes(state.businessType);
    const queryMatches = !query || normalize(record.searchable).includes(query);
    return yearMatches && typeMatches && queryMatches;
  });
}

function renderBusinessStats(filtered) {
  const totalLinks = filtered.reduce((sum, record) => sum + getVisibleBusinessLinks(record).length, 0);
  const years = Array.from(new Set(filtered.map((record) => record.year))).length;
  const activeType = getActiveBusinessTypeFilter().label || "전체";
  elements.businessStats.innerHTML = `
    <div class="stat-card">
      <span>표시 분기</span>
      <strong>${filtered.length}</strong>
    </div>
    <div class="stat-card">
      <span>연도 범위</span>
      <strong>${years}</strong>
    </div>
    <div class="stat-card">
      <span>CMCM 원문</span>
      <strong>${totalLinks}</strong>
    </div>
    <div class="stat-card">
      <span>유형</span>
      <strong>${escapeHtml(activeType)}</strong>
    </div>
  `;
}

function groupByYear(records) {
  return records.reduce((groups, record) => {
    if (!groups[record.year]) groups[record.year] = [];
    groups[record.year].push(record);
    return groups;
  }, {});
}

function renderBusinessCard(record) {
  const activeType = getActiveBusinessTypeFilter();
  const visibleTypeLabels = activeType.id === "all"
    ? (record.typeLabels.length ? record.typeLabels : record.typeText.split(/\s*,\s*/).filter(Boolean))
    : [activeType.label];
  const tags = visibleTypeLabels
    .slice(0, 5)
    .map((tag) => `<span class="tag">${highlight(tag, state.query)}</span>`)
    .join("");
  const visibleLinks = getVisibleBusinessLinks(record);
  const typeLine = activeType.id === "all" ? record.typeText : activeType.label;
  const links = visibleLinks.length
    ? visibleLinks.map((link) => `
      <a class="business-link business-link-${businessLinkKind(link)}" href="${escapeHtml(link.url || "#")}" target="_blank" rel="noreferrer" title="CMCM 참조 ${escapeHtml(link.ref)}">
        ${highlight(displayBusinessLinkLabel(link.label), state.query)}
      </a>
    `).join("")
    : `<span class="muted-text">해당 유형 원문 링크 없음</span>`;

  return `
    <article class="business-card">
      <div class="business-card-head">
        <span class="doc-number">${escapeHtml(record.quarter.replace("분기", "Q"))}</span>
        <div>
          <strong>${highlight(`${record.year}년 ${record.quarter}`, state.query)}</strong>
          <p>${highlight(typeLine, state.query)}</p>
        </div>
      </div>
      <p class="business-summary">${highlight(record.summary, state.query)}</p>
      <div class="tag-row">${tags}</div>
      <div class="business-link-row">${links}</div>
    </article>
  `;
}

function renderContactCategories() {
  elements.contactCategoryRow.innerHTML = contactGroups.map((group) => `
    <button class="contact-category-button ${state.contactCategory === group.id ? "is-active" : ""}" type="button" data-contact-category="${escapeHtml(group.id)}">
      <strong>${escapeHtml(group.title)}</strong>
      <span>${escapeHtml(group.items.length)}개</span>
    </button>
  `).join("");

  elements.contactCategoryRow.querySelectorAll("[data-contact-category]").forEach((button) => {
    button.addEventListener("click", () => {
      state.contactCategory = button.dataset.contactCategory || contactGroups[0].id;
      state.query = "";
      updateHash();
      render();
    });
  });
}

function contactMatches(group, item, query) {
  return normalize(`${group.title} ${group.note} ${item.name} ${item.contact} ${item.situation} ${item.note} ${item.url || ""}`).includes(query);
}

function renderContactGroup(group, showHeading) {
  const heading = showHeading ? `
    <div class="contact-group-heading">
      <h3>${escapeHtml(group.title)}</h3>
      <span>${escapeHtml(group.note)}</span>
    </div>
  ` : "";

  return `
    <section class="contact-group-block">
      ${heading}
      <div class="contact-card-grid">
        ${group.items.map((item) => renderContactCard(group, item)).join("")}
      </div>
    </section>
  `;
}

function renderContactCard(group, item) {
  const phoneRows = parseContactParts(item.contact).map((part) => `
    <div class="phone-row">
      <dt>${highlight(part.label, state.query)}</dt>
      <dd>${highlight(part.number, state.query)}</dd>
    </div>
  `).join("");
  const link = item.url
    ? `<a class="homepage-link" href="${escapeHtml(item.url)}" target="_blank" rel="noreferrer">홈페이지</a>`
    : "";

  return `
    <article class="contact-card">
      <span class="tag">${escapeHtml(group.title)}</span>
      <strong>${highlight(item.name, state.query)}</strong>
      <dl class="phone-list">${phoneRows}</dl>
      <dl class="contact-detail">
        <div>
          <dt>연결 상황</dt>
          <dd>${highlight(item.situation, state.query)}</dd>
        </div>
        <div>
          <dt>비고</dt>
          <dd>${highlight(item.note, state.query)}</dd>
        </div>
      </dl>
      ${link}
    </article>
  `;
}

function parseContactParts(contact) {
  const value = String(contact || "").trim();
  if (!value) return [{ label: "확인", number: "-" }];

  const pieces = value.split(/\s*,\s*/).map((piece) => piece.trim()).filter(Boolean);
  return pieces.map((piece) => {
    const emailMatch = piece.match(/^(?:이메일\s*)?([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})$/i);
    if (emailMatch) {
      return { label: "이메일", number: emailMatch[1] };
    }

    if (!/\d/.test(piece)) {
      return { label: "확인", number: piece };
    }

    const phoneMatch = piece.match(/^(.*?)(?:\s+)?((?:\d{2,4}(?:-\d{3,4}){1,2})|(?:\d{2,4}(?:[~·/]\d{1,4})*))$/);
    if (!phoneMatch) {
      return { label: "번호", number: piece };
    }

    const label = phoneMatch[1].trim() || "대표번호";
    return { label, number: phoneMatch[2].trim() };
  });
}

function renderResources() {
  const docs = filterDocs(resourceDocs);
  elements.resourceGrid.innerHTML = docs.length
    ? docs.map((doc) => renderDocCard(doc, { className: "resource-card", query: state.query })).join("")
    : `<div class="empty-state">자료실에서 검색 결과가 없습니다.</div>`;
  bindDocButtons(elements.resourceGrid);
}

function renderSearchStrip(docs) {
  const list = filterDocs(docs);
  if (!state.query) return "";
  return `
    <div class="search-strip">
      <strong>검색 결과 ${list.length}개</strong>
      <span>${escapeHtml(state.query)}</span>
    </div>
  `;
}

function renderDocCard(doc, options = {}) {
  const title = getDisplayTitle(doc);
  const tags = uniqueTags(doc.tags).map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join("");
  const typeBadge = doc.type === "manual" ? "" : `<span class="tag">${escapeHtml(typeLabel(doc.type))}</span>`;
  const number = options.number ? `<span class="doc-number">${escapeHtml(options.number)}</span>` : "";
  const matchedSection = findBestSection(doc, options.query || "");
  const sectionAttribute = matchedSection ? ` data-section-slug="${escapeHtml(matchedSection.slug)}"` : "";
  const sectionHint = matchedSection
    ? `<span class="section-hit">관련 위치: ${highlight(matchedSection.title, options.query || "")}</span>`
    : "";
  return `
    <button class="${escapeHtml(options.className || "doc-card")}" type="button" data-doc-id="${escapeHtml(doc.id)}"${sectionAttribute}>
      ${number}
      <span class="doc-card-body">
        <strong>${highlight(title, options.query || "")}</strong>
        ${sectionHint}
        <span>${highlight(getExcerpt(doc), options.query || "")}</span>
        <span class="tag-row">
          ${typeBadge}
          ${tags}
        </span>
      </span>
    </button>
  `;
}

function getDisplayTitle(doc) {
  if (doc.id === contactDoc?.id) return "기관 연락처 - 원문 Markdown";
  return doc.title;
}

function bindDocButtons(scope) {
  scope.querySelectorAll("[data-doc-id]").forEach((button) => {
    button.addEventListener("click", () => openDocument(button.dataset.docId, button.dataset.sectionSlug || ""));
  });
}

function renderDocument(doc) {
  hideAllViews();
  elements.docView.hidden = false;

  const tags = uniqueTags(doc.tags, 8).map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join("");
  const typeBadge = doc.type === "manual" ? "" : `<span class="tag">${escapeHtml(typeLabel(doc.type))}</span>`;
  elements.docMeta.innerHTML = `
    <h2>${escapeHtml(doc.title)}</h2>
    <p>${escapeHtml(doc.summary)}</p>
    <div class="tag-row">${typeBadge}${tags}</div>
  `;

  elements.sourceLink.href = new URL(`../${doc.path}`, window.location.href).href;
  elements.docContent.innerHTML = markdownToHtml(doc.content, doc);
  highlightDocumentMatches();
  renderToc(doc);
  queueTargetSectionScroll();
}

function renderToc(doc, tocElement = elements.tocList, contentElement = elements.docContent) {
  const toc = doc.sections.slice(0, 24).map((section) => `
    <a class="toc-depth-${section.depth}" href="#" data-section-slug="${escapeHtml(section.slug)}">${escapeHtml(section.title)}</a>
  `).join("");

  tocElement.innerHTML = toc || `<p class="empty-state">목차를 찾지 못했습니다.</p>`;
  tocElement.querySelectorAll("[data-section-slug]").forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      const target = Array.from(contentElement.querySelectorAll("[id]"))
        .find((element) => element.id === link.dataset.sectionSlug);
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });
}

function renderLaw(law) {
  hideAllViews();
  elements.lawView.hidden = false;

  elements.lawMeta.innerHTML = `
    <div class="meta-row">
      <span class="tag">KAIST 원규</span>
      ${law.department ? `<span class="tag">${escapeHtml(law.department)}</span>` : ""}
      ${law.latestHistoryText ? `<span class="tag">${escapeHtml(law.latestHistoryText)}</span>` : ""}
    </div>
    <h2>${escapeHtml(law.title)}</h2>
    <p>${escapeHtml(law.categoryPath || "분류 정보 없음")}</p>
  `;

  elements.lawOfficialLink.href = law.detailUrl || "#";
  elements.lawOfficialLink.hidden = !law.detailUrl;
  elements.lawLocalHtmlLink.href = law.htmlFile ? new URL(`../${law.htmlFile}`, window.location.href).href : "#";
  elements.lawLocalHtmlLink.hidden = !law.htmlFile;

  elements.lawContent.innerHTML = renderLawText(law);
  highlightMatchesInElement(elements.lawContent);
  renderLawToc();
}

function renderLawText(law) {
  const lines = String(law.contentText || "")
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  return lines.map((line, index) => {
    if (index === 0 && lawKey(line) === lawKey(law.title)) return "";
    if (/^소관부서\s*:/.test(line)) return "";

    if (/^연\s*혁$/.test(line)) {
      return `<h2 id="${escapeHtml(slugify(line))}">${escapeHtml(line)}</h2>`;
    }

    if (/^부\s*칙/.test(line)) {
      const slug = slugify(line);
      return `<h2 id="${escapeHtml(slug)}">${escapeHtml(line)}</h2>`;
    }

    if (/^제\d+장/.test(line)) {
      const slug = slugify(line);
      return `<h2 id="${escapeHtml(slug)}">${escapeHtml(line)}</h2>`;
    }

    if (/^제\d+조(?:의\d+)?\s*\(/.test(line)) {
      const slug = slugify(line);
      return `<h3 id="${escapeHtml(slug)}">${escapeHtml(line)}</h3>`;
    }

    return `<p>${escapeHtml(line)}</p>`;
  }).join("");
}

function renderLawToc() {
  const headings = Array.from(elements.lawContent.querySelectorAll("h2, h3")).slice(0, 80);
  elements.lawTocList.innerHTML = headings.length
    ? headings.map((heading) => `
      <a class="toc-depth-${heading.tagName === "H3" ? 3 : 2}" href="#" data-law-section="${escapeHtml(heading.id)}">${escapeHtml(heading.innerText)}</a>
    `).join("")
    : `<p class="empty-state">목차를 찾지 못했습니다.</p>`;

  elements.lawTocList.querySelectorAll("[data-law-section]").forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      const target = document.getElementById(link.dataset.lawSection);
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });
}

function queueTargetSectionScroll() {
  const slug = state.targetSectionSlug;
  if (!slug) return;

  const scrollToTarget = () => {
    const target = document.getElementById(slug);
    if (target) {
      target.scrollIntoView({ behavior: "auto", block: "start" });
    }
  };

  window.requestAnimationFrame(scrollToTarget);
  window.setTimeout(scrollToTarget, 120);
}

function highlightDocumentMatches() {
  highlightMatchesInElement(elements.docContent);
}

function highlightMatchesInElement(container) {
  const words = normalize(state.query).split(" ").filter((word) => word.length >= 2).slice(0, 8);
  if (!words.length) return;

  const pattern = new RegExp(`(${words.map(escapeRegExp).join("|")})`, "gi");
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  const nodes = [];

  while (walker.nextNode()) {
    const node = walker.currentNode;
    const parent = node.parentElement;
    if (!parent || ["SCRIPT", "STYLE", "CODE", "PRE", "MARK"].includes(parent.tagName)) continue;
    if (pattern.test(node.nodeValue || "")) nodes.push(node);
    pattern.lastIndex = 0;
  }

  for (const node of nodes) {
    const fragment = document.createDocumentFragment();
    const parts = String(node.nodeValue || "").split(pattern);

    for (const part of parts) {
      if (!part) continue;
      if (pattern.test(part)) {
        const mark = document.createElement("mark");
        mark.className = "search-mark";
        mark.textContent = part;
        fragment.appendChild(mark);
      } else {
        fragment.appendChild(document.createTextNode(part));
      }
      pattern.lastIndex = 0;
    }

    node.parentNode.replaceChild(fragment, node);
  }
}

function hideAllViews() {
  elements.manualsView.hidden = true;
  elements.commonView.hidden = true;
  elements.contactsView.hidden = true;
  elements.businessView.hidden = true;
  elements.resourcesView.hidden = true;
  elements.docView.hidden = true;
  elements.lawView.hidden = true;
}

function renderActiveTab() {
  hideAllViews();

  if (state.tab === "contacts") {
    elements.contactsView.hidden = false;
    renderContacts();
  } else if (state.tab === "common") {
    elements.commonView.hidden = false;
    renderCommonManual();
  } else if (state.tab === "business") {
    elements.businessView.hidden = false;
    renderBusiness();
  } else if (state.tab === "resources") {
    elements.resourcesView.hidden = false;
    renderResources();
  } else {
    elements.manualsView.hidden = false;
    renderManuals();
  }
}

function renderTabs() {
  document.querySelectorAll(".tab-button").forEach((button) => {
    const isActive = button.dataset.tab === state.tab;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-selected", String(isActive));
  });
}

function render() {
  if (state.selectedId === businessDoc?.id) {
    state.tab = "business";
    state.selectedId = null;
    state.selectedLawId = null;
    state.targetSectionSlug = "";
    updateHash();
  }

  if (state.selectedId === commonDoc?.id) {
    state.tab = "common";
    state.selectedId = null;
    state.selectedLawId = null;
    state.targetSectionSlug = "";
    updateHash();
  }

  if (state.selectedId === contactDoc?.id) {
    state.tab = "contacts";
    state.selectedId = null;
    state.selectedLawId = null;
    state.targetSectionSlug = "";
    updateHash();
  }

  elements.searchInput.value = state.query;
  elements.searchInput.placeholder = searchPlaceholders[state.tab] || searchPlaceholders.manuals;
  renderTabs();

  if (state.selectedId && byId.has(state.selectedId)) {
    renderDocument(byId.get(state.selectedId));
  } else if (state.selectedLawId && lawsById.has(state.selectedLawId)) {
    renderLaw(lawsById.get(state.selectedLawId));
  } else {
    state.selectedId = null;
    state.selectedLawId = null;
    renderActiveTab();
  }
}

function openDocument(id, sectionSlug = "") {
  if (!byId.has(id)) return;
  state.selectedId = id;
  state.selectedLawId = null;
  state.targetSectionSlug = sectionSlug;
  updateHash();
  render();
  elements.mainWorkspace.focus({ preventScroll: true });
  if (!state.targetSectionSlug) {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

function switchTab(tab, options = {}) {
  state.tab = ["manuals", "common", "contacts", "business", "resources"].includes(tab) ? tab : "manuals";
  state.selectedId = null;
  state.selectedLawId = null;
  state.targetSectionSlug = "";
  if (!options.keepQuery) state.query = "";
  updateHash();
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function updateHash() {
  if (state.selectedLawId) {
    const params = new URLSearchParams();
    if (state.previousDocId) params.set("from", state.previousDocId);
    if (state.query) params.set("q", state.query);
    const suffix = params.toString() ? `?${params}` : "";
    history.replaceState(null, "", `#/law/${encodeURIComponent(state.selectedLawId)}${suffix}`);
    return;
  }

  if (state.selectedId) {
    const params = new URLSearchParams();
    if (state.targetSectionSlug) params.set("section", state.targetSectionSlug);
    if (state.query) params.set("q", state.query);
    const suffix = params.toString() ? `?${params}` : "";
    history.replaceState(null, "", `#/doc/${encodeURIComponent(state.selectedId)}${suffix}`);
    return;
  }

  const params = new URLSearchParams();
  if (state.query) params.set("q", state.query);
  if (state.tab === "business") {
    if (state.businessYear !== "all") params.set("year", state.businessYear);
    if (state.businessType !== "all") params.set("type", state.businessType);
  }
  const suffix = params.toString() ? `?${params}` : "";
  history.replaceState(null, "", `#/${state.tab}${suffix}`);
}

function readHash() {
  const hash = decodeURIComponent(location.hash || "#/manuals");
  const lawMatch = /^#\/law\/([^?]+)/.exec(hash);
  if (lawMatch) {
    state.selectedLawId = lawMatch[1];
    state.selectedId = null;
    state.targetSectionSlug = "";
    state.previousDocId = null;
    state.query = "";
    const queryIndex = hash.indexOf("?");
    if (queryIndex >= 0) {
      const params = new URLSearchParams(hash.slice(queryIndex + 1));
      state.previousDocId = params.get("from") || null;
      state.query = params.get("q") || "";
    }
    return;
  }

  const docMatch = /^#\/doc\/([^?]+)/.exec(hash);
  if (docMatch) {
    state.selectedId = docMatch[1];
    state.selectedLawId = null;
    state.targetSectionSlug = "";
    state.query = "";
    const queryIndex = hash.indexOf("?");
    if (queryIndex >= 0) {
      const params = new URLSearchParams(hash.slice(queryIndex + 1));
      state.targetSectionSlug = params.get("section") || "";
      state.query = params.get("q") || "";
    }
    return;
  }

  state.selectedId = null;
  state.selectedLawId = null;
  state.targetSectionSlug = "";
  state.query = "";
  state.businessYear = "all";
  state.businessType = "all";
  const pathMatch = /^#\/([^?]+)/.exec(hash);
  state.tab = pathMatch ? pathMatch[1] : "manuals";
  if (!["manuals", "common", "contacts", "business", "resources"].includes(state.tab)) {
    state.tab = "manuals";
  }

  const queryIndex = hash.indexOf("?");
  if (queryIndex >= 0) {
    const params = new URLSearchParams(hash.slice(queryIndex + 1));
    state.query = params.get("q") || "";
    state.businessYear = params.get("year") || "all";
    state.businessType = params.get("type") || "all";
  }
}

function attachEvents() {
  elements.searchInput.addEventListener("input", () => {
    state.query = elements.searchInput.value;
    state.selectedId = null;
    state.selectedLawId = null;
    state.targetSectionSlug = "";
    updateHash();
    render();
  });

  elements.clearSearch.addEventListener("click", () => {
    state.query = "";
    state.selectedId = null;
    state.selectedLawId = null;
    state.targetSectionSlug = "";
    updateHash();
    render();
    elements.searchInput.focus();
  });

  document.querySelectorAll(".tab-button").forEach((button) => {
    button.addEventListener("click", () => switchTab(button.dataset.tab || "manuals"));
  });

  document.querySelectorAll("[data-open-tab]").forEach((button) => {
    button.addEventListener("click", () => switchTab(button.dataset.openTab || "manuals"));
  });

  document.querySelectorAll("[data-open-doc]").forEach((button) => {
    button.addEventListener("click", () => {
      const doc = documents.find((candidate) => candidate.id.includes(button.dataset.openDoc));
      if (doc) openDocument(doc.id, "");
    });
  });

  elements.backToTab.addEventListener("click", () => {
    state.selectedId = null;
    state.targetSectionSlug = "";
    updateHash();
    render();
  });

  elements.backFromLaw.addEventListener("click", () => {
    const previousDoc = state.previousDocId && byId.has(state.previousDocId)
      ? state.previousDocId
      : null;
    state.selectedLawId = null;
    if (previousDoc) {
      state.selectedId = previousDoc;
      updateHash();
      render();
      return;
    }
    switchTab(state.tab || "manuals", { keepQuery: true });
  });

  window.addEventListener("hashchange", () => {
    readHash();
    render();
  });
}

function formatInline(value, doc) {
  const placeholders = [];
  let text = escapeHtml(value);
  text = text.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  text = text.replace(/`([^`]+)`/g, (_, label) => {
    const law = findLawByTitle(label);
    const html = law ? renderLawInlineLink(label, law, doc) : `<code>${label}</code>`;
    const token = `%%INLINE_PLACEHOLDER_${placeholders.length}%%`;
    placeholders.push(html);
    return token;
  });
  text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, href) => {
    const rawHref = href.replace(/&amp;/g, "&");
    const portalId = resolveDocumentLink(doc.path, rawHref);
    if (portalId === contactDoc?.id) return `<a href="#/contacts">기관 연락처</a>`;
    if (portalId) return `<a href="#/doc/${encodeURIComponent(portalId)}">${label}</a>`;
    if (/^https?:\/\//i.test(rawHref)) {
      return `<a href="${escapeHtml(rawHref)}" target="_blank" rel="noreferrer">${label}</a>`;
    }
    return `<span>${label}</span>`;
  });
  text = linkPlainLawTitles(text, doc);
  text = text.replace(/%%INLINE_PLACEHOLDER_(\d+)%%/g, (_, index) => placeholders[Number(index)] || "");
  return text;
}

function renderLawInlineLink(label, law, sourceDoc) {
  const params = new URLSearchParams();
  if (sourceDoc?.id) params.set("from", sourceDoc.id);
  if (state.query) params.set("q", state.query);
  const suffix = params.toString() ? `?${params}` : "";
  return `<a class="law-inline-link" href="#/law/${encodeURIComponent(law.id)}${suffix}" data-law-id="${escapeHtml(law.id)}">${escapeHtml(label)}</a>`;
}

function linkPlainLawTitles(html, doc) {
  const lawTitles = laws
    .map((law) => law.title)
    .filter((title) => title.length >= 4)
    .sort((a, b) => b.length - a.length)
    .slice(0, 340);

  let linked = html;
  for (const title of lawTitles) {
    if (!linked.includes(escapeHtml(title))) continue;
    const law = findLawByTitle(title);
    if (!law) continue;
    const escapedTitle = escapeHtml(title);
    const replacement = renderLawInlineLink(title, law, doc);
    linked = linked.replaceAll(escapedTitle, replacement);
  }
  return linked;
}

function resolveDocumentLink(currentPath, href) {
  const cleanHref = href.split("#")[0];
  if (!cleanHref || cleanHref.startsWith("http")) return null;
  const base = currentPath.split("/").slice(0, -1);
  const parts = `${base.join("/")}/${cleanHref}`.split("/");
  const resolved = [];
  for (const part of parts) {
    if (!part || part === ".") continue;
    if (part === "..") resolved.pop();
    else resolved.push(part);
  }
  return byPath.get(resolved.join("/")) || null;
}

function markdownToHtml(markdown, doc) {
  const lines = String(markdown || "").replace(/\r\n/g, "\n").split("\n");
  const html = [];
  const usedSlugs = new Map();
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    const trimmed = line.trim();

    if (!trimmed) {
      index += 1;
      continue;
    }

    if (trimmed.startsWith("```")) {
      const code = [];
      index += 1;
      while (index < lines.length && !lines[index].trim().startsWith("```")) {
        code.push(lines[index]);
        index += 1;
      }
      index += 1;
      html.push(`<pre><code>${escapeHtml(code.join("\n"))}</code></pre>`);
      continue;
    }

    const heading = /^(#{1,4})\s+(.+)$/.exec(line);
    if (heading) {
      const depth = heading[1].length;
      const title = heading[2].trim();
      if (!(depth === 1 && cleanMarkdown(title) === cleanMarkdown(doc.title))) {
        const baseSlug = slugify(title);
        const count = usedSlugs.get(baseSlug) || 0;
        usedSlugs.set(baseSlug, count + 1);
        const slug = count ? `${baseSlug}-${count + 1}` : baseSlug;
        html.push(`<h${depth} id="${escapeHtml(slug)}">${formatInline(title, doc)}</h${depth}>`);
      }
      index += 1;
      continue;
    }

    if (isTableStart(lines, index)) {
      const tableLines = [];
      while (index < lines.length && lines[index].trim().startsWith("|")) {
        tableLines.push(lines[index]);
        index += 1;
      }
      html.push(renderTable(tableLines, doc));
      continue;
    }

    if (trimmed.startsWith(">")) {
      const quote = [];
      while (index < lines.length && lines[index].trim().startsWith(">")) {
        quote.push(lines[index].replace(/^>\s?/, ""));
        index += 1;
      }
      html.push(`<blockquote>${quote.map((item) => `<p>${formatInline(item, doc)}</p>`).join("")}</blockquote>`);
      continue;
    }

    if (/^\s*[-*]\s+/.test(line)) {
      const items = [];
      while (index < lines.length && /^\s*[-*]\s+/.test(lines[index])) {
        items.push(lines[index].replace(/^\s*[-*]\s+/, ""));
        index += 1;
      }
      html.push(`<ul>${items.map((item) => `<li>${formatInline(item, doc)}</li>`).join("")}</ul>`);
      continue;
    }

    if (/^\s*\d+\.\s+/.test(line)) {
      const items = [];
      while (index < lines.length && /^\s*\d+\.\s+/.test(lines[index])) {
        items.push(lines[index].replace(/^\s*\d+\.\s+/, ""));
        index += 1;
      }
      html.push(`<ol>${items.map((item) => `<li>${formatInline(item, doc)}</li>`).join("")}</ol>`);
      continue;
    }

    const paragraph = [];
    while (index < lines.length && lines[index].trim() && !isBlockStart(lines, index)) {
      paragraph.push(lines[index].trim());
      index += 1;
    }
    html.push(`<p>${formatInline(paragraph.join(" "), doc)}</p>`);
  }

  return html.join("\n");
}

function isBlockStart(lines, index) {
  const line = lines[index] || "";
  return /^(#{1,4})\s+/.test(line)
    || line.trim().startsWith("```")
    || line.trim().startsWith(">")
    || /^\s*[-*]\s+/.test(line)
    || /^\s*\d+\.\s+/.test(line)
    || isTableStart(lines, index);
}

function isTableStart(lines, index) {
  const current = (lines[index] || "").trim();
  const next = (lines[index + 1] || "").trim();
  return current.startsWith("|")
    && next.startsWith("|")
    && /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$/.test(next);
}

function renderTable(tableLines, doc) {
  const rows = tableLines.map((row) => row.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim()));
  const header = rows[0] || [];
  const body = rows.slice(2);
  return `
    <div class="table-scroll">
      <table>
        <thead><tr>${header.map((cell) => `<th>${formatInline(cell, doc)}</th>`).join("")}</tr></thead>
        <tbody>
          ${body.map((row) => `<tr>${row.map((cell) => `<td>${formatInline(cell, doc)}</td>`).join("")}</tr>`).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function init() {
  readHash();
  attachEvents();
  render();
}

init();
