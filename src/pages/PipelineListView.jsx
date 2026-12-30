// 🗂 파이프라인 「리스트형」 — 기업 1곳 = 1줄, 기관별 진행률을 원형 그래프로 (2026-12-24 시안, DB 변경 0건)
//
//  ⚠️ 이 파일은 **읽기만 한다.** supabase 쓰기·update·insert 가 한 줄도 없다.
//  ⚠️ 기관현황(agency_cases.status 35종)을 7단계 진행률로 "보여주기만" 한다.
//     파이프라인 카드(pipeline_cards.stage)·기업 단계(companies.stage)와 섞지 않는다(CLAUDE.md 「단계가 3곳에 따로 저장된다」).
//  ⚠️ 진행률 기준(STATUS_BUCKET)·위험/주의 기준(companyBadge)은 **가안**이다. 대표님 기준이 오면 이 두 곳만 고친다.
//
//  화면 진입: 파이프라인 → 우측 상단 「리스트형」. 미리보기(개발 서버 전용): /?preview=pipeline-list
import React, { useEffect, useMemo, useState } from "react";

// ── 7단계 진행률 ─────────────────────────────────────────────────────────────
export const BUCKETS = [
  { id: "before",  label: "신청전",   pct: 0,   color: "#CBD5E1", text: "#64748B" },
  { id: "doing",   label: "진행중",   pct: 17,  color: "#3B82F6", text: "#2563EB" },
  { id: "review",  label: "심사중",   pct: 33,  color: "#6366F1", text: "#4F46E5" },
  { id: "survey",  label: "실태조사", pct: 50,  color: "#F59E0B", text: "#B45309" },
  { id: "approve", label: "승인",     pct: 67,  color: "#22C55E", text: "#15803D" },
  { id: "sign",    label: "약정",     pct: 83,  color: "#14B8A6", text: "#0F766E" },
  { id: "done",    label: "완료",     pct: 100, color: "#15803D", text: "#166534" },
  { id: "reject",  label: "부결",     pct: 100, color: "#EF4444", text: "#DC2626" },
  { id: "hold",    label: "보류",     pct: null, color: "#A78BFA", text: "#7C3AED" },
];
const BUCKET_BY_ID = {};
BUCKETS.forEach(function(b) { BUCKET_BY_ID[b.id] = b; });
const PROGRESS_ORDER = ["before", "doing", "review", "survey", "approve", "sign", "done"];

// 🎚 가안 — 기관현황 상태 → 7단계. 여기 없는 상태는 "진행중"으로 보고 원래 상태 이름을 같이 띄운다.
const STATUS_BUCKET = {
  // 일반 기관 (ALL_STATUS_OPTIONS 23종)
  "시작 전": "before", "신청못함": "before",
  "진행 중": "doing", "기관 방문 전": "doing", "임시저장": "doing",
  "기관 방문 후 대기": "review", "온라인 신청 후 대기": "review", "최종제출": "review",
  "우선도 평가 예비": "review", "우선도 평가": "review", "심사대기": "review", "심사중": "review",
  "실태 조사 예정": "survey", "실태 조사 완료": "survey",
  "승인": "approve", "약정": "sign", "완료": "done",
  "부결": "reject", "반려": "reject",
  "보류": "hold", "중단": "hold", "진행불가": "hold", "신청취소": "hold",
  // 구조혁신&사업전환 (GUJOHYEOK_STATUS_OPTIONS)
  "시작전": "before",
  "서류 제출 완료": "doing", "자가진단 완료": "doing",
  "전문 위원 배정": "review", "전문 위원 실사 완료": "review",
  "컨설턴트 신청 완료": "survey", "컨설팅 진행중": "survey", "컨설팅 최종 완료": "survey", "승인 신청서 제출 완료": "survey",
  "사업전환 승인": "approve",
  "예산 소진으로 컨설턴트 보류": "hold", "예산 소진으로 자금 신청 보류": "hold",
};
export function statusBucket(status) {
  var s = String(status || "").trim();
  if (!s) return BUCKET_BY_ID.before;
  return BUCKET_BY_ID[STATUS_BUCKET[s] || "doing"];
}

const AGENCY_SHORT = {
  "소상공인시장진흥공단": "소진공", "신용보증기금": "신보", "농협신용보증기금": "농협신보",
  "기술보증기금": "기보", "신용보증재단": "재단", "중소벤처기업진흥공단": "중진공",
  "구조혁신&사업전환": "구조혁신", "경기도 육성자금": "경기육성", "미소재단": "미소", "경정청구": "경정청구", "기타": "기타",
};
function agencyShort(g) { return g ? (AGENCY_SHORT[g] || g) : "기관 미지정"; }
// 신용보증재단은 지역마다 다른 기관이라 "경기신보·서울신보"처럼 지역을 붙인다(기관현황 지역 → 없으면 기업 지역).
const SIDO = ["서울", "경기", "인천", "부산", "대구", "광주", "대전", "울산", "세종", "강원", "충북", "충남", "전북", "전남", "경북", "경남", "제주"];
function agencyLabelFor(g, region) {
  if (g !== "신용보증재단") return agencyShort(g);
  var r = String(region || "").trim().slice(0, 2);
  return SIDO.indexOf(r) >= 0 ? r + "신보" : "재단";
}

