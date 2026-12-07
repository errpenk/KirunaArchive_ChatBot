import { BLOCKED_WEB_DOMAINS } from "./config.js";
import { tokenize } from "../public/js/archive-search.js";
const KIRUNA_CONTEXT_TOKENS = new Set([
  "kiruna",
  "kirunavaara",
  "lkab",
  "norrbotten",
  "sweden",
  "swedish",
  "sverige",
  "swiden",
  "sami",
  "sapmi",
  "geijer"
]);
const KIRUNA_TOPIC_REGEX = /\b(kiruna|kirunavaara|lkab|norrbotten|geijer)\b/i;
const SWEDEN_CONTEXT_REGEX = /\b(sweden|swedish|sverige|swiden|sami|sapmi)\b/i;

function normalizeWhitespace(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function safeDomain(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function isBlockedWebDomain(value) {
  const domain = safeDomain(value).toLowerCase();
  if (!domain) return false;
  return BLOCKED_WEB_DOMAINS.some(
    (blocked) => domain === blocked || domain.endsWith(`.${blocked}`)
  );
}

function uniqueBy(items, keyFn) {
  const seen = new Set();
  return items.filter((item) => {
    const key = keyFn(item);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function getSourceTargetKey(source) {
  if (source?.url) return `url:${source.url}`;
  const locator = source?.locator || {};
  if (locator.type === "event") {
    return `event:${locator.pageId || "page-timeline2"}:${String(locator.eventId ?? source?.title ?? "")}`;
  }
  if (locator.type === "outside-doc") {
    return `outside:${locator.pageId || "page-timeline2"}:${String(locator.docIdx ?? source?.title ?? "")}`;
  }
  const pageId = locator.pageId || source?.pageId || "page-home";
  const sectionId = locator.sectionId || source?.sectionId || "";
  if (sectionId) return `text:${pageId}:${sectionId}`;
  const heading = normalizeWhitespace(locator.heading || source?.title || source?.heading || "").toLowerCase();
  return `text:${pageId}:${heading || "page-root"}`;
}

function needsFreshWebContext(question) {
  return /\b(latest|recent|current|today|now|newest|202[4-9]|this year|updated)\b/i.test(
    question
  );
}

export {
  KIRUNA_CONTEXT_TOKENS, KIRUNA_TOPIC_REGEX, SWEDEN_CONTEXT_REGEX,
  normalizeWhitespace, tokenize, escapeRegExp, safeDomain,
  isBlockedWebDomain, uniqueBy, getSourceTargetKey, needsFreshWebContext
};
