// Writes the fictional company documents to data/originals as PDF, Word,
// Markdown and Excel files. Text comes from scripts/company-docs/*.md; the facts
// that differ by company or by edition are below. Needs Microsoft Edge or Chrome.
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import * as docx from "docx";
import ExcelJS from "exceljs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, "..", "data", "originals");
const BROWSER = [process.env.BROWSER_PATH,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/usr/bin/chromium", "/usr/bin/google-chrome",
].find((p) => p && fs.existsSync(p));

// --- Facts ------------------------------------------------------------------

const company = {
  northbank: {
    org: "Northbank", tag: "nb", people: "People Services", peopleExt: "5100", payrollExt: "5110", deskExt: "5000", secExt: "5999",
    hrTool: "StaffPort", expenseTool: "Ledgerleaf",
  },
  cedarline: {
    org: "Cedarline", tag: "cd", people: "the People Team", peopleExt: "4100", payrollExt: "4110", deskExt: "4000", secExt: "4999",
    hrTool: "Rootbook", expenseTool: "Tallybird",
  },
};

const handbook = {
  northbank: {
    creditYears: 5, probation: 6, trainingDays: 10, internalMove: 18, core: "10:00 AM to 3:00 PM Eastern Time", shiftNotice: 21,
    remotePause: 8, badgeHours: 24, vacNotice: 4, swapDays: 2, personal: 2, bereavePaid: 5, juryDays: 15, unpaidMonths: 6,
    payDay: "Thursday", rrsp: 5, rrspMonths: 12, wellnessExtra: "ergonomic equipment", learning: "1,500", oneOnOne: 2, ackDays: 5,
    gift: 100, lostHours: 2, contactMonths: 6, resignWeeks: 2,
    history: "| 2024 | 2024-01-01 | Added personal days |\n| 2025 | 2025-01-01 | New section on artificial intelligence tools |\n| 2026 | 2026-01-01 | More vacation and sick days; fewer remote days; higher wellness benefit |",
  },
  cedarline: {
    creditYears: 4, probation: 3, trainingDays: 5, internalMove: 12, core: "11:00 AM to 2:00 PM Pacific Time", shiftNotice: 28,
    badgeHours: 1, abroadDays: 30, vacNotice: 2, swapDays: 4, bereavePaid: 7, juryDays: 20, unpaidMonths: 12,
    payDay: "Friday", rrsp: 4, rrspMonths: 3, wellnessExtra: "home-office equipment", learning: "2,200", oneOnOne: 1, ackDays: 3,
    gift: 75, lostHours: 1, contactMonths: 12, resignWeeks: 3,
    history: "| 2024 | 2024-02-01 | First edition for remote-first work |\n| 2025 | 2025-02-01 | Team weeks added |\n| 2026 | 2026-02-01 | More vacation and sick days; carry-over ends earlier; higher wellness benefit |",
  },
};
const handbookYear = {
  northbank: {
    2025: { vac0: 15, vac5: 20, vac10: 25, carry: 5, carryExpiry: "February 28", sick: 10, remoteDays: 3, wellness: 500 },
    2026: { vac0: 17, vac5: 22, vac10: 27, carry: 4, carryExpiry: "March 31", sick: 11, remoteDays: 2, wellness: 640 },
  },
  cedarline: {
    2025: { vac0: 18, vac5: 23, carry: 10, carryExpiry: "September 30", sick: 11, wellness: 750 },
    2026: { vac0: 20, vac5: 25, carry: 8, carryExpiry: "June 30", sick: 13, wellness: 900 },
  },
};

