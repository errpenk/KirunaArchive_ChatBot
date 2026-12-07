import * as cheerio from "cheerio";
import fs from "node:fs/promises";
import vm from "node:vm";
import {
  INDEX_FILE, TIMELINE_FILE, ARCHIVE_DATA_FILE, OUTSIDE_DATA_FILE, MAX_ARCHIVE_HITS
} from "./config.js";
import { normalizeWhitespace } from "./shared.js";
import { createArchiveIndex, searchArchiveIndex } from "../public/js/archive-search.js";

let archiveChunks = [];
function buildArchiveEntries($) {
  const entries = [];
  const root = $("body");
  let currentHeading = "Kiruna Archive";
  const pageLabelMap = {
    "page-home": "Home",
    "page-archive": "Map",
    "page-timeline2": "Time",
    "page-discourse": "Discourse",
    "page-chat": "Chat"
  };

  root.find("script, style, noscript").remove();
  root.find("#chat-panel, #page-chat, #nav, #toc-panel, #toc-tab, #toc-trigger, #toc-edge-cue, #chat-fab").remove();

  root.find("h1, h2, h3, h4, p, li, .sec-title, .sub, .src-title, .src-group-label, .src-group a, .stat-cell, .dc-hs, .dc-card-stat, .dc-legend, .dc-chart-title, .dc-chart-desc, tr").each((_, el) => {
    const tag = el.tagName.toLowerCase();
    const text = elementText($, el);
    const pageId = $(el).closest(".page").attr("id") || "page-home";
    const sectionRoot = $(el).closest(
      "#home-hero, #home-stats, #tl-anchor, #home-documents, #src-section, .dc-section[id], .cards-section-outer[id], .stats-wrapper[id], .hero-outer[id], .htl-section-outer[id]"
    );
    const sectionId = $(el).closest("table[id]").attr("id") || sectionRoot.attr("id") || "";
    const pageLabel = pageLabelMap[pageId] || "Archive";
    if (!text || $(el).closest("#page-gallery").length) return;

    if (/^h[1-4]$/.test(tag)) {
      currentHeading = text;
    }

    if (text.length < 3) return;
    if (/^(home|map|time|discourse|chat)$/i.test(text)) return;
    if (/^type a question$/i.test(text)) return;

    const panelLabel = discoursePanelLabel($, el);
    const heading = [panelLabel, currentHeading].filter(Boolean).join(" · ");
    entries.push({
      heading,
      text,
      pageId,
      sectionId,
      locationLabel: [pageLabel, heading].filter(Boolean).join(" · "),
      dataset: panelLabel
    });
  });

  return entries;
}

function elementText($, el) {
  const read = node => node.type === "text" ? node.data : (node.children || []).map(read).join(" ");
  return normalizeWhitespace($(el).toArray().map(read).join(" "));
}

function discoursePanelLabel($, el) {
  return {
    "dc-panel-xpost": "X/Twitter posts", "dc-panel-xreply": "X/Twitter replies",
    "dc-panel-rpost": "Reddit posts", "dc-panel-rreply": "Reddit replies"
  }[$(el).closest(".dc-platform-panel").attr("id")] || "";
}

function buildDiscourseDataEntries($, script) {
  const entries = [];
  const add = (id, text, metadata = {}) => {
    const el = $("[id]").filter((_, node) => $(node).attr("id") === id).first();
    if (!el.length) throw new Error(`Missing discourse target: ${id}`);
    const card = el.closest(".dc-chart-card");
    const section = el.closest(".dc-section");
    const heading = [discoursePanelLabel($, el), card.find(".dc-chart-title").first().text() || section.find("h2").first().text()].filter(Boolean).join(" · ");
    entries.push({heading, text: normalizeWhitespace(text), pageId: "page-discourse", sectionId: id,
      dataset: discoursePanelLabel($, el), ...metadata,
      locationLabel: `Discourse · ${heading}`});
  };
  const words = (id, data) => add(id, data.map(item => `${item.w}: ${item.c}`).join("; "));
  const element = selector => {
    const el = $(selector).first();
    if (!el.length) return null;
    return {
      style: {},
      get innerHTML() { return el.html(); },
      set innerHTML(value) { el.html(value); }
    };
  };
  // Run only the repository's data fragment, without chart rendering, timers or network.
  vm.runInNewContext("function initDiscourse(){\n" + script + "\ninitDiscourse();", {
    cPos:"", cNeu:"", cNeg:"", cBrand:"", cReddit:"", cPosA:"", cNeuA:"", cNegA:"", textC:"", gridC:"",
    donutOpts: () => ({}), vBarOpts: unit => ({unit}), hBarOpts: () => ({}),
    stackedBarOpts: () => ({}), lineOpts: () => ({}),
    mkChart(id, config) {
      const {labels, datasets} = config.data;
      const text = labels.map((label, index) => `${[].concat(label).join(" ")}: ` + datasets.map(dataset =>
        [dataset.label, dataset.data[index], config.options?.unit].filter(value => value !== undefined && value !== "").join(" ")
      ).join(", ")).join("; ");
      add(id, text, {dataKind: "chart", measure: config.options?.unit || (id.includes("compound") ? "score" : "count")});
    },
    kwCloud(id, _tabs, groups) {
      for (const [label, data] of Object.entries(groups)) {
        add(id, `${label} keywords: ` + data.map(item => `${item.w}: ${item.c}`).join("; "));
      }
    },
    radialSpoke: words, stackedPills: words,
    document: {getElementById: id => element(`[id="${id}"]`), querySelector: element},
    IntersectionObserver: class { observe() {} }, _obsRevealBars() {}, setTimeout() {},
    initPageObserver() {}, scheduleDataAside() {}
  }, {filename: "discourse/04-chart-data.js", timeout: 1000});
  for (const id of ["xr-view-tag", "rp-sub-bars", "xr-tag-sent-table", "rr-sent-table"]) {
    const el = $(`[id="${id}"]`);
    if (el.is("table")) {
      const headers = el.find("thead th").map((_, cell) => elementText($, cell)).get();
      el.find("tbody tr").each((_, row) => add(id, $(row).find("td").map((index, cell) =>
        `${headers[index] || ""}: ${elementText($, cell)}`).get().join("; ")));
    } else add(id, elementText($, el));
  }
  return entries;
}

