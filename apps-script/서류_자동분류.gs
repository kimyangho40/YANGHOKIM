/**
 * 📥 받은 서류 자동분류 — 구글 드라이브 「받은 서류」 폴더 → 업체 폴더로 정리 + CRM 서류현황 반영
 * ────────────────────────────────────────────────────────────────────────
 * 이 스크립트는 CRM 저장소에 참고용으로 들어 있습니다. 실제로는 한기협 공용 구글 계정 안에서 돕니다.
 *
 * 무엇을 하나 (10분마다)
 *   1. 「받은 서류」 폴더에 새로 들어온 PDF·사진을 하나씩 AI(Claude)로 읽는다
 *      → 서류 종류 · 사업자등록번호 · 상호 · 연도 · 확신도
 *   2. 판독 결과(작은 글자 묶음)만 CRM 에 보내 어느 업체인지 사업자번호로 찾는다
 *   3. 업체를 찾았으면 → 그 업체 드라이브 폴더로 옮기고 이름을 「상호_서류종류_연도.pdf」 로 바꾼다
 *      못 찾았으면   → 「확인 필요」 폴더로 옮긴다 (사람이 보고 직접 옮김)
 *   4. 사업자번호가 정확히 일치하고 확신도가 높을 때만 CRM 서류현황에 '수령완료'가 찍힌다
 *      (CRM 쪽 스위치 = Supabase 금고 doc_intake_apply 가 'on' 일 때. 그 전에는 업체 찾기·파일 정리만 한다)
 *   5. 처리 내역을 「받은 서류」 폴더의 「서류 자동분류 기록」 시트에 한 줄씩 남긴다
 *
 * 설치 (한 번만 · 공용 계정으로 로그인한 상태에서)
 *   1. script.google.com → 새 프로젝트 → 이 파일 전체 붙여넣기
 *   2. 왼쪽 ⚙ 프로젝트 설정 → 스크립트 속성에 아래 2개 추가
 *        ANTHROPIC_API_KEY   AI 판독용 키
 *        DOC_INTAKE_SECRET   Supabase 금고(Vault) doc_intake_secret 과 같은 값
 *      (「받은 서류」·그 안의 「확인 필요」 폴더는 처음 실행할 때 내 드라이브에 저절로 생긴다 — showFolders 로 주소 확인)
 *   3. 함수 목록에서 testDocIntake 실행 → 권한 승인 → 실행 로그 확인 (파일을 옮기지 않고 판독만 해 본다)
 *   4. 괜찮으면 setupDocIntake 실행 → 10분마다 자동으로 돈다
 * 되돌리기: removeDocIntake 실행 (트리거 제거. 이미 옮긴 파일은 기록 시트의 '원래 이름'을 보고 되돌린다)
 *
 * ⚠️ 서류 내용(재무제표·4대보험 명부 등)이 판독을 위해 Anthropic API 로 전송된다 — 2026-11-28 대표 동의 받음.
 * ⚠️ 파일을 지우지 않는다. 옮기고 이름만 바꾼다.
 * ────────────────────────────────────────────────────────────────────────
 */

// ⚙️ 설정
var CRM_ENDPOINT = "https://ujdrjvnihxjvbkezjvwc.supabase.co/functions/v1/doc-intake";   // supabase/functions/doc-intake
var AI_MODEL = "claude-haiku-5-5";       // CRM 의 서류 판독(api/parse-credit.js)과 같은 모델 — 종류·번호만 읽는 일이라 싼 모델로 충분
var MAX_FILES_PER_RUN = 8;               // 한 번에 처리할 파일 수 (실행 6분 제한 안에 끝내기 위해)
var MAX_BYTES = 20 * 1024 * 1024;        // 이보다 큰 파일은 읽지 않고 「확인 필요」로
var TIMER_MINUTES = 10;
var LOG_SHEET_NAME = "서류 자동분류 기록";
var INBOX_NAME = "받은 서류";
var REVIEW_NAME = "확인 필요";