const security = {
  northbank: {
    exceptionDays: 90, restrictedReview: 30, pwLength: 14, moverDays: 5, reviewMonths: 6, adminReviewMonths: 3, reviewKeep: 7, idleMinutes: 15,
    patchCritExt: 3, patchCritInt: 10, patchHighExt: 14, patchHighInt: 30, keyMonths: 12, pentest: "6 months", supplierMonths: 12, supplierHours: 12,
    logMonths: 24, customerYears: 7, videoDays: 90, backupDays: 60, reportMinutes: 15, lessonDays: 30, trainMonths: 12, phish: "every month",
    shareTool: "Northbank SafeShare", aiTool: "Northbank Assist",
  },
  cedarline: {
    exceptionDays: 60, restrictedReview: 14, pwLength: 16, moverDays: 2, reviewMonths: 4, adminReviewMonths: 1, reviewKeep: 3, idleMinutes: 30,
    patchCritExt: 2, patchCritInt: 7, patchHighExt: 10, patchHighInt: 21, keyMonths: 6, pentest: "12 months", supplierMonths: 18, supplierHours: 24,
    logMonths: 13, customerYears: 3, videoDays: 45, backupDays: 35, reportMinutes: 30, lessonDays: 14, trainMonths: 6, phish: "every two weeks",
    shareTool: "Cedarline Drop", aiTool: "Cedarline Copilot Desk",
  },
};

const runbook = {
  northbank: {
    ack1: 10, upd1: 20, ack2: 30, upd2: 60, commanderRota: "Technology Risk", commanderHours: 6, pageTool: "BellTower", regHours: 2, execMinutes: 30,
    statusPage: 25, deployTool: "ShipYard", failoverMinutes: 45, stable: 60, reviewDays: 5, actionTool: "the Beacon register", actionDays: 45,
    rotaWeeks: 5, rotaNotice: 6, oncallPay: 390, pagePay: 65, freezeStart: "November 20", freezeEnd: "January 5",
  },
  cedarline: {
    ack1: 5, upd1: 30, ack2: 25, upd2: 90, commanderRota: "Site Reliability", commanderHours: 4, pageTool: "Klaxon", codeWord: "LANTERN", execMinutes: 60,
    statusPage: 10, deployTool: "Launchpad", failoverMinutes: 20, stable: 30, reviewDays: 3, actionTool: "the Waypoint board", actionDays: 30,
    rotaWeeks: 6, rotaNotice: 8, oncallPay: 475, pagePay: 90, freezeStart: "December 15", freezeEnd: "January 2",
  },
};

const finance = {
  northbank: {
    auditYears: 2, delegateDays: 3, tripDays: 21, travelTool: "the Meridian travel desk", hotelHigh: 320, hotel: 245, hotelAbroad: 360,
    hotelTax: "Limits include taxes.", meals: 68, alcohol: "Alcohol is never reimbursed.", km: 68, claimDays: 45,
    lateClaim: "Later claims are rejected unless a vice-president grants an exception.", lostReceipts: 3, payDays: 5, sample: 10, cardTrips: 6,
    cardLimit: "4,000", cardDays: 10, quote1: "10,000", quote3: "100,000", supplierDays: 20, invoiceDays: 30, legalReview: "50,000", contractYears: 3,
    renewDays: 120, budgetMonth: "August", overspend: 3, example1: "The amount is between $500.01 and $5,000, so the manager approves it.",
  },
  cedarline: {
    auditYears: 3, delegateDays: 5, tripDays: 10, travelTool: "the Compass portal", hotelHigh: 380, hotel: 310, hotelAbroad: 410,
    hotelTax: "Limits do not include taxes.", meals: 85, alcohol: "Alcohol is reimbursed only at approved client events.", km: 72, claimDays: 30,
    lateClaim: "Later claims are paid only with director approval.", lostReceipts: 2, payDays: 3, sample: 20, cardTrips: 4,
    cardLimit: "6,500", cardDays: 5, quote1: "5,000", quote3: "75,000", supplierDays: 12, invoiceDays: 45, legalReview: "25,000", contractYears: 2,
    renewDays: 90, budgetMonth: "September", overspend: 5, example1: "The amount is between $3,000.01 and $40,000, so a director approves it.",
  },
};