const AGENCY_ORDER = ["소상공인시장진흥공단", "신용보증기금", "기술보증기금", "신용보증재단", "중소벤처기업진흥공단", "구조혁신&사업전환", "경기도 육성자금", "농협신용보증기금", "미소재단", "경정청구", "기타"];
const CREDIT_KEYS = ["체납", "연체", "신용회복", "회생", "파산"];
function creditFlags(v) {
  var arr = v;
  if (typeof arr === "string") { try { arr = JSON.parse(arr); } catch (e) { arr = []; } }
  if (!Array.isArray(arr)) return [];
  return CREDIT_KEYS.filter(function(k) { return arr.indexOf(k) >= 0; });
}
function splitList(s) { return String(s || "").split(",").map(function(x) { return x.trim(); }).filter(Boolean); }
function ym(y, m) { return y * 100 + m; }
function prevYm(y, m, n) { var t = y * 12 + (m - 1) - n; return { year: Math.floor(t / 12), month: (t % 12) + 1 }; }
function ts(v) { var t = v ? Date.parse(v) : NaN; return isNaN(t) ? 0 : t; }
function mmdd(v) { var t = ts(v); if (!t) return ""; var d = new Date(t + 9 * 3600e3); return (d.getUTCMonth() + 1) + "/" + String(d.getUTCDate()).padStart(2, "0"); }
function newer(a, b) {
  if (!b) return true;
  if (ym(a.year || 0, a.month || 0) !== ym(b.year || 0, b.month || 0)) return ym(a.year || 0, a.month || 0) > ym(b.year || 0, b.month || 0);
  return ts(a.updated_at || a.created_at) > ts(b.updated_at || b.created_at);
}
function toMillion(won) { return won == null ? null : Math.round(Number(won) / 1e5) / 10; }   // 원 → 백만원(소수 1자리)
function fmtNum(n) { return n == null ? "-" : Number(n).toLocaleString("ko-KR"); }
// 이미지 표기: 1.5억 · 2억 · 5천만 · 3천만 (표 안 짧은 금액)
function fmtShortWon(won) {
  if (won == null) return "-";
  if (won >= 1e8) { var e = Math.round(won / 1e7) / 10; return (e % 1 === 0 ? e.toFixed(0) : e) + "억"; }
  if (won >= 1e7 && won % 1e7 === 0) return (won / 1e7) + "천만";
  return fmtNum(Math.round(won / 1e4)) + "만";
}
// 이미지 표기: 합계 3억 5천만원 · 8천만원
function fmtKorWon(won) {
  if (!won) return "0원";
  var eok = Math.floor(won / 1e8), man = Math.round((won % 1e8) / 1e4), out = [];
  if (eok) out.push(eok + "억");
  if (man) out.push(man % 1000 === 0 ? (man / 1000) + "천만" : fmtNum(man) + "만");
  return out.join(" ") + "원";
}
function infoVal(c, re) {
  var arr = Array.isArray(c.company_info) ? c.company_info : [];
  for (var i = 0; i < arr.length; i++) { if (arr[i] && re.test(String(arr[i].label || ""))) return arr[i].value; }
  return null;
}
// 비고에서 첫 "M/D" 날짜를 찾아 기준일과의 D-day (못 찾으면 null)
function dDayFromNote(note, todayStr) {
  var m = String(note || "").match(/(\d{1,2})\/(\d{1,2})/);
  if (!m || !todayStr) return null;
  var y = parseInt(todayStr.slice(0, 4), 10), mo = parseInt(m[1], 10), d = parseInt(m[2], 10);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  var t0 = Date.UTC(y, parseInt(todayStr.slice(5, 7), 10) - 1, parseInt(todayStr.slice(8, 10), 10));
  var t1 = Date.UTC(y, mo - 1, d);
  var diff = Math.round((t1 - t0) / 86400e3);
  if (diff < -180) diff = Math.round((Date.UTC(y + 1, mo - 1, d) - t0) / 86400e3);   // 연말 → 다음 해 1월
  return diff;
}
function bizAge(c, baseYear) {
  if (!c.founded_year) return null;
  var months = (baseYear - c.founded_year) * 12 + (12 - (c.founded_month || 1));
  return Math.max(0, Math.round(months / 12 * 10) / 10);
}