// CRM 서류현황 목록 — supabase/functions/doc-intake · App.js 의 DOC_LIST 와 글자 단위로 같아야 한다
var DOC_LIST = ["사업자등록증","최근 3년치 재무제표 (23년~25년)","최근 3년치 부가세 증명원 (23년~25년)","법인 기업 금융거래 확인서","대표자 신용점수","4대보험 명부","월별 고용보험 가입자 명부","그 외 사업전환 필수 서류","최근 1년 수출실적 증명서","사업자 대출 금융거래 확인서","대표자 신분증","임대차 계약서","회사 소개서 또는 사업계획서","2026년 상반기 부가세 증명원","대표자 개인 대출 금융거래 확인서","직전연도 상시근로자 수 파악","기업 인증 자료 (벤처·이노비즈·연구전담 부서 등)","특허 및 상표권 관련 자료"];
// 파일 이름에 쓸 짧은 이름
var DOC_SHORT = {"최근 3년치 재무제표 (23년~25년)":"재무제표","최근 3년치 부가세 증명원 (23년~25년)":"부가세증명원","법인 기업 금융거래 확인서":"법인금융거래확인서","월별 고용보험 가입자 명부":"고용보험명부","그 외 사업전환 필수 서류":"사업전환서류","최근 1년 수출실적 증명서":"수출실적증명서","사업자 대출 금융거래 확인서":"사업자금융거래확인서","회사 소개서 또는 사업계획서":"회사소개서","2026년 상반기 부가세 증명원":"부가세증명원_2026상반기","대표자 개인 대출 금융거래 확인서":"대표자금융거래확인서","직전연도 상시근로자 수 파악":"상시근로자수","기업 인증 자료 (벤처·이노비즈·연구전담 부서 등)":"기업인증","특허 및 상표권 관련 자료":"특허상표","4대보험 명부":"4대보험명부","대표자 신용점수":"대표자신용점수","대표자 신분증":"대표자신분증","임대차 계약서":"임대차계약서"};

// ── 설치 / 제거 ───────────────────────────────────────────────────────────
function setupDocIntake() {
  props_();                                   // 속성이 빠졌으면 여기서 멈춘다
  removeDocIntake();
  ScriptApp.newTrigger("onDocIntakeTimer").timeBased().everyMinutes(TIMER_MINUTES).create();
  Logger.log("설치 완료 — " + TIMER_MINUTES + "분마다 「받은 서류」 폴더를 확인합니다.");
}
function removeDocIntake() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === "onDocIntakeTimer") ScriptApp.deleteTrigger(t); });
}
function onDocIntakeTimer() { runDocIntake_(false); }
function testDocIntake() { runDocIntake_(true); }   // 판독·업체 찾기만 하고 파일은 그대로 둔다

function props_() {
  var p = PropertiesService.getScriptProperties();
  var o = {};
  ["ANTHROPIC_API_KEY", "DOC_INTAKE_SECRET"].forEach(function (k) {
    o[k] = p.getProperty(k);
    if (!o[k]) throw new Error("스크립트 속성 " + k + " 가 없습니다 (⚙ 프로젝트 설정 → 스크립트 속성).");
  });
  // 폴더는 처음 실행할 때 내 드라이브 맨 위에 만든다: 「받은 서류」 + 그 안의 「확인 필요」
  o.INBOX_FOLDER_ID = folderId_(p, "INBOX_FOLDER_ID", function () { return DriveApp.createFolder(INBOX_NAME); });
  o.REVIEW_FOLDER_ID = folderId_(p, "REVIEW_FOLDER_ID", function () { return DriveApp.getFolderById(o.INBOX_FOLDER_ID).createFolder(REVIEW_NAME); });
  return o;
}
// 속성에 있는 폴더가 살아 있으면 그대로, 없거나 휴지통이면 새로 만들어 속성에 적는다
function folderId_(p, key, make) {
  var id = p.getProperty(key);
  if (id) { try { if (!DriveApp.getFolderById(id).isTrashed()) return id; } catch (e) {} }
  id = make().getId();
  p.setProperty(key, id);
  return id;
}
function showFolders() {            // 폴더 주소 확인용
  var P = props_();
  Logger.log("받은 서류: " + DriveApp.getFolderById(P.INBOX_FOLDER_ID).getUrl());
  Logger.log("확인 필요: " + DriveApp.getFolderById(P.REVIEW_FOLDER_ID).getUrl());
}