const money = (n) => `$${n.toLocaleString("en-CA")}`;
const bands = (rows) => rows.map(([l, t, a, b]) => `| ${l} | ${t} | ${money(a)} | ${money((a + b) / 2)} | ${money(b)} |`).join("\n");
const compensation = {
  northbank: {
    lv1: "E2", lv2: "E3", lv3: "E4", lv4: "E5", lv5: "E6", bandAnswer: 5, caseMonths: 12, panel: "twice a year, in March and September", overBand: "Chief People Officer", exceptions: 4,
    location: "Bands are the same everywhere in Canada. Employees in Toronto and Vancouver receive a separate city payment of $6,500 per year, which is not part of base salary.",
    bonusRows: "| E2 | 7 |\n| E3 | 9 |\n| E4 | 14 |\n| E5 | 18 |\n| E6 | 24 |", sharePlan: 6, signing: "15,000", gap: 2,
    reviewTimetable: "Salaries are reviewed once a year. Managers send proposals in February, the panel meets in March and new salaries start on April 1.",
    pip: 60, pipCheck: "2 weeks", pipHr: "People Services attends the first and last meeting.", pipExt: 30, pipAgain: "A second plan within 18 months needs approval from the regional HR director.", pipFile: 24, candidateMonths: 24,
  },
  cedarline: {
    lv1: "L3", lv2: "L4", lv3: "L5", lv4: "L6", lv5: "L7", bandAnswer: 2, caseMonths: 6, panel: "every quarter", overBand: "Chief Executive Officer", exceptions: 6,
    location: "Bands do not depend on location. A person who moves from Vancouver to a small town keeps the same salary, and there is no city payment.",
    bonusRows: "| L3 | 10 |\n| L4 | 10 |\n| L5 | 10 |\n| L6 | 10 |\n| L7 | 10 |", signing: "20,000", gap: 1,
    reviewTimetable: "Salaries are reviewed twice a year, in March and September. Changes start on the first day of the following month.",
    pip: 45, pipCheck: "week", pipHr: "The People Team attends every meeting.", pipExt: 15, pipAgain: "Only one plan is allowed in any 12-month period.", pipFile: 12, candidateMonths: 12,
  },
};
const compensationYear = {
  northbank: {
    2025: {
      bandDate: "April 1, 2025", increase: "3.0", inc1: 3.5, inc2: 5, inc3: 2, inc4: 3.5, exSalary: "$131,000", compHistory: "- 2025 edition, effective 2025-04-01: bands raised by 2 percent.",
      techBands: bands([["E2", "Associate Engineer", 74000, 90000], ["E3", "Engineer", 94000, 116000], ["E4", "Senior Engineer", 126000, 154000], ["E5", "Staff Engineer", 151000, 181000], ["E6", "Principal Engineer", 179000, 219000]]),
      bizBands: bands([["B2", "Analyst", 62000, 76000], ["B3", "Senior Analyst", 77000, 95000], ["B4", "Manager", 97000, 121000], ["B5", "Senior Manager", 122000, 150000]]),
    },
    2026: {
      bandDate: "April 1, 2026", increase: "3.4", inc1: 4, inc2: 5.5, inc3: 2.5, inc4: 4, exSalary: "$138,000", compHistory: "- 2025 edition, effective 2025-04-01: bands raised by 2 percent.\n- 2026 edition, effective 2026-04-01: bands raised by about 4 percent; new guide for increases.",
      techBands: bands([["E2", "Associate Engineer", 77000, 94000], ["E3", "Engineer", 98000, 121000], ["E4", "Senior Engineer", 132000, 161000], ["E5", "Staff Engineer", 158000, 189000], ["E6", "Principal Engineer", 187000, 228000]]),
      bizBands: bands([["B2", "Analyst", 64000, 79000], ["B3", "Senior Analyst", 80000, 99000], ["B4", "Manager", 101000, 126000], ["B5", "Senior Manager", 127000, 156000]]),
    },
  },
  cedarline: {
    2025: {
      bandDate: "March 1, 2025", increase: "3.8", inc1: 4.5, inc2: 6, inc3: 2.5, inc4: 4, exSalary: "$146,000", equity: "30,000", compHistory: "- 2025 edition, effective 2025-03-01: city payments removed.",
      techBands: bands([["L3", "Associate Engineer", 84000, 102000], ["L4", "Engineer", 107000, 133000], ["L5", "Senior Engineer", 141000, 174000], ["L6", "Staff Engineer", 168000, 205000], ["L7", "Principal Engineer", 198000, 246000]]),
      bizBands: bands([["S2", "Specialist", 66000, 82000], ["S3", "Senior Specialist", 83000, 103000], ["S4", "Manager", 108000, 134000], ["S5", "Senior Manager", 135000, 165000]]),
    },
    2026: {
      bandDate: "March 1, 2026", increase: "4.2", inc1: 5, inc2: 7, inc3: 3, inc4: 4.5, exSalary: "$153,000", equity: "36,000", compHistory: "- 2025 edition, effective 2025-03-01: city payments removed.\n- 2026 edition, effective 2026-03-01: bands raised by about 5 percent; larger option grants.",
      techBands: bands([["L3", "Associate Engineer", 88000, 107000], ["L4", "Engineer", 112000, 139000], ["L5", "Senior Engineer", 148000, 182000], ["L6", "Staff Engineer", 176000, 214000], ["L7", "Principal Engineer", 207000, 258000]]),
      bizBands: bands([["S2", "Specialist", 69000, 86000], ["S3", "Senior Specialist", 87000, 108000], ["S4", "Manager", 113000, 140000], ["S5", "Senior Manager", 141000, 173000]]),
    },
  },
};