// ── 화면용 데이터 만들기 (순수 함수 — 미리보기·실데이터가 같은 길을 탄다) ─────────────
//  companies · cases(agency_cases) · logs(activity_logs) → 기업별 줄
//  기준월보다 뒤인 기관현황 행(미리 등록한 다음 달 계획)은 진행률 계산에서 뺀다(CLAUDE.md 「미래 월 행」).
export function buildPipelineListRows(input) {
  var companies = input.companies || [], cases = input.cases || [], logs = input.logs || [];
  var Y = input.year, M = input.month, base = ym(Y, M);
  var parseLoan = input.parseLoanAmount || function(v) { var n = parseFloat(String(v || "").replace(/[^0-9.]/g, "")); return { won: isNaN(n) ? null : n * 1e4 }; };
  var byId = {}, byName = {};
  companies.forEach(function(c) { byId[c.id] = c; if (c.name) byName[c.name] = c; });

  var perCo = {};   // company_id → { agency → { latest, months: {ym: case} } }
  cases.forEach(function(cs) {
    var co = (cs.company_id && byId[cs.company_id]) || byName[cs.business_name];
    if (!co) return;
    var k = ym(cs.year || 0, cs.month || 0);
    if (k > base) return;
    var g = cs.agency_group || "기타";
    var a = (perCo[co.id] = perCo[co.id] || {});
    var slot = (a[g] = a[g] || { latest: null, months: {} });
    if (!slot.months[k] || newer(cs, slot.months[k])) slot.months[k] = cs;
    if (newer(cs, slot.latest)) slot.latest = cs;
  });

  var logsBy = {};
  logs.forEach(function(l) { if (l.company_id) (logsBy[l.company_id] = logsBy[l.company_id] || []).push(l); });

  var rows = [];
  Object.keys(perCo).forEach(function(cid) {
    var c = byId[cid], ag = perCo[cid];
    // 기준 연도에 기관현황이 한 건도 없으면 관리 대상에서 뺀다(작년에 끝난 업체가 섞이지 않게)
    var activeThisYear = Object.keys(ag).some(function(g) { return Object.keys(ag[g].months).some(function(k) { return Math.floor(k / 100) === Y; }); });
    if (!activeThisYear) return;
    var agencies = Object.keys(ag).map(function(g) {
      var latest = ag[g].latest, b = statusBucket(latest.status);
      var hist = [7, 6, 5, 4, 3, 2, 1, 0].map(function(n) {
        var p = prevYm(Y, M, n), hc = null;
        // 그 달에 행이 없으면 그 달 이전의 가장 최근 상태를 이어서 보여준다(매달 줄을 안 만드는 기관이 많다)
        Object.keys(ag[g].months).forEach(function(k) { k = Number(k); if (k <= ym(p.year, p.month) && (!hc || newer(ag[g].months[k], hc))) hc = ag[g].months[k]; });
        return { year: p.year, month: p.month, bucket: hc ? statusBucket(hc.status) : null, status: hc ? hc.status : null, current: n === 0 };
      });
      return { group: g, short: agencyLabelFor(g, latest.region || c.region), status: latest.status || "", bucket: b, latest: latest, history: hist,
        isThisMonth: latest.year === Y && latest.month === M };
    });
    // 진행 많이 된 기관부터. 부결은 앞, 보류는 뒤.
    // 기관 순서는 고정(소진공→신보→기보→재단→중진공→…) — 줄마다 같은 자리에 같은 기관이 와야 눈으로 훑기 쉽다.
    agencies.sort(function(a, b) {
      function w(x) { var i = AGENCY_ORDER.indexOf(x.group); return i < 0 ? 99 : i; }
      return w(a) - w(b) || (a.group < b.group ? -1 : 1);
    });

    var flags = creditFlags(c.credit_flags);
    var missingDocs = splitList(c.requested_docs).filter(function(d) { return splitList(c.received_docs).indexOf(d) < 0; });
    var rejected = agencies.filter(function(a) { return a.bucket.id === "reject" && a.isThisMonth; });
    var surveyDue = agencies.filter(function(a) { return a.status === "실태 조사 예정"; });
    var parseFin = input.parseFinanceNum || function(v) { var n = parseFloat(String(v || "").replace(/[^0-9.-]/g, "")); return isNaN(n) ? null : n; };
    var opRaw = infoVal(c, /영업이익/), op = opRaw == null ? null : parseFin(opRaw);
    var r24 = c.revenue_2024, r25 = c.revenue_2025;
    var revChange = (r24 && r25) ? Math.round((r25 - r24) / r24 * 1000) / 10 : null;

    var issues = [];
    if (flags.length) issues.push({ text: flags.join("·") + " 확인", tone: "red" });
    rejected.forEach(function(a) { issues.push({ text: a.short + " 부결", tone: "red" }); });
    surveyDue.forEach(function(a) {
      var dd = dDayFromNote(a.latest.notes, input.today);
      issues.push({ text: dd != null && dd >= 0 ? "실태조사 D-" + (dd === 0 ? "day" : dd) : a.short + " 실태조사 예정", tone: "amber" });
    });
    if (missingDocs.length === 1) issues.push({ text: missingDocs[0] + " 필요", tone: "blue" });
    else if (missingDocs.length > 1) issues.push({ text: "서류 미제출 " + missingDocs.length, tone: "blue" });
    if (revChange != null && revChange <= -20) issues.push({ text: "매출 " + revChange + "%", tone: "blue" });

    var badge = (flags.length || rejected.length) ? "위험" : (missingDocs.length || (revChange != null && revChange <= -20) || surveyDue.length) ? "주의" : "정상";

    // 비고 = 이번 달(없으면 가장 최근) 기관현황 비고 중 가장 최근 것 → 없으면 기업 현재상태 코멘트
    var noteCase = null;
    agencies.forEach(function(a) { if (a.latest.notes && newer(a.latest, noteCase)) noteCase = a.latest; });
    var note = noteCase ? noteCase.notes : (c.status_comment || c.issue || "");
    var lastAt = noteCase ? (noteCase.updated_at || noteCase.created_at) : (c.status_comment_at || c.updated_at);
    var lastBy = noteCase ? (noteCase.assignee || "") : (c.status_comment_by || "");

    var myLogs = (logsBy[cid] || []).slice().sort(function(a, b) { return ts(b.created_at) - ts(a.created_at); }).slice(0, 3);

    var loans = (Array.isArray(c.loans) ? c.loans : []).filter(function(l) { return !(l && l.status === "rejected"); }).map(function(l) {
      var p = parseLoan(l && l.amount);
      return { name: (l && (l.name || l.agency_group)) || "기대출", category: (l && l.category) || "", won: p.won, raw: l && l.amount };
    });
    var loanTotal = loans.reduce(function(s, l) { return s + (l.won || 0); }, 0);
    // 기대출 아래 "진행 중: 기보 약정 3억 · 신보 실태조사 2억 신청" — 진행~약정 단계의 신청금액(원문 그대로)
    var inFlight = agencies.filter(function(a) { return ["doing", "review", "survey", "approve", "sign"].indexOf(a.bucket.id) >= 0 && a.latest.request_amount; })
      .map(function(a) { return a.short + " " + a.bucket.label + " " + String(a.latest.request_amount).trim() + (a.bucket.id === "sign" || a.bucket.id === "approve" ? "" : " 신청"); });
    var hasEmp = c.employee_count != null && c.employee_count !== "";
    var smallLimit = /제조|건설|운수|광업/.test(String(c.industry || "")) ? 10 : 5;   // 소상공인 법정 기준(상시근로자)
    var scale = hasEmp ? (Number(c.employee_count) < smallLimit ? "소상공인" : "중소기업") : "";
    var finYear = c.revenue_2025 ? 2025 : c.revenue_2024 ? 2024 : c.revenue_2023 ? 2023 : null;
    var proofDocs = splitList(c.received_docs).filter(function(d) { return /재무|부가세|매출|소득|손익/.test(d); });

    rows.push({
      id: cid, company: c, name: c.name, badge: badge,
      sub: [c.representative, c.type, c.industry].filter(Boolean).join(" · "),
      bizNo: c.business_number || "", assignee: c.assignee || "",
      agencies: agencies, issues: issues, note: note, lastAt: lastAt, lastBy: lastBy,
      flags: flags, missingDocs: missingDocs, rejectedCount: rejected.length,
      revenue: [{ y: 2023, v: toMillion(c.revenue_2023) }, { y: 2024, v: toMillion(c.revenue_2024) }, { y: 2025, v: toMillion(c.revenue_2025) }],
      revChange: revChange, rev2024Change: (c.revenue_2023 && c.revenue_2024) ? Math.round((c.revenue_2024 - c.revenue_2023) / c.revenue_2023 * 1000) / 10 : null,
      age: bizAge(c, Y), loans: loans, loanTotal: loanTotal, logs: myLogs,
      focusGroup: noteCase ? (noteCase.agency_group || "기타") : (agencies[0] ? agencies[0].group : ""),
      op: op, inFlight: inFlight, scale: scale, finYear: finYear, proofDocs: proofDocs,
    });
  });
  if (!input.keepOrder) rows.sort(function(a, b) { return ts(b.lastAt) - ts(a.lastAt); });
  return rows;
}

export function summarize(rows, year, month) {
  var p = prevYm(year, month, 1);
  var s = { companies: rows.length, pairs: 0, inProgress: 0, inProgressPrev: 0, approved: 0, rejected: 0, issues: 0, credit: 0, docs: 0, rejectCo: 0 };
  var mid = ["doing", "review", "survey", "approve", "sign"];
  rows.forEach(function(r) {
    s.pairs += r.agencies.length;
    r.agencies.forEach(function(a) {
      if (mid.indexOf(a.bucket.id) >= 0) s.inProgress++;
      var ph = a.history[a.history.length - 2];   // 지난달 칸
      if (ph && ph.bucket && mid.indexOf(ph.bucket.id) >= 0 && ph.year === p.year && ph.month === p.month) s.inProgressPrev++;
      if (a.isThisMonth && (a.bucket.id === "approve" || a.bucket.id === "done")) s.approved++;
      if (a.isThisMonth && a.bucket.id === "reject") s.rejected++;
    });
    if (r.issues.length) s.issues++;
    if (r.flags.length) s.credit++;
    if (r.missingDocs.length) s.docs++;
    if (r.rejectedCount) s.rejectCo++;
  });
  return s;
}

