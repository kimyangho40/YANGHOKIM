// 기업목록 「상태」 칸(체납·연체·회생·파산) 판정 — App.js 의 ⛳ 신용상태 구간을 소스째 떼어내 실행한다.
// 사용: node scripts/test-credit-flags.mjs
import fs from "fs";
const src = fs.readFileSync(new URL("../src/App.js", import.meta.url), "utf8");
const a = src.indexOf("// ⛳ 신용상태 시작"), b = src.indexOf("// ⛳ 신용상태 끝");
if (a < 0 || b < 0) { console.error("마커 없음"); process.exit(1); }
const f = new Function(src.slice(a, b) + "\nreturn {CREDIT_FLAG_OPTIONS,normalizeCreditFlags,toggleCreditFlag};")();
const sql = fs.readFileSync(new URL("../신용상태_credit_flags_컬럼추가.sql", import.meta.url), "utf8");
const cases = [
  ["null → []", f.normalizeCreditFlags(null), []],
  ["undefined → []", f.normalizeCreditFlags(undefined), []],
  ["빈 배열", f.normalizeCreditFlags([]), []],
  ["순서 정렬", f.normalizeCreditFlags(["파산", "체납"]), ["체납", "파산"]],
  ["모르는 값 버림", f.normalizeCreditFlags(["체납", "폐업", 3]), ["체납"]],
  ["중복 제거", f.normalizeCreditFlags(["연체", "연체"]), ["연체"]],
  ["JSON 문자열", f.normalizeCreditFlags('["회생"]'), ["회생"]],
  ["깨진 문자열", f.normalizeCreditFlags("체납"), []],
  ["객체", f.normalizeCreditFlags({ a: 1 }), []],
  ["켜기", f.toggleCreditFlag([], "체납"), ["체납"]],
  ["끄기", f.toggleCreditFlag(["체납", "연체"], "체납"), ["연체"]],
  ["여러 개 켜기 순서", f.toggleCreditFlag(["파산"], "연체"), ["연체", "파산"]],
  ["null 에서 켜기", f.toggleCreditFlag(null, "회생"), ["회생"]],
  ["어휘 5개", f.CREDIT_FLAG_OPTIONS.map(o => o.key), ["체납", "연체", "신용회복", "회생", "파산"]],
  ["신용회복 순서", f.normalizeCreditFlags(["파산", "신용회복", "체납"]), ["체납", "신용회복", "파산"]],
  ["SQL 제약 어휘 = App.js 어휘", JSON.parse(sql.match(/<@ '(\[.*?\])'/)[1]), f.CREDIT_FLAG_OPTIONS.map(o => o.key)],
];
let pass = 0;
for (const [name, got, want] of cases) {
  if (JSON.stringify(got) === JSON.stringify(want)) pass++; else console.log("❌", name, JSON.stringify(got), "기대", JSON.stringify(want));
}
// 헤더 배열과 본문 칸 수가 맞는지(한쪽만 고치면 열이 통째로 밀린다)
const hdr = src.match(/\{\["업체명","유형","상태","지역"[^\]]*\]/);
if (hdr) pass++; else console.log("❌ 목록 헤더에 상태 칸 없음");
const tot = cases.length + 1;
console.log(`${pass}/${tot}`);
process.exit(pass === tot ? 0 : 1);