const harbourstone = {
  draft: { branches: 31, price: 198, vote: "January 14, 2027", announce: "February 2, 2027", customers: "86,000", closing: 173, holdback: 25, breakFee: 5, exclusive: "January 31, 2027", close: "June 1, 2027", stay: 3.5, savings: 21, integration: 28, delay: 14, closures: 14, closeNS: 7, closeNB: 4, closeNL: 2, closePE: 1, staff: 410, jobs: 130, lead: "Chief Financial Officer" },
  final: { branches: 31, price: 212, vote: "January 28, 2027", announce: "February 16, 2027", customers: "86,000", closing: 184, holdback: 28, breakFee: 6, exclusive: "February 26, 2027", close: "July 2, 2027", stay: 4.2, savings: 19, integration: 28, delay: 16, closures: 11, closeNS: 5, closeNB: 4, closeNL: 1, closePE: 1, staff: 410, jobs: 105, lead: "Chief Operating Officer" },
};
const tamarack = {
  draft: { jobs: 110, endDate: "May 31, 2027", cost: 6.2, lease: "August 31, 2027", savings: 5.3, agents: 88, leads: 10, training: 7, building: 5, offered: 9, extraWeeks: 6, decision: "November 27, 2026", managersTold: "January 11, 2027", staffTold: "January 13, 2027", severance: 4.6, yrsA: 37, yrsB: 49, yrsC: 24 },
  final: { jobs: 85, endDate: "June 30, 2027", cost: 4.9, lease: "August 31, 2027", savings: 4.4, agents: 67, leads: 8, training: 6, building: 4, offered: 34, extraWeeks: 4, decision: "December 4, 2026", managersTold: "January 18, 2027", staffTold: "January 20, 2027", severance: 3.3, yrsA: 29, yrsB: 38, yrsC: 18 },
};

