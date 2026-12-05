// 규모 보정 "2개 다 해당"(grade:"둘다") 판정 — App.js 의 판정 함수 구간을 소스째 떼어내 실행한다.
// 사용: node scripts/test-override-both.mjs
import fs from "fs";
const src = fs.readFileSync(new URL("../src/App.js", import.meta.url), "utf8");
const a = src.indexOf("// ── 규모/기관 배지 수동 보정"), b = src.indexOf("// 🎓 졸업후보 판정");
if (a < 0 || b < 0) { console.error("마커 없음"); process.exit(1); }
const pre = "var bizScaleCap=function(i){return /제조/.test(String(i||''))?{amount:120,key:'제조'}:{amount:10,key:'기타'}};" +
  "var bizAvgRevenue=function(c){return c&&c.avg!=null?c.avg:null};";
const f = new Function(pre + src.slice(a, b) + "\nreturn {judgeSmallBiz,judgeSososang,judgeJunginggong,judgeSojinggong};")();
const run = (c) => { const so = f.judgeSososang(c); return { small: f.judgeSmallBiz(c).status, so: so.status, jg: f.judgeJunginggong(c, so).eligible, sj: f.judgeSojinggong(c, so).eligible }; };
const cases = [
  ["둘다 · 정보 없음", { biz_match_override: { grade: "둘다" } }, { small: "yes", so: "yes", jg: true, sj: true }],
  ["둘다 · 비제조 소상공인 규모", { industry: "도소매", avg: 1e8, employee_count: 2, biz_match_override: { grade: "둘다" } }, { small: "yes", so: "yes", jg: true, sj: true }],
  ["둘다 + 중진공 불가 보정이 우선", { biz_match_override: { grade: "둘다", jg: "불가" } }, { small: "yes", so: "yes", jg: false, sj: true }],
  ["둘다 + 소진공 불가 보정이 우선", { biz_match_override: { grade: "둘다", sj: "불가" } }, { small: "yes", so: "yes", jg: true, sj: false }],
  ["둘다 · 문자열 JSON", { biz_match_override: '{"grade":"둘다"}' }, { small: "yes", so: "yes", jg: true, sj: true }],
  // 회귀: 기존 값은 그대로
  ["소상공인(비제조) → 중진공 불가", { industry: "도소매", biz_match_override: { grade: "소상공인" } }, { small: "yes", so: "yes", jg: false, sj: true }],
  ["중소기업 → 중진공 가능·소진공 불가", { biz_match_override: { grade: "중소기업" } }, { small: "no", so: "no", jg: true, sj: false }],
  ["보정 없음 · 정보 없음 → 판정 불가", { industry: "도소매" }, { small: "unknown", so: "unknown", jg: null, sj: null }],
  ["보정 없음 · 비제조 5인 미만 → 소상공인", { industry: "도소매", avg: 1e8, employee_count: 2 }, { small: "yes", so: "yes", jg: false, sj: true }],
];
let pass = 0;
for (const [name, c, want] of cases) {
  const got = run(c);
  if (JSON.stringify(got) === JSON.stringify(want)) pass++; else console.log("❌", name, JSON.stringify(got), "기대", JSON.stringify(want));
}
console.log(`${pass}/${cases.length}`);
process.exit(pass === cases.length ? 0 : 1);