// ── 본체 ─────────────────────────────────────────────────────────────────
function runDocIntake_(dryRun) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;            // 앞 실행이 아직 도는 중이면 건너뛴다(같은 파일 두 번 처리 방지)
  try {
    var P = props_();
    var inbox = DriveApp.getFolderById(P.INBOX_FOLDER_ID);
    var review = DriveApp.getFolderById(P.REVIEW_FOLDER_ID);
    var it = inbox.getFiles(), n = 0;
    while (it.hasNext() && n < MAX_FILES_PER_RUN) {
      var f = it.next();
      var mime = f.getMimeType();
      if (mime === MimeType.GOOGLE_SHEETS) continue;          // 기록 시트 자신
      n++;
      var row = { when: new Date(), orig: f.getName(), doc: "", bizno: "", company: "", action: "", reason: "", newName: "", where: "" };
      try {
        var ok = mime === "application/pdf" || mime === "image/jpeg" || mime === "image/png";
        if (!ok) { row.action = "review"; row.reason = "읽을 수 없는 형식(" + mime + ")"; }
        else if (f.getSize() > MAX_BYTES) { row.action = "review"; row.reason = "파일이 너무 큼"; }
        else {
          var r = readWithAi_(f, mime, P.ANTHROPIC_API_KEY);
          row.doc = r.doc || ""; row.bizno = r.business_number || "";
          var c = askCrm_(r, P.DOC_INTAKE_SECRET, dryRun);
          row.action = c.action + (c.applied ? "+수령완료" : ""); row.reason = c.reason || "";
          row.company = c.company ? c.company.name : (r.company_name || "");
          if (c.company && c.company.drive_folder_id) {
            row.newName = buildName_(c.company.name, r, f.getName());
            row.where = "업체 폴더";
            if (!dryRun) { f.setName(row.newName); f.moveTo(DriveApp.getFolderById(c.company.drive_folder_id)); }
          } else if (c.company) { row.action = "review"; row.reason = "업체는 찾았지만 드라이브 폴더가 연결돼 있지 않음"; }
        }
      } catch (e) { row.action = "review"; row.reason = "오류: " + String(e && e.message || e).slice(0, 200); }
      if (row.where !== "업체 폴더") { row.where = "확인 필요"; if (!dryRun) f.moveTo(review); }
      if (dryRun) Logger.log(JSON.stringify(row)); else log_(inbox, row);
    }
    if (dryRun) Logger.log("시험 실행 끝 — " + n + "개 판독(파일은 옮기지 않았습니다).");
  } finally { lock.releaseLock(); }
}