const doc = (org, collection, name, format, title, template, facts, meta) => ({ org, collection, name, format, title, template, facts, ...meta });
const both = (fn) => ["northbank", "cedarline"].map(fn);
const pick = (a, b) => (org) => (org === "northbank" ? a : b);
const docs = [
  ...both((o) => doc(o, "general", "employee-handbook-2026", "pdf", "Employee Handbook 2026", "handbook", { ...handbook[o], ...handbookYear[o][2026] }, { owner: pick("People Services", "People Team")(o), effective: pick("2026-01-01", "2026-02-01")(o), status: "Current" })),
  ...both((o) => doc(o, "general", "employee-handbook-2025", "pdf", "Employee Handbook 2025", "handbook", { ...handbook[o], ...handbookYear[o][2025], history: handbook[o].history.split("\n").slice(0, 2).join("\n") }, { owner: pick("People Services", "People Team")(o), effective: pick("2025-01-01", "2025-02-01")(o), status: "Superseded" })),
  ...both((o) => doc(o, "general", "information-security-policy", "docx", "Information Security Policy", "security", security[o], { owner: "Chief Information Security Officer", effective: pick("2026-03-15", "2026-04-01")(o), status: "Current" })),
  ...both((o) => doc(o, "general", "finance-and-procurement-policy", "docx", "Travel, Expense and Procurement Policy", "finance", finance[o], { owner: "Finance", effective: pick("2026-01-15", "2026-03-01")(o), status: "Current" })),
  ...both((o) => doc(o, "engineering", "incident-response-runbook", "md", "Incident Response and On-Call Runbook", "runbook", runbook[o], { owner: pick("Technology Risk", "Site Reliability")(o), effective: pick("2026-04-01", "2026-05-01")(o), status: "Current" })),
  ...both((o) => doc(o, "hr", "compensation-guide-2026", "pdf", "Compensation and Performance Guide 2026", "compensation", { ...compensation[o], ...compensationYear[o][2026], year: 2026 }, { owner: pick("People Services", "People Team")(o), effective: pick("2026-04-01", "2026-03-01")(o), status: "Current" })),
  ...both((o) => doc(o, "hr", "compensation-guide-2025", "pdf", "Compensation and Performance Guide 2025", "compensation", { ...compensation[o], ...compensationYear[o][2025], year: 2025 }, { owner: pick("People Services", "People Team")(o), effective: pick("2025-04-01", "2025-03-01")(o), status: "Superseded" })),
  doc("northbank", "operations", "branch-operations-manual", "pdf", "Branch Operations and Continuity Manual", "northbank-operations", { openMinutes: 6, vulnerable: "2,500", chequeHold: 4, complaintDays: 14, offlineHours: 5 }, { owner: "Branch Operations", effective: "2026-06-01", status: "Current" }),
  doc("cedarline", "operations", "data-centre-and-privacy-manual", "pdf", "Data Centre, Support and Privacy Manual", "cedarline-operations", { escort: 3, fuelHours: 18, maintNotice: 12, crewCity: 3, crewRural: 7, homeAnswer: 4, goodwill: 35, correctionDays: 14, spareCapacity: 40 }, { owner: "Infrastructure Operations", effective: "2026-06-15", status: "Current" }),
  doc("northbank", "restricted", "project-harbourstone-memo-final", "docx", "Project Harbourstone: Board Memo", "harbourstone", harbourstone.final, { owner: "Corporate Secretary", effective: "2026-11-24", status: "Final" }),
  doc("northbank", "restricted", "project-harbourstone-memo-draft", "docx", "Project Harbourstone: Board Memo", "harbourstone", { ...harbourstone.draft, draft: true }, { owner: "Corporate Secretary", effective: "2026-11-10", status: "Draft" }),
  doc("cedarline", "restricted", "project-tamarack-memo-final", "docx", "Project Tamarack: Executive Memo", "tamarack", tamarack.final, { owner: "Chief People Officer", effective: "2026-12-03", status: "Final" }),
  doc("cedarline", "restricted", "project-tamarack-memo-draft", "docx", "Project Tamarack: Executive Memo", "tamarack", { ...tamarack.draft, draft: true }, { owner: "Chief People Officer", effective: "2026-11-20", status: "Draft" }),
];

// --- Template -> markdown ----------------------------------------------------