// ── 작은 부품 ─────────────────────────────────────────────────────────────────
const C = { line: "#E5E7EB", sub: "#6B7280", ink: "#111827", bg: "#F5F6FA", card: "#FFFFFF", blue: "#2563EB" };
const FONT = "'Pretendard Variable', Pretendard, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif";

function Ring({ bucket, size, stroke, title }) {
  var sz = size || 58, sw = stroke || 6, r = (sz - sw) / 2, circ = 2 * Math.PI * r;
  var b = bucket || BUCKET_BY_ID.before;
  var pct = b.pct == null ? 0 : b.pct;
  var full = b.id === "done" || b.id === "reject";
  return (
    <svg width={sz} height={sz} viewBox={"0 0 " + sz + " " + sz} aria-label={title} style={{ display: "block" }}>
      <title>{title}</title>
      <circle cx={sz / 2} cy={sz / 2} r={r} fill="none" stroke="#EEF0F4" strokeWidth={sw} strokeDasharray={b.id === "hold" ? "3 4" : undefined} />
      {pct > 0 && <circle cx={sz / 2} cy={sz / 2} r={r} fill="none" stroke={b.color} strokeWidth={sw}
        strokeDasharray={full ? undefined : (circ * pct / 100) + " " + circ} strokeLinecap="round"
        transform={"rotate(-90 " + sz / 2 + " " + sz / 2 + ")"} />}
      <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle" fontSize={sz > 60 ? 16 : 13} fontWeight="700" fill={C.ink} fontFamily={FONT}>
        {b.pct == null ? "보류" : pct + "%"}
      </text>
    </svg>
  );
}

function Chip({ text, tone }) {
  var map = { red: ["#FEF2F2", "#DC2626"], amber: ["#FEF3C7", "#B45309"], blue: ["#EEF2FF", "#4338CA"], green: ["#ECFDF5", "#15803D"], gray: ["#F3F4F6", "#4B5563"] };
  var t = map[tone] || map.gray;
  return <span style={{ display: "inline-block", background: t[0], color: t[1], fontSize: 12, fontWeight: 700, padding: "3px 8px", borderRadius: 6, marginRight: 6, marginBottom: 4 }}>{text}</span>;
}
function Badge({ kind }) {
  var m = { "위험": ["#FEF2F2", "#DC2626"], "주의": ["#FEF3C7", "#B45309"], "정상": ["#ECFDF5", "#15803D"] }[kind];
  return <span style={{ background: m[0], color: m[1], fontSize: 11, fontWeight: 700, padding: "2px 7px", borderRadius: 5, marginLeft: 8, verticalAlign: 2 }}>{kind}</span>;
}
function Avatar({ name }) {
  return <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 20, height: 20, borderRadius: 10, background: "#EEF2FF", color: "#4338CA", fontSize: 11, fontWeight: 700, marginRight: 6 }}>{String(name || "?").slice(0, 1)}</span>;
}
function Panel({ title, right, children, style }) {
  return (
    <div style={Object.assign({ background: C.card, border: "1px solid " + C.line, borderRadius: 12, padding: "16px 18px" }, style)}>
      {(title || right) && <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 12 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: C.ink }}>{title}</div>
        <div style={{ fontSize: 12, color: C.sub, fontWeight: 600 }}>{right}</div>
      </div>}
      {children}
    </div>
  );
}
function Select({ value, onChange, options, width }) {
  return (
    <select value={value} onChange={function(e) { onChange(e.target.value); }}
      style={{ height: 38, minWidth: width || 90, border: "1px solid " + C.line, borderRadius: 8, padding: "0 10px", fontSize: 13, fontWeight: 600, background: "#fff", fontFamily: FONT }}>
      {options.map(function(o) { var v = typeof o === "string" ? o : o.value; var l = typeof o === "string" ? o : o.label; return <option key={v} value={v}>{l}</option>; })}
    </select>
  );
}

function RevenueBars({ data }) {
  var max = Math.max.apply(null, data.map(function(d) { return d.v || 0; }).concat([1]));
  return (
    <>
    <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-around", height: 150, borderBottom: "1px solid " + C.line, paddingTop: 10 }}>
      {data.map(function(d, i) {
        var h = d.v ? Math.max(6, d.v / max * 110) : 0;
        return (
          <div key={d.y} style={{ textAlign: "center", width: 70 }}>
            <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>{d.v == null ? "-" : fmtNum(d.v)}</div>
            <div style={{ height: h, width: 36, margin: "0 auto", background: i === data.length - 1 ? C.blue : "#A5B4FC", borderRadius: "4px 4px 0 0" }} />
          </div>
        );
      })}
    </div>
    <div style={{ display: "flex", justifyContent: "space-around" }}>
      {data.map(function(d) { return <div key={d.y} style={{ width: 70, textAlign: "center", fontSize: 12, color: C.sub, marginTop: 6 }}>{d.y}</div>; })}
    </div>
    </>
  );
}