// ── AI 판독 ──────────────────────────────────────────────────────────────
function readWithAi_(file, mime, apiKey) {
  var b64 = Utilities.base64Encode(file.getBlob().getBytes());
  var src = { type: "base64", media_type: mime, data: b64 };
  var content = [
    mime === "application/pdf" ? { type: "document", source: src } : { type: "image", source: src },
    { type: "text", text:
      "이 파일은 한국 중소기업이 정책자금 신청을 위해 낸 서류다. 아래 JSON 한 개만 출력하라(설명·코드블록 금지).\n" +
      '{"doc":"<서류 종류>","business_number":"<사업자등록번호 숫자 10자리 또는 빈 문자열>","company_name":"<상호 또는 빈 문자열>","year":"<귀속·기준 연도. 여러 해면 2023-2025 처럼, 없으면 빈 문자열>","confidence":"high 또는 low"}\n' +
      "doc 은 반드시 다음 중 하나를 글자 그대로 쓰거나, 어느 것도 아니면 \"미분류\": " + JSON.stringify(DOC_LIST) + "\n" +
      "규칙: 4대보험 완납증명서는 '4대보험 명부'가 아니다(미분류). 금융거래확인서는 법인/사업자/대표자 개인 구분이 문서에 적혀 있을 때만 고르고 아니면 미분류. " +
      "부가가치세 과세표준증명이 2026년 1기만이면 '2026년 상반기 부가세 증명원', 그 외는 '최근 3년치 부가세 증명원 (23년~25년)'. " +
      "법인등록번호(13자리)·주민등록번호를 사업자등록번호로 쓰지 마라. 문서에서 직접 읽지 못한 값은 추측하지 말고 빈 문자열. " +
      "서류 종류나 사업자번호가 조금이라도 불확실하면 confidence 는 low." }
  ];
  var res = UrlFetchApp.fetch("https://api.anthropic.com/v1/messages", {
    method: "post", contentType: "application/json", muteHttpExceptions: true,
    headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
    payload: JSON.stringify({ model: AI_MODEL, max_tokens: 1024, thinking: { type: "disabled" }, messages: [{ role: "user", content: content }] })
    // Haiku 5.5 는 기본으로 생각(thinking)을 켠다 → 생각에 글자 한도를 다 써서 JSON 이 잘림(11/30 시험 7장 중 4장). 분류에는 생각이 필요 없어 끈다.
  });
  if (res.getResponseCode() !== 200) throw new Error("AI 판독 실패 " + res.getResponseCode() + ": " + res.getContentText().slice(0, 150));
  var text = (JSON.parse(res.getContentText()).content || []).map(function (c) { return c.text || ""; }).join("");
  var m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error("AI 응답을 읽지 못함");
  var r = JSON.parse(m[0]);
  r.business_number = String(r.business_number || "").replace(/\D/g, "");
  if (r.business_number.length !== 10) r.business_number = "";
  if (DOC_LIST.indexOf(r.doc) < 0) r.doc = "미분류";
  return r;
}

// ── CRM 에 물어보기 (판독 결과만 보낸다 — 파일은 안 보낸다) ─────────────────
function askCrm_(r, secret, dryRun) {
  var res = UrlFetchApp.fetch(CRM_ENDPOINT, {
    method: "post", contentType: "application/json", muteHttpExceptions: true,
    headers: { "x-sync-secret": secret },
    payload: JSON.stringify({ result: { doc: r.doc, business_number: r.business_number, confidence: r.confidence, company_name: r.company_name || "" }, dry: !!dryRun })
  });
  if (res.getResponseCode() !== 200) throw new Error("CRM 응답 " + res.getResponseCode() + ": " + res.getContentText().slice(0, 150));
  return JSON.parse(res.getContentText());
}

function buildName_(company, r, orig) {
  var ext = (orig.match(/\.[A-Za-z0-9]{2,5}$/) || [""])[0];
  var kind = r.doc === "미분류" ? "미분류" : (DOC_SHORT[r.doc] || r.doc);
  var parts = [company, kind]; if (r.year) parts.push(r.year);
  var name = parts.join("_").replace(/[\\\/:*?"<>|]/g, " ").replace(/\s+/g, " ").trim();
  return name + "_" + Utilities.formatDate(new Date(), "Asia/Seoul", "MMdd_HHmm") + ext;   // 같은 이름끼리 겹치지 않게
}

function log_(inbox, row) {
  var files = inbox.getFilesByName(LOG_SHEET_NAME), ss;
  if (files.hasNext()) ss = SpreadsheetApp.open(files.next());
  else {
    ss = SpreadsheetApp.create(LOG_SHEET_NAME);
    DriveApp.getFileById(ss.getId()).moveTo(inbox);
    ss.getSheets()[0].appendRow(["처리 시각", "원래 이름", "서류 종류", "사업자번호", "업체", "결과", "사유", "바뀐 이름", "옮긴 곳"]);
  }
  ss.getSheets()[0].appendRow([row.when, row.orig, row.doc, row.bizno ? "'" + row.bizno : "", row.company, row.action, row.reason, row.newName, row.where]);
}