function fill(d) {
  const vars = { ...company[d.org], ...d.facts };
  const tags = [vars.tag, d.facts.draft && "draft"];
  let text = fs.readFileSync(path.join(HERE, "company-docs", `${d.template}.md`), "utf8").replace(/\r\n/g, "\n");
  text = text
    .replace(/^\[\[(nb|cd|draft)\]\]\n([\s\S]*?)^\[\[\/\]\]\n/gm, (_, tag, body) => (tags.includes(tag) ? body : ""))
    .replace(/\[\[(nb|cd)\]\]([^\n]*?)\[\[\/\]\]/g, (_, tag, body) => (tags.includes(tag) ? body : ""))
    .replace(/\{\{(\w+)\}\}/g, (_, key) => {
      if (vars[key] === undefined) throw new Error(`${d.org} ${d.name}: no value for ${key}`);
      return String(vars[key]);
    })
    // "the People Team" at the start of a sentence, a bullet or a table cell.
    .replace(/(^|[.?!:] |\| |\*\*)the People Team/gm, "$1The People Team");
  if (/\[\[|\]\]|\{\{/.test(text)) throw new Error(`${d.name}: unfinished template tag`);
  return text.trim();
}

const FICTION = "Fictional document written for a software demo";
const LEVEL = { general: "Internal", engineering: "Confidential", hr: "Confidential", finance: "Confidential", operations: "Confidential", restricted: "Restricted" };
const control = (d) => [
  ["Document owner", d.owner], ["Status", d.status], ["Effective", d.effective], ["Classification", LEVEL[d.collection]],
];

// --- Markdown subset -> blocks, shared by the PDF and Word writers -------------

function parse(md) {
  const blocks = [];
  for (const chunk of md.split(/\n{2,}|\n(?=[-#|])|(?<=^#[^\n]*)\n/gm)) {
    for (const line of chunk.split("\n").filter(Boolean)) {
      const last = blocks.at(-1);
      const heading = line.match(/^(#+) (.*)/);
      const item = line.match(/^(-|\d+\.) (.*)/);
      if (heading) blocks.push({ type: "heading", level: heading[1].length, text: heading[2] });
      else if (item) {
        const type = item[1] === "-" ? "bullets" : "numbers";
        if (last?.type === type) last.items.push(item[2]);
        else blocks.push({ type, items: [item[2]] });
      } else if (line.startsWith("|")) {
        if (/^\|[-|]+\|$/.test(line)) continue;
        const cells = line.slice(1, -1).split("|").map((c) => c.trim());
        if (last?.type === "table") last.rows.push(cells);
        else blocks.push({ type: "table", rows: [cells] });
      } else blocks.push({ type: "text", text: line });
    }
  }
  return blocks;
}

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");

function toHtml(d, blocks) {
  const { org } = company[d.org];
  const table = (rows, head = true) => `<table>${rows.map((r, i) => `<tr>${r.map((c) => (head && i === 0 ? `<th>${inline(c)}</th>` : `<td>${inline(c)}</td>`)).join("")}</tr>`).join("")}</table>`;
  const body = blocks.map((b) => {
    if (b.type === "heading") return `<h${b.level + 1}>${inline(b.text)}</h${b.level + 1}>`;
    if (b.type === "bullets") return `<ul>${b.items.map((i) => `<li>${inline(i)}</li>`).join("")}</ul>`;
    if (b.type === "numbers") return `<ol>${b.items.map((i) => `<li>${inline(i)}</li>`).join("")}</ol>`;
    if (b.type === "table") return table(b.rows);
    return `<p>${inline(b.text)}</p>`;
  }).join("\n");
  const toc = blocks.filter((b) => b.type === "heading" && b.level === 1).map((b) => `<div>${inline(b.text)}</div>`).join("");
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>${org} ${d.title}</title><style>
@page { size: Letter; margin: 24mm 22mm 22mm;
  @top-left { content: "${org} | ${d.title}"; font: 8pt Arial; color: #555 }
  @top-right { content: "${LEVEL[d.collection]} | ${d.status}"; font: 8pt Arial; color: #555 }
  @bottom-left { content: "${FICTION}"; font: 8pt Arial; color: #555 }
  @bottom-right { content: "Page " counter(page) " of " counter(pages); font: 8pt Arial; color: #555 } }
body { font: 11pt/1.5 Georgia, serif } h1, h2, h3 { font-family: Arial; break-after: avoid } h1 { font-size: 26pt; margin-top: 55mm }
h2 { font-size: 16pt; margin-top: 9mm } h3 { font-size: 12pt; margin-bottom: 1mm } p { margin: 0 0 3mm }
table { border-collapse: collapse; width: 100%; margin: 3mm 0 5mm; font: 9.5pt Arial } tr { break-inside: avoid }
th, td { border: 1px solid #999; padding: 1.5mm 2mm; text-align: left; vertical-align: top } th { background: #eee }
.cover, .toc { break-after: page } .toc div { margin: 2mm 0; font-family: Arial }
</style><div class="cover"><h1>${d.title}</h1><p><b>${org}</b></p>${table(control(d), false)}<p>${FICTION}. Not real company policy.</p></div>
<div class="toc"><h2>Contents</h2>${toc}</div>${body}</html>`;
}

function toDocx(d, blocks) {
  const { org } = company[d.org];
  const { Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType, Header, Footer, PageNumber } = docx;
  const runs = (s, bold = false) => s.split(/\*\*/).map((text, i) => new TextRun({ text, bold: bold || i % 2 === 1 }));
  const table = (rows, head = true) => new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: rows.map((r, i) => new TableRow({ cantSplit: true, children: r.map((c) => new TableCell({ margins: { top: 60, bottom: 60, left: 90, right: 90 }, children: [new Paragraph({ children: runs(c, head && i === 0) })] })) })),
  });
  const body = blocks.flatMap((b) => {
    if (b.type === "heading") return [new Paragraph({ heading: b.level === 1 ? HeadingLevel.HEADING_1 : HeadingLevel.HEADING_2, spacing: { before: 280, after: 100 }, children: runs(b.text) })];
    if (b.type === "bullets" || b.type === "numbers") return b.items.map((i) => new Paragraph({ bullet: { level: 0 }, children: runs(i) }));
    if (b.type === "table") return [table(b.rows), new Paragraph("")];
    return [new Paragraph({ spacing: { after: 160, line: 300 }, children: runs(b.text) })];
  });
  const file = new docx.Document({
    title: `${org} ${d.title}`, creator: d.owner,
    sections: [{
      headers: { default: new Header({ children: [new Paragraph(`${org} | ${d.title} | ${LEVEL[d.collection]} | ${d.status}`)] }) },
      footers: { default: new Footer({ children: [new Paragraph({ children: [new TextRun(`${FICTION} | Page `), new TextRun({ children: [PageNumber.CURRENT] })] })] }) },
      children: [
        new Paragraph({ heading: HeadingLevel.TITLE, children: runs(`${org}: ${d.title}`) }),
        new Paragraph(`${FICTION}. Not real company policy.`), table(control(d), false), ...body,
      ],
    }],
  });
  return docx.Packer.toBuffer(file);
}

// --- Budget workbooks ----------------------------------------------------------

const budgets = {
  northbank: {
    facts: [["Technology budget, FY2027", "$41.3 million"], ["Reserved for replacing the payments platform", "$12.8 million"], ["Travel spending compared with FY2026", "Down 18 percent"], ["Net new hiring, maximum", "120 roles"], ["Roles reserved for financial crime compliance", "45"], ["Branches that close in FY2027", "9"], ["Branch managers receive the closure list on", "February 9, 2027"]],
    departments: [["Technology", 41.3, 26], ["Branch network", 96.4, 0], ["Financial crime", 22.7, 45], ["People Services", 11.9, 4], ["Operations", 38.2, 18], ["Marketing", 14.6, 3], ["Risk and compliance", 19.8, 15], ["Finance", 9.4, 9]],
    costs: ["Salaries", "Software", "Suppliers", "Travel", "Training", "Equipment"], effective: "2026-10-15",
  },
  cedarline: {
    facts: [["Infrastructure budget, FY2027", "$18.6 million"], ["Reserved for the new Kamloops region", "$5.4 million"], ["Travel spending compared with FY2026", "Up 6 percent"], ["Net new hiring, maximum", "64 roles"], ["Roles reserved for site reliability", "20"], ["Business Fibre price change on April 1, 2027", "Up $7 per month"], ["Sales teams are told about the price change on", "March 1, 2027"]],
    departments: [["Infrastructure", 18.6, 12], ["Site Reliability", 9.7, 20], ["Product engineering", 24.3, 17], ["Customer support", 13.1, 2], ["Network", 27.5, 6], ["People Team", 4.2, 2], ["Sales and marketing", 15.8, 4], ["Finance and legal", 5.6, 1]],
    costs: ["Salaries", "Software", "Suppliers", "Travel", "Training", "Equipment"], effective: "2026-11-01",
  },
};

async function budgetWorkbook(orgKey) {
  const b = budgets[orgKey];
  const book = new ExcelJS.Workbook();
  const summary = book.addWorksheet("Summary");
  summary.addRows([[`${company[orgKey].org} Finance Plan FY2027`], [`${FICTION}. Not real company policy.`], ["Effective", b.effective], ["Status", "Current"], [], ["Item", "Plan"], ...b.facts]);
  const plan = book.addWorksheet("Budget by quarter");
  plan.addRow(["Department", "Cost type", "Q1 ($ thousand)", "Q2 ($ thousand)", "Q3 ($ thousand)", "Q4 ($ thousand)", "Year ($ thousand)"]);
  const share = [0.58, 0.16, 0.14, 0.03, 0.02, 0.07];
  const quarter = [0.24, 0.25, 0.25];
  for (const [name, millions] of b.departments) {
    let left = Math.round(millions * 1000);
    b.costs.forEach((cost, i) => {
      const year = i === b.costs.length - 1 ? left : Math.round(millions * 1000 * share[i]);
      left -= year;
      const q = quarter.map((s) => Math.round(year * s));
      plan.addRow([name, cost, ...q, year - q.reduce((x, y) => x + y, 0), year]);
    });
  }
  const hiring = book.addWorksheet("Hiring");
  hiring.addRow(["Department", "Net new roles, FY2027"]);
  hiring.addRows(b.departments.map(([name, , roles]) => [name, roles]));
  hiring.addRow(["Total", b.departments.reduce((n, d) => n + d[2], 0)]);
  await book.xlsx.writeFile(path.join(OUT, `${orgKey}__finance__budget-fy2027.xlsx`));
}

// --- Write everything ------------------------------------------------------------

if (!BROWSER) throw new Error("No Edge or Chrome found. Set BROWSER_PATH.");
fs.mkdirSync(OUT, { recursive: true });
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "company-docs-"));
const run = promisify(execFile);
try {
  await Promise.all(docs.map(async (d, i) => {
    const md = fill(d);
    const base = path.join(OUT, `${d.org}__${d.collection}__${d.name}`);
    if (d.format === "md") {
      const front = ["---", `title: ${company[d.org].org} ${d.title}`, ...control(d).map(([k, v]) => `${k.toLowerCase()}: ${v}`), `note: ${FICTION}. Not real company policy.`, "---"];
      fs.writeFileSync(`${base}.md`, `${front.join("\n")}\n\n${md}\n`);
    } else if (d.format === "docx") {
      fs.writeFileSync(`${base}.docx`, await toDocx(d, parse(md)));
    } else {
      const html = path.join(temp, `${i}.html`);
      fs.writeFileSync(html, toHtml(d, parse(md)));
      await run(BROWSER, ["--headless", "--disable-gpu", "--no-pdf-header-footer", `--user-data-dir=${path.join(temp, `profile-${i}`)}`, `--print-to-pdf=${base}.pdf`, pathToFileURL(html).href], { timeout: 60_000 });
      if (!fs.existsSync(`${base}.pdf`)) throw new Error(`No PDF written for ${d.name}`);
    }
  }));
  await Promise.all(Object.keys(budgets).map(budgetWorkbook));
} finally {
  fs.rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
console.log(`${docs.length + 2} company documents in data/originals`);