function buildTimelineFrameEntries($) {
  const entries = [];
  const root = $("body");
  let currentHeading = "Time";

  root.find("script, style, noscript").remove();

  root.find("h1, h2, h3, h4, p, li, .cph-title, .peb-evt-title, .txt-title, .txt-label, .dc-chart-title, .dc-chart-desc, .eyebrow, .ribbon-label").each((_, el) => {
    const text = normalizeWhitespace($(el).text());
    if (!text) return;
    const isHeading =
      /^h[1-4]$/i.test(el.tagName || "") ||
      $(el).is(".cph-title, .peb-evt-title, .txt-title, .txt-label");
    if (isHeading) {
      currentHeading = text;
      if (text.length < 18) return;
    }
    if (text.length < (isHeading ? 18 : 36)) return;
    if (/^(overview|calendar|inside map|outside map|viewing)$/i.test(text)) return;
    const sectionRoot = $(el).closest("[id], .peb-era-block, .txt-col, .dtl-col");
    const sectionId = sectionRoot.attr("id") || "";
    entries.push({
      heading: currentHeading,
      text,
      pageId: "page-timeline2",
      sectionId,
      locationLabel: ["Time", "Inside Map", currentHeading].filter(Boolean).join(" · ")
    });
  });

  return entries;
}

function buildInsideEventEntries({ EVENTS }) {
  return EVENTS.map(ev => ({
      heading: ev.title,
      text: [ev.year, ev.loc, ev.desc, ...(ev.tags || []), ...(ev.stakeholders || [])].filter(Boolean).join(" · "),
      pageId: "page-archive",
      sectionId: `inside-event-${ev.id}`,
      locationLabel: `Map · ${ev.year}`,
      sourceType: "event",
      eventId: ev.id,
      year: ev.year
    }));
}

function buildTimelineOutsideEntries({ RAW: rawDocs, FIELD_META: fieldMeta }) {
  const monthMap = {
    january: 1,
    february: 2,
    march: 3,
    april: 4,
    may: 5,
    june: 6,
    july: 7,
    august: 8,
    september: 9,
    october: 10,
    november: 11,
    december: 12
  };

  const getYear = (rawDate) => {
    const parts = String(rawDate || "").replace(/[~]/g, "").trim().split(/\s+/);
    return Number(parts.length === 2 ? parts[1] : parts[0]) || null;
  };

  return rawDocs
        .map((row) => {
          const rawDate = normalizeWhitespace(row?.[0] || "");
          const title = normalizeWhitespace(row?.[1] || "");
          const actor = normalizeWhitespace(row?.[2] || "");
          const field = normalizeWhitespace(row?.[3] || "");
          const label = normalizeWhitespace(row?.[4] || "");
          const desc = normalizeWhitespace(row?.[5] || "");
          if (!title || !rawDate) return null;
          const monthToken = String(rawDate).toLowerCase().split(/\s+/)[0];
          const year = getYear(rawDate);
          return {
            heading: title,
            text: [rawDate, actor, field, label, desc].filter(Boolean).join(" · "),
            pageId: "page-timeline2",
            sectionId: `outside-doc-${row[7]}`,
            locationLabel: ["Time", "Outside Map", rawDate].filter(Boolean).join(" · "),
            sourceType: "outside-doc",
            docIdx: row[7],
            year,
            month: monthMap[monthToken] || 0,
            fieldColor: fieldMeta?.[field]?.color || "#86868b"
          };
        })
        .filter(Boolean);
}


