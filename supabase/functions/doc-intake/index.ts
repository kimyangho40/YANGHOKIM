// Supabase Edge Function: 📥 받은 서류 자동분류 — 판독 결과 → 업체 찾기 → (스위치 on 이면) 서류현황 수령완료 (2026-11-30)
// 배포: npx supabase functions deploy doc-intake --project-ref ujdrjvnihxjvbkezjvwc --use-api --no-verify-jwt
//
// 호출하는 쪽: apps-script/서류_자동분류.gs (한기협 공용 구글 계정 안에서 10분마다 돈다)
//   드라이브 스크립트가 파일을 AI 로 읽어 { doc, business_number, confidence } 를 만든 뒤 그 "판독 결과"만 보낸다.
//   파일 본문은 여기로 오지 않는다.
//
// 🔐 왜 Vercel(api/)이 아니라 여기인가 — Vercel 프로젝트는 형님 계정 소유라 환경변수를 넣을 수 없다(geocode 와 같은 이유).
//   · 공유키·스위치는 Vault 에만 있다: name=doc_intake_secret · doc_intake_apply('on' 일 때만 companies 를 고친다)
//     이 함수가 service_role 로 public.doc_intake_config() 를 불러 꺼낸다(직원·anon 실행 권한 0).
//   · --no-verify-jwt: 기계(Apps Script)가 부르므로 로그인 JWT 가 없다. 대신 x-sync-secret 상수시간 비교.
//     이 키로 할 수 있는 일은 "사업자번호로 업체 1곳 찾기 + 그 업체 서류현황 1칸 수령완료" 뿐이다.
//
// ⚠️ 수령완료를 자동으로 찍는 조건을 일부러 좁게 잡았다 — 서류현황은 "받았다고 착각하고 안 받는"
//    사고가 미분류보다 훨씬 나쁘다(App.js classifyDocFile 과 같은 원칙).
//    ① 사업자번호 10자리가 살아있는 기업 1곳과 정확히 일치  ② 판독 확신도 high  ③ doc 이 DOC_LIST 안
// ⚠️ 아래 patchReceived 는 App.js docActionPatch(co, doc, "received") 와 한 쌍이다 — scripts/test-doc-intake.mjs 가 대조한다.

// ⛳ 서류목록 시작 — App.js 의 DOC_LIST 와 글자 단위로 같아야 한다(테스트가 대조한다).
const DOC_LIST = ["사업자등록증","최근 3년치 재무제표 (23년~25년)","최근 3년치 부가세 증명원 (23년~25년)","법인 기업 금융거래 확인서","대표자 신용점수","4대보험 명부","월별 고용보험 가입자 명부","그 외 사업전환 필수 서류","최근 1년 수출실적 증명서","사업자 대출 금융거래 확인서","대표자 신분증","임대차 계약서","회사 소개서 또는 사업계획서","2026년 상반기 부가세 증명원","대표자 개인 대출 금융거래 확인서","직전연도 상시근로자 수 파악","기업 인증 자료 (벤처·이노비즈·연구전담 부서 등)","특허 및 상표권 관련 자료"];
// ⛳ 서류목록 끝

