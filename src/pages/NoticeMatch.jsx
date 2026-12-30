// 🎯 공고 매칭 — 공고 1건 기준으로 "이 공고에 맞는 CRM 업체"를 본다(기업상세 「지원사업」 탭의 역방향).
// 사이드바 `주요 메뉴 → 공고 매칭` (`view === "notice-match"`). App.js 의 메뉴 배열·렌더 분기와 한 쌍이다.
//
// ⚠️ 통과·탈락 판정은 여기서 하지 않는다 — App.js `⛳ 공고매칭` 의 judgeNotice 를 prop 으로 받아 그대로 쓴다
//    (판정 기준이 두 벌로 갈라지지 않게). 이 화면은 모아서 거르고 보여 주기만 한다. 저장 없음(읽기 전용).
import { useEffect, useMemo, useState } from "react";

// ⛳ 공고역매칭-계산 시작 — 순수 함수. scripts/test-notice-match.mjs 가 소스째 떼어내 실행한다(React·supabase 를 들이지 말 것).
const NOTICE_NEW_DAYS = 3;       // 등록일이 오늘부터 3일 이내면 NEW
const NOTICE_PAGE_SIZE = 20;     // 펼친 업체 목록 한 번에 보여 주는 수

function noticeKstDay(now) {
  return new Date((now ? now.getTime() : Date.now()) + 9 * 3600 * 1000).toISOString().slice(0, 10);
}
// "2026-12-30" 두 날짜의 차이(to - from, 일). 형식이 아니면 null.
function noticeDayDiff(from, to) {
  var re = /^\d{4}-\d{2}-\d{2}/;
  if (!re.test(String(from || "")) || !re.test(String(to || ""))) return null;
  var d = (Date.parse(String(to).slice(0, 10)) - Date.parse(String(from).slice(0, 10))) / 86400000;
  return isFinite(d) ? d : null;
}
function noticeIsNew(posted, today) {
  var d = noticeDayDiff(posted, today);
  return d !== null && d >= 0 && d <= NOTICE_NEW_DAYS;
}
function noticeAssignees(c) {
  return String((c && c.assignee) || "").split(/[,;/]/).map(function(s) { return s.trim(); }).filter(Boolean);
}
// 공고 × 업체 전체 판정 — 한 번만 돌리고 필터는 이 결과를 거르기만 한다.
// judge = App.js judgeNotice(c, n, now). 마감 지난 공고는 목록에서 뺀다.
function buildNoticeIndex(notices, companies, judge, now) {
  var today = noticeKstDay(now);
  var live = (companies || []).filter(function(c) { return c && !c.deleted_at; });
  return (notices || []).filter(function(n) { return !(n.deadline && String(n.deadline) < today); }).map(function(n) {
    var matches = [];
    live.forEach(function(c) {
      var j = judge(c, n, now);
      if (j) matches.push({ company: c, score: j.score, why: j.why, checks: j.checks });
    });
    matches.sort(function(a, b) { return b.score - a.score || String(a.company.name || "").localeCompare(String(b.company.name || "")); });
    var req = n.req || {};
    return { notice: n, matches: matches, posted: String(req.posted || ""), source: req.source || "기업마당" };
  });
}
// opts = { newOnly, source, assignee, search, sort: "posted"|"deadline"|"count", today }
function filterNoticeIndex(index, opts) {
  var o = opts || {};
  var q = String(o.search || "").trim().toLowerCase();
  var out = [];
  (index || []).forEach(function(row) {
    if (o.newOnly && !noticeIsNew(row.posted, o.today)) return;
    if (o.source && row.source !== o.source) return;
    if (q && String(row.notice.title || "").toLowerCase().indexOf(q) < 0) return;
    if (!o.assignee) { out.push(row); return; }
    var mine = row.matches.filter(function(m) { return noticeAssignees(m.company).indexOf(o.assignee) >= 0; });
    if (mine.length) out.push(Object.assign({}, row, { matches: mine }));
  });
  var byPosted = function(a, b) { return b.posted.localeCompare(a.posted); };
  var byDeadline = function(a, b) { return String(a.notice.deadline || "9999").localeCompare(String(b.notice.deadline || "9999")); };
  var byCount = function(a, b) { return b.matches.length - a.matches.length; };
  var order = o.sort === "deadline" ? [byDeadline, byPosted] : o.sort === "count" ? [byCount, byPosted] : [byPosted, byDeadline];
  out.sort(function(a, b) { return order[0](a, b) || order[1](a, b); });
  return out;
}
// ⛳ 공고역매칭-계산 끝