function CompanyDetail({ row, tab, setTab }) {
  var c = row.company;
  var [allHist, setAllHist] = useState(false);
  var ag = row.agencies.find(function(a) { return a.group === tab; }) || row.agencies[0];
  var info = [
    ["사업자등록번호", row.bizNo || "-"], ["대표자", c.representative || "-"],
    ["형태 · 창구", [c.type, row.scale].filter(Boolean).join(" · ") || "-"], ["업종", c.industry || "-"],
    ["업력", row.age == null ? "-" : row.age + "년"], ["재무 기준연도", row.finYear || "-"],
    ["매출 증빙", row.proofDocs.length ? row.proofDocs.join(" / ") : (row.missingDocs.length ? "미제출 " + row.missingDocs.join(", ") : "-")],
    ["상태", c.status_comment || c.issue || "-"],
  ];
  var hist = ag ? (allHist ? ag.history : ag.history.slice(-4)) : [];
  var prev = ag && ag.history[ag.history.length - 2], cur = ag && ag.history[ag.history.length - 1];
  var stepDiff = (prev && cur && prev.bucket && cur.bucket && prev.bucket.pct != null && cur.bucket.pct != null) ? PROGRESS_ORDER.indexOf(cur.bucket.id) - PROGRESS_ORDER.indexOf(prev.bucket.id) : null;
  function pctChip(label, v) { return v == null ? null : <Chip text={label + " " + (v >= 0 ? "▲ " : "▼ ") + Math.abs(v) + "%"} tone={v >= 0 ? "green" : "red"} />; }
  return (
    <div style={{ background: "#F8F9FC", borderTop: "1px solid " + C.line, padding: "18px 22px 22px" }}>
      <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 12 }}>기업 상세</div>
      <div style={{ display: "grid", gridTemplateColumns: "1.35fr 1fr 1fr", gap: 14 }}>
        <Panel title="기본 정보">
          {info.map(function(kv) {
            return <div key={kv[0]} style={{ display: "flex", fontSize: 13, padding: "5px 0" }}>
              <div style={{ width: 118, color: C.sub, flexShrink: 0 }}>{kv[0]}</div><div style={{ fontWeight: 700, color: C.ink }}>{kv[1]}</div></div>;
          })}
        </Panel>
        <Panel title="매출 추이" right="단위 백만원">
          <RevenueBars data={row.revenue} />
          <div style={{ marginTop: 10 }}>
            {pctChip("2024", row.rev2024Change)}
            {pctChip("2025", row.revChange)}
            {row.op != null && <Chip text={"영업이익 " + (row.finYear || "") + " " + (row.op >= 0 ? "+" : "") + fmtNum(Math.round(row.op / 1e6)) + "백만"} tone="gray" />}
          </div>
        </Panel>
        <Panel title="기대출 현황" right={row.loans.length ? <span style={{ color: C.ink, fontWeight: 800 }}>합계 {fmtKorWon(row.loanTotal)}</span> : ""}>
          {row.loans.length === 0 && <div style={{ fontSize: 13, color: C.sub }}>입력된 기대출이 없습니다.</div>}
          {row.loans.map(function(l, i) {
            return <div key={i} style={{ display: "flex", alignItems: "center", fontSize: 13, padding: "10px 0", borderBottom: "1px solid #F1F2F5" }}>
              <div style={{ width: 84, fontWeight: 800 }}>{l.name}</div>
              <div style={{ flex: 1, color: C.sub }}>{l.category}</div>
              <div style={{ fontWeight: 800 }}>{l.won == null ? (l.raw || "확인 필요") : fmtShortWon(l.won)}</div>
            </div>;
          })}
          {row.inFlight.length > 0 && <div style={{ fontSize: 12, color: C.sub, marginTop: 12 }}>진행 중: {row.inFlight.join(" · ")}</div>}
        </Panel>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1.9fr 1fr", gap: 14, marginTop: 20 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
            <div style={{ fontSize: 14, fontWeight: 800, marginRight: 8 }}>월별 진행 이력</div>
            {row.agencies.map(function(a) {
              var on = ag && a.group === ag.group;
              return <button key={a.group} onClick={function() { setTab(a.group); }}
                style={{ border: "1px solid " + (on ? C.blue : C.line), background: on ? C.blue : "#fff", color: on ? "#fff" : C.ink, borderRadius: 16, padding: "6px 13px", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: FONT }}>{a.short}</button>;
            })}
          </div>
          {ag && <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            {hist.map(function(h, i) {
              return <React.Fragment key={h.year + "-" + h.month}>
                {i > 0 && <span style={{ color: "#9CA3AF", fontSize: 16 }}>→</span>}
                <div style={{ width: 128, textAlign: "center", background: "#fff", border: (h.current ? 2 : 1) + "px solid " + (h.current ? C.blue : C.line), borderRadius: 12, padding: "12px 0 14px" }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: h.current ? C.blue : C.ink, marginBottom: 8 }}>{h.month}월{h.current ? " (현재)" : ""}</div>
                  <div style={{ display: "flex", justifyContent: "center" }}>{h.bucket ? <Ring bucket={h.bucket} size={70} stroke={7} title={h.status} /> : <div style={{ height: 70, lineHeight: "70px", fontSize: 12, color: "#9CA3AF" }}>기록 없음</div>}</div>
                  <div style={{ fontSize: 13, fontWeight: 700, marginTop: 8, color: h.bucket ? h.bucket.text : "#9CA3AF" }}>{h.bucket ? h.bucket.label : "-"}</div>
                </div>
              </React.Fragment>;
            })}
            <div style={{ marginLeft: 10 }}>
              <div style={{ fontSize: 12, color: C.sub }}>지난달 대비</div>
              <div style={{ fontSize: 17, fontWeight: 800, color: stepDiff > 0 ? "#15803D" : stepDiff < 0 ? "#DC2626" : C.ink, margin: "4px 0 14px" }}>
                {stepDiff == null ? "-" : stepDiff > 0 ? "+" + stepDiff + "단계 ▲" : stepDiff < 0 ? stepDiff + "단계 ▼" : "변동 없음"}
              </div>
              <span onClick={function() { setAllHist(!allHist); }} style={{ fontSize: 13, fontWeight: 700, color: "#1D4ED8", textDecoration: "underline", cursor: "pointer" }}>{allHist ? "최근 4개월만" : "이전 기록 더보기"}</span>
            </div>
          </div>}
        </div>
        <div>
          <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 12 }}>최근 진행 기록</div>
          <div style={{ background: "#fff", border: "1px solid " + C.line, borderRadius: 12, padding: "4px 14px" }}>
            {row.logs.length === 0 && <div style={{ fontSize: 13, color: C.sub, padding: "12px 0" }}>최근 90일 기록이 없습니다.</div>}
            {row.logs.map(function(l, i) {
              return <div key={l.id || i} style={{ display: "flex", fontSize: 13, padding: "12px 0", borderBottom: i < row.logs.length - 1 ? "1px solid #F1F2F5" : "none" }}>
                <div style={{ width: 52, fontWeight: 700, flexShrink: 0 }}>{mmdd(l.created_at)}</div>
                <div style={{ flex: 1, color: C.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={l.memo}>{l.memo || l.log_type}</div>
                <div style={{ color: C.sub, marginLeft: 8, flexShrink: 0 }}>{l.logged_by}</div>
              </div>;
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

function CompanyRow({ row, open, onToggle, onSelect, showAll, onShowAll }) {
  // 그래프를 누르면 그 기관 이력을 연다. 상세가 열려 있으면 기관만 바꾼다.
  var [selGroup, setSelGroup] = useState(row.focusGroup || (row.agencies[0] ? row.agencies[0].group : ""));
  function pickRing(g) { setSelGroup(g); if (!open) onToggle(); }
  var maxRings = 5;
  var list = showAll ? row.agencies : row.agencies.slice(0, maxRings);
  var more = row.agencies.length - list.length;
  var border = row.badge === "위험" ? "#FCA5A5" : open ? "#C7D2FE" : C.line;
  return (
    <div style={{ background: C.card, border: "1px solid " + border, borderRadius: 14, marginBottom: 10, overflow: "hidden" }}>
      <div style={{ display: "grid", gridTemplateColumns: "270px 1fr 330px", minHeight: 140 }}>
        <div style={{ padding: "18px 20px", borderRight: "1px solid #F1F2F5" }}>
          <div style={{ fontSize: 17, fontWeight: 800 }}>
            <span onClick={function() { onSelect && onSelect(row.company); }} style={{ cursor: onSelect ? "pointer" : "default", borderBottom: "1px solid transparent" }} title="기업상세 열기">{row.name}</span>
            <Badge kind={row.badge} />
          </div>
          <div style={{ fontSize: 13, color: C.sub, marginTop: 6 }}>{row.sub}</div>
          <div style={{ fontSize: 13, color: C.sub, marginTop: 2 }}>{row.bizNo}</div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 14 }}>
            <div style={{ fontSize: 13, display: "flex", alignItems: "center" }}><Avatar name={row.assignee} />담당 {row.assignee || "-"}</div>
            <button onClick={onToggle} style={{ border: "1px solid " + C.line, background: "#fff", borderRadius: 8, padding: "6px 10px", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: FONT }}>{open ? "상세 닫기 ⌃" : "상세 · 이력 ⌄"}</button>
          </div>
        </div>
        {/* 2026-12-30 "밀려서 안 맞는다" 지적 — 1425px 화면에서 5번째 그래프·전체보기가 다음 줄로 밀려 그 줄만 2배로 높아졌다.
            → 접힌 상태(최대 5개)는 한 줄 고정(nowrap)·칸 68px 고정(줄마다 같은 자리), 전체보기에서만 92px·줄바꿈.
            → 'N월 기준' 줄은 항상 자리를 잡아(visibility) 그래프 칸 높이를 같게. */}
        <div style={{ display: "flex", alignItems: "flex-start", alignContent: "center", gap: 6, padding: "10px 14px", flexWrap: showAll ? "wrap" : "nowrap", minWidth: 0 }}>
          {list.map(function(a) {
            var sel = open && a.group === selGroup;
            return (
              <div key={a.group} onClick={function() { pickRing(a.group); }} title={a.group + " · " + (a.status || "상태 없음") + " · " + (a.latest.year || "") + "년 " + (a.latest.month || "") + "월"}
                style={{ flex: "0 0 " + (showAll ? 92 : 68) + "px", boxSizing: "border-box", textAlign: "center", padding: "10px 0", borderRadius: 10, cursor: "pointer", border: "2px solid " + (sel ? "#3B82F6" : "transparent"), background: sel ? "#EFF6FF" : "transparent" }}>
                <div style={{ display: "flex", justifyContent: "center" }}><Ring bucket={a.bucket} title={a.status} /></div>
                <div style={{ fontSize: 13, fontWeight: 700, marginTop: 6, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.short}</div>
                <div style={{ fontSize: 12, fontWeight: 700, color: a.bucket.text, whiteSpace: "nowrap" }}>{a.bucket.label}</div>
                <div style={{ fontSize: 10, color: "#9CA3AF", visibility: a.isThisMonth ? "hidden" : "visible", whiteSpace: "nowrap" }}>{a.latest.month}월 기준</div>
              </div>
            );
          })}
          {more > 0 && <div onClick={onShowAll} style={{ flex: "0 0 64px", boxSizing: "border-box", height: 110, marginTop: 8, border: "1.5px dashed #CBD5E1", borderRadius: 10, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", cursor: "pointer", color: C.blue }}>
            <div style={{ fontSize: 18, fontWeight: 800 }}>+{more}</div><div style={{ fontSize: 12, fontWeight: 700 }}>전체보기</div></div>}
          {row.agencies.length === 0 && <div style={{ fontSize: 13, color: C.sub }}>기관 진행 없음</div>}
        </div>
        <div style={{ padding: "18px 20px", borderLeft: "1px solid #F1F2F5", display: "flex", flexDirection: "column" }}>
          <div>{row.issues.length ? row.issues.slice(0, 3).map(function(t, i) { return <Chip key={i} text={t.text} tone={t.tone} />; }) : <Chip text="이슈 없음" tone="gray" />}</div>
          <div style={{ fontSize: 13, color: "#374151", lineHeight: 1.55, marginTop: 4, flex: 1, display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }} title={row.note}>{row.note || "비고 없음"}</div>
          <div style={{ fontSize: 12, color: "#9CA3AF", marginTop: 8 }}>최근 업데이트 {mmdd(row.lastAt) || "-"}{row.lastBy ? " · " + row.lastBy : ""}</div>
        </div>
      </div>
      {open && <CompanyDetail row={row} tab={selGroup} setTab={setSelGroup} />}
    </div>
  );
}

function Kpi({ label, value, unit, sub, tone }) {
  var red = tone === "red";
  var col = tone === "blue" ? C.blue : tone === "green" ? "#15803D" : red ? "#DC2626" : C.ink;
  return (
    <div style={{ flex: 1, background: red ? "#FFF5F5" : C.card, border: "1px solid " + (red ? "#FECACA" : C.line), borderRadius: 14, padding: "18px 20px" }}>
      <div style={{ fontSize: 13, color: red ? "#DC2626" : C.sub, fontWeight: 600 }}>{label}</div>
      <div style={{ fontSize: 28, fontWeight: 800, color: col, margin: "6px 0 4px" }}>{fmtNum(value)}<span style={{ fontSize: 14, fontWeight: 600, color: C.sub, marginLeft: 4 }}>{unit}</span></div>
      <div style={{ fontSize: 12, color: red ? "#DC2626" : C.sub }}>{sub}</div>
    </div>
  );
}

// ── 본체 ──────────────────────────────────────────────────────────────────────
//  props
//   · data            — {companies, cases, logs} 를 직접 넘기면 DB 를 부르지 않는다(미리보기)
//   · companies       — App 의 companies 상태(실화면)
//   · fetchAllRows    — App 의 전체조회 함수(1000행 상한 회피). 실화면에서만 쓴다
//   · parseLoanAmount — App 의 기대출 금액 해석 함수
//   · myName, assignees, onSelect(company), onSwitchToBoard, today ("YYYY-MM-DD")
export default function PipelineListView(props) {
  var today = props.today || new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  var nowY = parseInt(today.slice(0, 4), 10), nowM = parseInt(today.slice(5, 7), 10);
  var [baseKey, setBaseKey] = useState(nowY + "-" + nowM);
  var Y = parseInt(baseKey.split("-")[0], 10), M = parseInt(baseKey.split("-")[1], 10);

  var [loaded, setLoaded] = useState(props.data ? { cases: props.data.cases, logs: props.data.logs } : null);
  var [loadErr, setLoadErr] = useState("");
  var fetchAll = props.fetchAllRows, hasData = !!props.data;
  useEffect(function() {
    if (hasData || !fetchAll) return;
    var alive = true;
    var since = new Date(Date.now() - 90 * 86400e3).toISOString();
    Promise.all([
      fetchAll("agency_cases", "id,company_id,business_name,agency_group,status,year,month,notes,assignee,request_amount,region,updated_at,created_at", {
        build: function(q) { return q.is("deleted_at", null).gte("year", Y - 1); }, label: "기관현황(리스트형)" }),
      fetchAll("activity_logs", "id,company_id,log_type,memo,logged_by,created_at", {
        build: function(q) { return q.gte("created_at", since); }, label: "진행 기록(리스트형)" }),
    ]).then(function(rs) {
      if (!alive) return;
      if (!rs[0].data) { setLoadErr("기관현황을 불러오지 못했습니다."); return; }
      setLoaded({ cases: rs[0].data, logs: rs[1].data || [] });
    });
    return function() { alive = false; };
  }, [hasData, fetchAll, Y]);

  var companies = hasData ? props.data.companies : (props.companies || []);
  var parseLoan = props.parseLoanAmount, parseFin = props.parseFinanceNum, keepOrder = !!props.keepOrder;
  var rows = useMemo(function() {
    if (!loaded) return [];
    return buildPipelineListRows({ companies: companies, cases: loaded.cases, logs: loaded.logs, year: Y, month: M, today: today, parseLoanAmount: parseLoan, parseFinanceNum: parseFin, keepOrder: keepOrder });
  }, [companies, loaded, Y, M, today, parseLoan, parseFin, keepOrder]);
  var sum = useMemo(function() { return summarize(rows, Y, M); }, [rows, Y, M]);

  var [q, setQ] = useState("");
  var [fAssignee, setFAssignee] = useState("전체");
  var [fAgency, setFAgency] = useState("전체");
  var [fBucket, setFBucket] = useState("전체");
  var [onlyIssue, setOnlyIssue] = useState(false);
  var [onlyMine, setOnlyMine] = useState(false);
  var [pageSize, setPageSize] = useState("5");
  var [page, setPage] = useState(1);
  // 여러 줄을 동시에 펼칠 수 있다(이미지처럼 위 두 줄을 같이 펼쳐 비교).
  var [openIds, setOpenIds] = useState(function() { var o = {}; (props.initialOpenIds || []).forEach(function(id) { o[id] = true; }); return o; });
  // 🔤 이미지와 같은 글꼴(Pretendard). 이 화면에서만 쓰고, 못 불러오면 맑은 고딕으로 그린다.
  useEffect(function() {
    if (document.getElementById("pretendard-font")) return;
    var l = document.createElement("link");
    l.id = "pretendard-font"; l.rel = "stylesheet";
    l.href = "https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css";
    document.head.appendChild(l);
  }, []);
  var [showAllIds, setShowAllIds] = useState({});

  var assigneeOpts = useMemo(function() {
    if (props.assignees && props.assignees.length) return props.assignees;
    var set = {}; rows.forEach(function(r) { splitList(r.assignee).forEach(function(a) { set[a] = 1; }); });
    return Object.keys(set).sort();
  }, [props.assignees, rows]);
  var agencyOpts = useMemo(function() {
    var set = {}; rows.forEach(function(r) { r.agencies.forEach(function(a) { set[a.group] = 1; }); });
    return Object.keys(set).sort();
  }, [rows]);

  var filtered = useMemo(function() {
    var qq = q.trim().replace(/-/g, "");
    return rows.filter(function(r) {
      if (qq) {
        var hay = [r.name, r.company.representative, r.bizNo, r.assignee].join(" ").replace(/-/g, "");
        if (hay.indexOf(qq) < 0) return false;
      }
      if (fAssignee !== "전체" && splitList(r.assignee).indexOf(fAssignee) < 0) return false;
      if (fAgency !== "전체" && !r.agencies.some(function(a) { return a.group === fAgency; })) return false;
      if (fBucket !== "전체" && !r.agencies.some(function(a) { return a.bucket.id === fBucket && (fAgency === "전체" || a.group === fAgency); })) return false;
      if (onlyIssue && !r.issues.length) return false;
      if (onlyMine && props.myName && splitList(r.assignee).indexOf(props.myName) < 0) return false;
      return true;
    });
  }, [rows, q, fAssignee, fAgency, fBucket, onlyIssue, onlyMine, props.myName]);

  var ps = parseInt(pageSize, 10), pages = Math.max(1, Math.ceil(filtered.length / ps));
  var curPage = Math.min(page, pages);
  var pageRows = filtered.slice((curPage - 1) * ps, curPage * ps);

  var monthOpts = [];
  for (var i = 0; i < 12; i++) { var p = prevYm(nowY, nowM, i); monthOpts.push({ value: p.year + "-" + p.month, label: p.year + "년 " + p.month + "월" }); }

  function resetPage(fn) { return function(v) { fn(v); setPage(1); }; }
  var toggleBtn = function(on, label, onClick, danger) {
    return <button onClick={onClick} style={{ height: 38, padding: "0 14px", borderRadius: 19, cursor: "pointer", fontSize: 13, fontWeight: 700, fontFamily: FONT,
      border: "1px solid " + (on ? (danger ? "#F87171" : C.blue) : (danger ? "#FECACA" : C.line)),
      background: on ? (danger ? "#FEF2F2" : "#EFF6FF") : (danger ? "#FFF5F5" : "#fff"), color: danger ? "#DC2626" : (on ? C.blue : C.ink) }}>{label}</button>;
  };

  return (
    <div style={{ fontFamily: FONT, color: C.ink, background: C.bg, padding: "26px 28px", minHeight: "100%" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 18 }}>
        <div>
          <div style={{ fontSize: 26, fontWeight: 800 }}>기업별 기관 진행현황</div>
          <div style={{ fontSize: 13, color: C.sub, marginTop: 6 }}>기업 1곳 = 1줄 · 기관별 진행률을 원형 그래프로 확인 · 그래프를 누르면 월별 이력이 열립니다</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ display: "flex", background: "#E9EBF1", borderRadius: 10, padding: 3 }}>
            <button style={{ border: "none", background: "#fff", borderRadius: 8, padding: "8px 16px", fontSize: 13, fontWeight: 800, boxShadow: "0 1px 2px rgba(0,0,0,.08)", fontFamily: FONT }}>리스트형</button>
            <button onClick={props.onSwitchToBoard} style={{ border: "none", background: "transparent", borderRadius: 8, padding: "8px 16px", fontSize: 13, fontWeight: 600, color: C.sub, cursor: props.onSwitchToBoard ? "pointer" : "default", fontFamily: FONT }}>단계형(기존)</button>
          </div>
          <span style={{ fontSize: 13, color: C.sub }}>기준월</span>
          <Select value={baseKey} onChange={function(v) { setBaseKey(v); setPage(1); setOpenIds({}); }} options={monthOpts} width={140} />
        </div>
      </div>

      {loadErr && <div style={{ background: "#FEF2F2", color: "#B91C1C", padding: 12, borderRadius: 10, marginBottom: 12, fontSize: 13 }}>{loadErr}</div>}
      {!loaded && !loadErr && <div style={{ padding: 40, textAlign: "center", color: C.sub }}>불러오는 중…</div>}

      {loaded && <>
        <div style={{ display: "flex", gap: 14, marginBottom: 14 }}>
          <Kpi label="관리 기업" value={sum.companies} unit="곳" sub={"기관 진행 건 " + fmtNum(sum.pairs) + "건"} />
          <Kpi label={M + "월 진행 중 (진행~약정)"} value={sum.inProgress} unit="건" tone="blue" sub={"지난달 대비 " + (sum.inProgress - sum.inProgressPrev >= 0 ? "+" : "") + (sum.inProgress - sum.inProgressPrev) + "건"} />
          <Kpi label={M + "월 승인 · 완료"} value={sum.approved} unit="건" tone="green" sub={"부결 " + sum.rejected + "건"} />
          <Kpi label="확인 필요 이슈" value={sum.issues} unit="곳" tone="red" sub={"연체·체납 " + sum.credit + " · 서류 미제출 " + sum.docs + " · 부결 " + sum.rejectCo} />
        </div>

        <div style={{ background: C.card, border: "1px solid " + C.line, borderRadius: 14, padding: 14, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
          <input value={q} onChange={function(e) { setQ(e.target.value); setPage(1); }} placeholder="🔍 업체명 · 대표자 · 사업자번호 · 담당자 검색"
            style={{ flex: "1 1 320px", height: 38, border: "1px solid " + C.line, borderRadius: 8, padding: "0 12px", fontSize: 13, fontFamily: FONT }} />
          <span style={{ fontSize: 13, color: C.sub }}>담당자</span>
          <Select value={fAssignee} onChange={resetPage(setFAssignee)} options={["전체"].concat(assigneeOpts)} />
          <span style={{ fontSize: 13, color: C.sub }}>기관</span>
          <Select value={fAgency} onChange={resetPage(setFAgency)} options={[{ value: "전체", label: "전체" }].concat(agencyOpts.map(function(g) { return { value: g, label: agencyShort(g) }; }))} width={120} />
          <span style={{ fontSize: 13, color: C.sub }}>단계</span>
          <Select value={fBucket} onChange={resetPage(setFBucket)} options={[{ value: "전체", label: "전체" }].concat(BUCKETS.map(function(b) { return { value: b.id, label: b.label }; }))} />
          {toggleBtn(onlyIssue, "⚠ 이슈 있는 기업만", function() { setOnlyIssue(!onlyIssue); setPage(1); }, true)}
          {toggleBtn(onlyMine, "내 담당만", function() { setOnlyMine(!onlyMine); setPage(1); })}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 12, color: C.sub, marginBottom: 12, flexWrap: "wrap" }}>
          <b style={{ color: C.ink }}>진행률 기준</b>
          {BUCKETS.map(function(b) { return <span key={b.id}><span style={{ display: "inline-block", width: 9, height: 9, borderRadius: 5, background: b.color, marginRight: 5 }} />{b.label}{b.pct != null && b.id !== "reject" ? " " + b.pct + "%" : ""}</span>; })}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "270px 1fr 330px", fontSize: 13, fontWeight: 700, color: "#374151", padding: "0 0 8px" }}>
          <div style={{ paddingLeft: 20 }}>기업 정보</div><div style={{ paddingLeft: 18 }}>기관별 진행률 · {M}월 기준 (최대 5개, 초과 시 전체보기)</div><div style={{ paddingLeft: 20 }}>이슈 · 비고</div>
        </div>

        {pageRows.length === 0 && <div style={{ background: "#fff", border: "1px solid " + C.line, borderRadius: 14, padding: 40, textAlign: "center", color: C.sub }}>조건에 맞는 기업이 없습니다.</div>}
        {pageRows.map(function(r) {
          return <CompanyRow key={r.id} row={r} open={!!openIds[r.id]}
            onToggle={function() { var n = Object.assign({}, openIds); if (n[r.id]) delete n[r.id]; else n[r.id] = true; setOpenIds(n); }}
            onSelect={props.onSelect}
            showAll={!!showAllIds[r.id]} onShowAll={function() { var n = Object.assign({}, showAllIds); n[r.id] = true; setShowAllIds(n); }} />;
        })}

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 16, fontSize: 13, color: C.sub }}>
          <div>{fmtNum(filtered.length)}곳 중 {filtered.length ? ((curPage - 1) * ps + 1) + "–" + Math.min(curPage * ps, filtered.length) : 0}번째</div>
          <div style={{ display: "flex", gap: 6 }}>
            <PageBtn label="‹" onClick={function() { setPage(Math.max(1, curPage - 1)); }} />
            {pageNumbers(curPage, pages).map(function(n, i) { return n === "…" ? <span key={"e" + i} style={{ padding: "8px 4px" }}>…</span> : <PageBtn key={n} label={n} on={n === curPage} onClick={function() { setPage(n); }} />; })}
            <PageBtn label="›" onClick={function() { setPage(Math.min(pages, curPage + 1)); }} />
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>표시 개수 <Select value={pageSize} onChange={resetPage(setPageSize)} options={[{ value: "5", label: "5개씩" }, { value: "10", label: "10개씩" }, { value: "20", label: "20개씩" }, { value: "50", label: "50개씩" }]} /></div>
        </div>
      </>}
    </div>
  );
}

function pageNumbers(cur, total) {
  if (total <= 7) { var a = []; for (var i = 1; i <= total; i++) a.push(i); return a; }
  var out = [1];
  if (cur > 3) out.push("…");
  for (var j = Math.max(2, cur - 1); j <= Math.min(total - 1, cur + 1); j++) out.push(j);
  if (cur < total - 2) out.push("…");
  out.push(total);
  return out;
}
function PageBtn({ label, on, onClick }) {
  return <button onClick={onClick} style={{ minWidth: 40, height: 40, borderRadius: 10, border: "1px solid " + (on ? C.blue : C.line), background: on ? C.blue : "#fff", color: on ? "#fff" : C.ink, fontWeight: 700, fontSize: 14, cursor: "pointer", fontFamily: FONT }}>{label}</button>;
}