function chunkArchiveEntries(entries) {
  const chunks = [];
  let current = null;

  for (const entry of entries) {
    if (
      !current ||
      current.heading !== entry.heading ||
      current.pageId !== entry.pageId ||
      current.sectionId !== entry.sectionId ||
      current.text.length + entry.text.length > 900
    ) {
      if (current) chunks.push(current);
      current = {
        ...entry,
        sourceType: entry.sourceType || "text"
      };
      continue;
    }

    current.text += " " + entry.text;
  }

  if (current) chunks.push(current);

  return createArchiveIndex(chunks);
}

async function loadArchiveChunks() {
  const [html, timelineHtml, archiveDataScript, outsideDataScript, discourseScript] = await Promise.all([
    fs.readFile(INDEX_FILE, "utf8"),
    fs.readFile(TIMELINE_FILE, "utf8"),
    fs.readFile(ARCHIVE_DATA_FILE, "utf8"),
    fs.readFile(OUTSIDE_DATA_FILE, "utf8"),
    fs.readFile(new URL("../src/js/discourse/04-chart-data.js", import.meta.url), "utf8")
  ]);
  const context = { window: {} };
  vm.runInNewContext(archiveDataScript, context, { filename: ARCHIVE_DATA_FILE, timeout: 1000 });
  vm.runInNewContext(outsideDataScript, context, { filename: OUTSIDE_DATA_FILE, timeout: 1000 });
  const archiveData = context.window.KirunaArchiveData;
  const outsideData = context.window.KirunaOutsideData;
  const outsideIds = outsideData?.RAW?.map(row => row[7]);
  if (!Array.isArray(archiveData?.EVENTS) || !Array.isArray(outsideIds) ||
      outsideIds.some(id => !Number.isInteger(id) || id < 1) ||
      new Set(outsideIds).size !== outsideIds.length) {
    throw new Error("Archive event data has missing or duplicate stable IDs.");
  }
  const $ = cheerio.load(html);
  const discourseEntries = buildDiscourseDataEntries($, discourseScript);
  const entries = [
    ...buildInsideEventEntries(archiveData),
    ...buildArchiveEntries($),
    ...discourseEntries,
    ...buildTimelineFrameEntries(cheerio.load(timelineHtml)),
    ...buildTimelineOutsideEntries(outsideData)
  ];
  return chunkArchiveEntries(entries);
}

function searchArchive(question, limit = MAX_ARCHIVE_HITS, options = {}) {
  return searchArchiveIndex(question, archiveChunks, limit, options);
}

function buildArchiveContext(hits) {
  if (!hits.length) {
    return "No strong local archive matches were found for this question.";
  }

  return hits
    .map((hit, index) => {
      return [
        `[Archive excerpt ${index + 1}]`,
        `Section: ${hit.heading}`,
        hit.text
      ].join("\n");
    })
    .join("\n\n");
}

function sanitizeClientArchiveSource(source, index) {
  const title = normalizeWhitespace(
    source?.title || source?.locator?.heading || `Archive source ${index + 1}`
  );
  const snippet = normalizeWhitespace(
    source?.snippet ||
      source?.locator?.highlightText ||
      source?.locator?.matchText ||
      source?.locator?.query ||
      ""
  );
  const answerText = normalizeWhitespace(
    source?.locator?.matchText || source?.locator?.query || source?.snippet || ""
  );

  if (!title || !snippet) return null;

  return {
    kind: "archive",
    sourceType: normalizeWhitespace(source?.sourceType || "text") || "text",
    title,
    domain: normalizeWhitespace(source?.domain || "Kiruna Archive") || "Kiruna Archive",
    url: "",
    snippet: snippet.slice(0, 320),
    locationLabel: normalizeWhitespace(source?.locationLabel || ""),
    locator: source?.locator && typeof source.locator === "object" ? source.locator : null,
    answerText: answerText.slice(0, 1800)
  };
}

function stripSourceAnswerText(source) {
  if (!source) return source;
  const { answerText, ...rest } = source;
  return rest;
}

function buildClientArchiveContext(sources) {
  if (!sources.length) {
    return "No strong client-side archive sources were supplied.";
  }

  return sources
    .map((source, index) => {
      return [
        `[Client archive source ${index + 1}]`,
        `Title: ${source.title}`,
        source.locationLabel ? `Location: ${source.locationLabel}` : "",
        source.answerText
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n\n");
}

async function initializeArchiveChunks() {
  try {
    archiveChunks = await loadArchiveChunks();
  } catch (error) {
    console.error("Failed to build archive chunks:", error);
    archiveChunks = [];
  }
}

function archiveChunkCount() {
  return archiveChunks.length;
}

export {
  loadArchiveChunks, initializeArchiveChunks, archiveChunkCount, searchArchive, buildArchiveContext,
  sanitizeClientArchiveSource, stripSourceAnswerText, buildClientArchiveContext
};