const SOURCES = [["기업마당", "기업마당"], ["중소벤처기업부 사업공고", "중기부"], ["K-Startup", "K-Startup"]];
const sel = { fontSize: 12, padding: "6px 8px", border: "1px solid #E8E5E0", borderRadius: 6, background: "#fff", outline: "none" };
const COMPANY_COLS = "minmax(120px, 200px) 90px minmax(120px, 200px) minmax(0, 1fr)"; // 업체명 · 담당자 · 지역·업종 · 이유
const META_COLS = "64px 100px 170px 110px minmax(0, 1fr)"; // 출처 · 등록 · 마감 · 금액 · 기관
const cell = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", lineHeight: "22px" };
const chip = function(bg, fg) { return { fontSize: 11, fontWeight: 600, padding: "2px 8px", borderRadius: 99, background: bg, color: fg }; };

function ddayText(deadline, today) {
  var d = noticeDayDiff(today, deadline);
  return d === null ? "" : d === 0 ? "D-day" : "D-" + d;
}

export default function NoticeMatch({ companies, judge, fetchAllRows, assignees, onSelect }) {
  const [notices, setNotices] = useState(null); // null=불러오는 중, "error"=실패
  const [newOnly, setNewOnly] = useState(false);
  const [source, setSource] = useState("");
  const [assignee, setAssignee] = useState("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("posted");
  const [openId, setOpenId] = useState(null);
  const [limit, setLimit] = useState(NOTICE_PAGE_SIZE);

  function load() {
    setNotices(null);
    // ⚠️ bizinfo_notices 엔 created_at·id 가 없다 → orderBy 를 반드시 준다.
    fetchAllRows("bizinfo_notices", "pblanc_id,title,url,agency,category,deadline,deadline_text,req",
      { orderBy: "pblanc_id", tieBreak: null, label: "공고 매칭" }).then(function(r) {
      setNotices(r.error || !r.data ? "error" : r.data);
    });
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(function() { load(); }, []);

  const index = useMemo(function() {
    return Array.isArray(notices) ? buildNoticeIndex(notices, companies, judge) : [];
  }, [notices, companies, judge]);

  const today = noticeKstDay();
  const rows = useMemo(function() {
    return filterNoticeIndex(index, { newOnly: newOnly, source: source, assignee: assignee, search: search, sort: sort, today: today });
  }, [index, newOnly, source, assignee, search, sort, today]);
  const matched = rows.filter(function(r) { return r.matches.length > 0; }).length;

  function toggle(id) {
    setOpenId(openId === id ? null : id);
    setLimit(NOTICE_PAGE_SIZE);
  }

  return (
    <div style={{ padding: "16px 20px", display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <div style={{ fontSize: 18, fontWeight: 800, color: "#1A1917" }}>공고 매칭</div>
        {Array.isArray(notices) && <span style={chip("#EEF2FF", "#4338CA")}>공고 {rows.length}건</span>}
        {Array.isArray(notices) && <span style={chip("#F0FDF4", "#15803D")}>맞는 업체가 있는 공고 {matched}건</span>}
        <span style={{ fontSize: 11, color: "#888" }}>신청 자격은 공고문을 AI 로 읽어 뽑은 값이라 틀릴 수 있습니다. 반드시 원문을 확인하세요.</span>
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <input value={search} onChange={function(e) { setSearch(e.target.value); }} placeholder="공고명 검색"
          style={Object.assign({}, sel, { width: 200 })} />
        <select value={source} onChange={function(e) { setSource(e.target.value); }} style={sel}>
          <option value="">출처 전체</option>
          {SOURCES.map(function(s) { return <option key={s[0]} value={s[0]}>{s[1]}</option>; })}
        </select>
        <select value={assignee} onChange={function(e) { setAssignee(e.target.value); }} style={sel}>
          <option value="">담당자 전체</option>
          {(assignees || []).map(function(a) { return <option key={a} value={a}>{a}</option>; })}
        </select>
        <select value={sort} onChange={function(e) { setSort(e.target.value); }} style={sel}>
          <option value="posted">등록일 최신순</option>
          <option value="deadline">마감 임박순</option>
          <option value="count">맞는 업체 많은 순</option>
        </select>
        <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12, color: "#555", cursor: "pointer" }}>
          <input type="checkbox" checked={newOnly} onChange={function(e) { setNewOnly(e.target.checked); }} />
          새 공고(최근 {NOTICE_NEW_DAYS}일)만
        </label>
      </div>

      {notices === null && <div style={{ fontSize: 13, color: "#888", padding: 14 }}>공고를 불러오는 중…</div>}
      {notices === "error" && (
        <div style={{ fontSize: 13, color: "#B91C1C", padding: 14 }}>
          공고를 불러오지 못했습니다.
          <button onClick={load} style={Object.assign({}, sel, { marginLeft: 10, cursor: "pointer" })}>다시 시도</button>
        </div>
      )}
      {Array.isArray(notices) && rows.length === 0 && <div style={{ fontSize: 13, color: "#AAA", padding: 14 }}>조건에 맞는 공고가 없습니다</div>}

      {rows.length > 0 && (
        <div style={{ background: "#fff", border: "1px solid #E8E5E0", borderRadius: 10, overflow: "hidden" }}>
          {rows.map(function(row) {
            var n = row.notice, r = n.req || {};
            var open = openId === n.pblanc_id;
            var dday = ddayText(n.deadline, today);
            return (
              <div key={n.pblanc_id} style={{ borderBottom: "1px solid #F0EEEA" }}>
                <div onClick={function() { toggle(n.pblanc_id); }}
                  style={{ display: "flex", gap: 10, alignItems: "center", padding: "9px 12px", cursor: "pointer", background: open ? "#F7F6F3" : "#fff" }}>
                  <span style={{ fontSize: 10, color: "#888", width: 10 }}>{open ? "▼" : "▶"}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", gap: 6, alignItems: "baseline", flexWrap: "wrap" }}>
                      {noticeIsNew(row.posted, today) && <span style={Object.assign(chip("#FEE2E2", "#B91C1C"), { fontSize: 10, padding: "1px 6px" })}>NEW</span>}
                      <a href={n.url} target="_blank" rel="noreferrer" onClick={function(e) { e.stopPropagation(); }}
                        style={{ fontSize: 13, fontWeight: 700, color: "#1A1917" }}>{n.title}</a>
                    </div>
                    {/* 칸 고정 — 빈 값도 칸을 비워 두어 줄마다 위치가 같게(2026-12-30 "밀려서 안 맞는다") */}
                    <div style={{ display: "grid", gridTemplateColumns: META_COLS, gap: 8, marginTop: 3, fontSize: 11, color: "#888" }}>
                      <span style={cell}>{(SOURCES.filter(function(s) { return s[0] === row.source; })[0] || [0, row.source])[1]}</span>
                      <span style={cell}>{row.posted ? "등록 " + row.posted : ""}</span>
                      <span title={n.deadline_text || ""} style={Object.assign({ color: "#555" }, cell)}>마감 {n.deadline ? n.deadline + (dday ? " (" + dday + ")" : "") : (n.deadline_text || "공고 확인")}</span>
                      {/* 20억 초과는 추출 오류로 보고 숨긴다(기업상세 「지원사업」 탭과 같은 기준) */}
                      <span style={Object.assign({ color: "#15803D", fontWeight: 700 }, cell)}>{r.amount_manwon && r.amount_manwon <= 200000 ? "최대 " + Number(r.amount_manwon).toLocaleString() + "만원" : ""}</span>
                      <span title={n.agency || ""} style={cell}>{n.agency || ""}</span>
                    </div>
                    {r.summary && <div style={{ fontSize: 12, color: "#444", marginTop: 3 }}>{r.summary}</div>}
                  </div>
                  <span style={Object.assign(row.matches.length ? chip("#EEF2FF", "#4338CA") : chip("#F3F4F6", "#9CA3AF"), { whiteSpace: "nowrap" })}>업체 {row.matches.length}곳</span>
                </div>

                {open && (
                  <div style={{ padding: "4px 12px 10px 32px", background: "#FAFAF9" }}>
                    {row.matches.length === 0 && <div style={{ fontSize: 12, color: "#AAA", padding: "6px 0" }}>조건을 통과한 업체가 없습니다</div>}
                    {row.matches.slice(0, limit).map(function(m) {
                      var c = m.company;
                      return (
                        // 칸 너비 고정(grid) — flex 로 두면 업체명·담당자 길이에 따라 줄마다 칸이 밀렸다(2026-12-30 지적).
                        <div key={c.id} style={{ display: "grid", gridTemplateColumns: COMPANY_COLS, gap: 10, alignItems: "start", padding: "6px 0", borderBottom: "1px solid #F0EEEA", fontSize: 12 }}>
                          <span onClick={function() { onSelect && onSelect(c); }} title={c.name} style={Object.assign({ fontWeight: 700, color: "#1A1917", cursor: "pointer", textDecoration: "underline" }, cell)}>{c.name}</span>
                          <span title={c.assignee || ""} style={Object.assign({ color: "#555" }, cell)}>{c.assignee || "담당자 없음"}</span>
                          <span title={[c.region, c.industry].filter(Boolean).join(" · ")} style={Object.assign({ color: "#888" }, cell)}>{[c.region, c.industry].filter(Boolean).join(" · ") || "지역·업종 미입력"}</span>
                          <span style={{ display: "flex", gap: 4, flexWrap: "wrap", minWidth: 0 }}>
                            {m.why.map(function(w, i) { return <span key={"w" + i} style={chip("#F0FDF4", "#15803D")}>{w}</span>; })}
                            {m.checks.map(function(w, i) { return <span key={"c" + i} style={chip("#FEF3C7", "#B45309")}>확인 필요: {w}</span>; })}
                          </span>
                        </div>
                      );
                    })}
                    {row.matches.length > limit && (
                      <button onClick={function() { setLimit(limit + NOTICE_PAGE_SIZE); }} style={Object.assign({}, sel, { marginTop: 8, cursor: "pointer" })}>
                        더 보기 ({row.matches.length - limit}곳 남음)
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
