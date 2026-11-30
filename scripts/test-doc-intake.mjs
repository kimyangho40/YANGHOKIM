// 서류 자동분류(supabase/functions/doc-intake · apps-script/서류_자동분류.gs) — DB 접속 없이 도는 테스트
//   ① 서류 목록 3곳(App.js · api · gs)이 글자 단위로 같은가
//   ② patchReceived 가 App.js docActionPatch(…,"received") 와 같은 결과를 내는가
//   ③ decide 가 좁은 조건에서만 apply 를 주는가
import fs from "fs";
const app = fs.readFileSync("src/App.js", "utf8");
const api = fs.readFileSync("supabase/functions/doc-intake/index.ts", "utf8");
const gs = fs.readFileSync("apps-script/서류_자동분류.gs", "utf8");
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const listOf = (src, re) => JSON.parse(src.match(re)[1]);
const A = listOf(app, /const DOC_LIST = (\[.*?\]);/);
const B = listOf(api, /const DOC_LIST = (\[.*?\]);/);
const C = listOf(gs, /var DOC_LIST = (\[.*?\]);/);
ok(JSON.stringify(A) === JSON.stringify(B), "DOC_LIST App.js ≠ api");
ok(JSON.stringify(A) === JSON.stringify(C), "DOC_LIST App.js ≠ gs");
const short = JSON.parse(gs.match(/var DOC_SHORT = (\{.*?\});/)[1]);
Object.keys(short).forEach(k => ok(A.includes(k), "DOC_SHORT 에 목록 밖 이름: " + k));

const blockRaw = api.split("// ⛳ 서류접수-판정 시작")[1].split("// ⛳ 서류접수-판정 끝")[0];
const block = blockRaw.slice(blockRaw.indexOf(String.fromCharCode(10)) + 1);
const { patchReceived, decide, digits, normName } = new Function(block + "; return { patchReceived, decide, digits, normName };")();
const dap = app.slice(app.indexOf("function docActionPatch("), app.indexOf("// 로그인 사용자 → team_notes.team 키"));
const docActionPatch = new Function("kstDate", dap + "; return docActionPatch;")(() => "2026-11-28");

const cos = [
  {},
  { requested_docs: "사업자등록증, 4대보험 명부", received_docs: "대표자 신분증", doc_request_dates: { "사업자등록증": "2026-11-01", "4대보험 명부": "2026-11-02" }, doc_alert_state: { "사업자등록증": { step: 7 } } },
  { requested_docs: "", received_docs: "사업자등록증", doc_request_dates: null, doc_alert_state: null },
  { requested_docs: "사업자등록증,대표자 신분증", received_docs: "임대차 계약서,4대보험 명부" },
];
cos.forEach((co, i) => A.forEach(doc => ok(JSON.stringify(patchReceived(co, doc)) === JSON.stringify(docActionPatch(co, doc, "received")), "patchReceived≠docActionPatch co" + i + " " + doc)));

const co = { id: "1", name: "가", received_docs: "대표자 신분증" };
const R = (o) => Object.assign({ doc: "사업자등록증", business_number: "1234567890", confidence: "high" }, o);
ok(decide(R(), [co], A).action === "apply", "정상 → apply");
ok(decide(R({ confidence: "low" }), [co], A).action === "file", "확신도 낮음 → file");
ok(decide(R({ doc: "미분류" }), [co], A).action === "file", "목록 밖 → file");
ok(decide(R({ doc: "대표자 신분증" }), [co], A).action === "file", "이미 수령 → file");
ok(decide(R({ business_number: "123456789" }), [co], A).action === "review", "9자리 → review");
ok(decide(R({ business_number: "" }), [co], A).action === "review", "번호 없음 → review");
ok(decide(R(), [], A).action === "review", "미등록 → review");
ok(decide(R(), [co, co], A).action === "review", "중복 기업 → review");
ok(digits("123-45-67890") === "1234567890", "digits");

// ④ 사업자번호가 없을 때 상호로 찾기(11/30) — 딱 1곳일 때만
const N = (o) => R(Object.assign({ business_number: "", company_name: "(주)에스엠이솔루션", doc: "최근 3년치 재무제표 (23년~25년)" }, o));
const sme = { id: "9", name: "주식회사 에스엠이솔루션", received_docs: "" };
ok(normName("(주)에스엠이 솔루션") === normName("주식회사 에스엠이솔루션"), "normName (주)·주식회사·띄어쓰기");
ok(normName("짬뽕관목포상동점 (상호 : 짬뽕관)") === normName("짬뽕관목포상동점"), "normName 괄호 상호 빼기");
ok(decide(N(), [], A, [sme]).action === "apply", "번호 없음 + 상호 1곳 → apply");
ok(decide(N(), [], A, [sme]).reason.indexOf("상호 일치") === 0, "상호 일치 사유");
ok(decide(N(), [], A, [sme, sme]).action === "review", "번호 없음 + 상호 2곳 → review");
ok(decide(N(), [], A, []).action === "review", "번호 없음 + 상호 없음 → review");
ok(decide(N({ confidence: "low" }), [], A, [sme]).action === "file", "상호 일치 + 확신도 낮음 → file");
ok(decide(R({ business_number: "1234567890" }), [], A, [sme]).action === "review", "번호가 있으면 상호로 넘어가지 않음");
const noComment = block.split(String.fromCharCode(10)).map(x => x.split("//")[0]).join(" ");
ok(!noComment.includes("fetch(") && !noComment.includes("process."), "판정 블록에 fetch·process 참조");
console.log(`test-doc-intake ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