function safeEqual(a, b) {
  const x = String(a == null ? "" : a);
  const y = String(b == null ? "" : b);
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

// ⛳ 서류접수-판정 시작 — 순수 함수만 둔다(테스트가 소스째 떼어내 실행한다. fetch·process 참조 금지)
function digits(s) { return String(s == null ? "" : s).replace(/\D/g, ""); }
function splitList(s) { return String(s || "").split(",").map(function (x) { return x.trim(); }).filter(Boolean); }

// App.js docActionPatch(co, doc, "received") 와 같은 결과를 낸다.
function patchReceived(co, doc) {
  var reqList = splitList(co && co.requested_docs).filter(function (d) { return d !== doc; });
  var recList = splitList(co && co.received_docs);
  if (recList.indexOf(doc) < 0) recList.push(doc);
  var dates = Object.assign({}, (co && co.doc_request_dates && typeof co.doc_request_dates === "object") ? co.doc_request_dates : {});
  var state = Object.assign({}, (co && co.doc_alert_state && typeof co.doc_alert_state === "object") ? co.doc_alert_state : {});
  delete dates[doc]; delete state[doc];
  return { requested_docs: reqList.join(", "), received_docs: recList.join(", "), doc_request_dates: dates, doc_alert_state: state };
}

// 상호 비교용: (주)·주식회사·띄어쓰기·괄호 안 "상호 :" 를 빼고 비교한다. CRM 452곳은 이렇게 해도 겹치는 이름이 없다(11/30 실측).
function normName(s) {
  var x = String(s == null ? "" : s);
  x = x.replace(/\(\s*상호\s*:?[^)]*\)/g, "");
  x = x.replace(/주식회사|\(주\)|㈜|\(유\)|유한회사|농업회사법인|영농조합법인|\(합\)|합자회사/g, "");
  return x.replace(/[\s()\[\]_,.·&'"\-]/g, "").toLowerCase();
}

// 판독 결과 + 사업자번호로 찾은 기업 목록 (+ 번호가 없을 때 상호로 찾은 기업 목록) → 무엇을 할지
//   action: "apply"(수령완료 반영 가능) | "file"(업체는 알지만 반영은 안 함) | "review"(사람 확인)
function decide(result, matches, docList, nameMatches) {
  var doc = result && result.doc;
  var bn = digits(result && result.business_number);
  var co, via;
  if (bn.length === 10) {
    if (!matches || matches.length === 0) return { action: "review", reason: "CRM 에 없는 사업자번호" };
    if (matches.length > 1) return { action: "review", reason: "같은 사업자번호 기업이 " + matches.length + "곳" };
    co = matches[0]; via = "사업자번호 일치";
  } else {
    // 재무제표·회사소개서처럼 번호가 없는 서류: 상호가 정확히 같은 기업이 딱 1곳일 때만
    if (!nameMatches || nameMatches.length === 0) return { action: "review", reason: "사업자번호를 읽지 못함" };
    if (nameMatches.length > 1) return { action: "review", reason: "사업자번호가 없고 같은 상호 기업이 " + nameMatches.length + "곳" };
    co = nameMatches[0]; via = "상호 일치(사업자번호 없음)";
  }
  if (docList.indexOf(doc) < 0) return { action: "file", reason: "서류현황 목록에 없는 서류", company: co };
  if (result.confidence !== "high") return { action: "file", reason: "판독 확신도 낮음", company: co };
  if (splitList(co.received_docs).indexOf(doc) >= 0) return { action: "file", reason: "이미 수령완료", company: co };
  return { action: "apply", reason: via + " · 확신도 높음", company: co };
}
// ⛳ 서류접수-판정 끝

const SB_URL = Deno.env.get("SUPABASE_URL") || "";
const SB_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

async function sb(path: string, opts: any = {}) {
  const r = await fetch(SB_URL + "/rest/v1/" + path, Object.assign({}, opts, {
    headers: Object.assign({ apikey: SB_KEY, Authorization: "Bearer " + SB_KEY, "Content-Type": "application/json" }, opts.headers || {}),
  }));
  const text = await r.text();
  if (!r.ok) throw new Error("Supabase " + r.status + ": " + text.slice(0, 300));
  return text ? JSON.parse(text) : null;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { error: "POST 요청만 허용됩니다." });
  if (!SB_URL || !SB_KEY) return json(500, { error: "서버 설정 누락" });
  let cfg: any = null;
  try { cfg = await sb("rpc/doc_intake_config", { method: "POST", body: "{}" }); }
  catch (e) { return json(500, { error: "금고 설정을 읽지 못함" }); }
  if (!cfg || !cfg.secret) return json(500, { error: "금고에 doc_intake_secret 이 없습니다." });
  if (!safeEqual(req.headers.get("x-sync-secret") || "", cfg.secret)) return json(401, { error: "인증 실패" });

  let body: any = {};
  try { body = await req.json(); } catch (_) { return json(400, { error: "JSON 이 아닙니다." }); }
  const result = body && body.result && typeof body.result === "object" ? body.result : null;
  if (!result) return json(400, { error: "result 가 없습니다." });
  const clean = {
    doc: typeof result.doc === "string" ? result.doc.slice(0, 80) : "",
    business_number: digits(result.business_number).slice(0, 10),
    confidence: result.confidence === "high" ? "high" : "low",
    company_name: typeof result.company_name === "string" ? result.company_name.slice(0, 80) : "",
  };
  try {
    let matches: any[] = [];
    if (clean.business_number.length === 10) {
      // 저장된 사업자번호는 "123-45-67890"·"1234567890"·"123 45 67890" 이 섞여 있다 → 끝 5자리로 좁힌 뒤 숫자만 비교
      const tail = clean.business_number.slice(5);
      const rows = await sb("companies?select=id,name,business_number,drive_folder_id,requested_docs,received_docs,doc_request_dates,doc_alert_state"
        + "&deleted_at=is.null&business_number=like.*" + tail + "*&limit=50", { method: "GET" });
      matches = (rows || []).filter(function (c: any) { return digits(c.business_number) === clean.business_number; });
    }
    let nameMatches: any[] = [];
    const key = normName(clean.company_name);
    if (clean.business_number.length !== 10 && key.length >= 2) {
      // 번호가 없을 때만: 살아있는 기업 전체(450곳 남짓)를 받아 상호를 정확히 비교
      const all = await sb("companies?select=id,name,business_number,drive_folder_id,requested_docs,received_docs,doc_request_dates,doc_alert_state"
        + "&deleted_at=is.null&limit=5000", { method: "GET" });
      nameMatches = (all || []).filter(function (c: any) { return normName(c.name) === key; });
    }
    const d: any = decide(clean, matches, DOC_LIST, nameMatches);
    let applied = false;
    if (d.action === "apply" && cfg.apply === "on" && body.dry !== true) {   // 시험 실행(dry)은 CRM 을 건드리지 않는다
      const patch = patchReceived(d.company, clean.doc);
      // 그 사이 사람이 서류현황을 고쳤으면 덮어쓰지 않는다(읽은 값과 같을 때만 갱신)
      const guard = "&received_docs=" + (d.company.received_docs == null ? "is.null" : "eq." + encodeURIComponent(d.company.received_docs));
      const upd = await sb("companies?id=eq." + d.company.id + guard, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(patch) });
      applied = Array.isArray(upd) && upd.length === 1;
      if (!applied) d.reason = "그 사이 서류현황이 바뀌어 반영하지 않음";
    }
    return json(200, {
      ok: true, action: d.action, reason: d.reason, applied: applied,
      company: d.company ? { id: d.company.id, name: d.company.name, drive_folder_id: d.company.drive_folder_id || null } : null,
    });
  } catch (e) {
    return json(502, { error: String((e && (e as Error).message) || e).slice(0, 300) });
  }
});
