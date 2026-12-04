// 기관별현황 중진공 지역 칩 판정(regionZoneOf) — App.js 의 ⛳ 지역구분 구간을 소스째 떼어내 실행한다.
// 사용: node scripts/test-region-zone.mjs
import fs from "fs";
const src = fs.readFileSync(new URL("../src/App.js", import.meta.url), "utf8");
const a = src.indexOf("// ⛳ 지역구분 시작"), b = src.indexOf("// ⛳ 지역구분 끝");
if (a < 0 || b < 0) { console.error("마커 없음"); process.exit(1); }
const regionZoneOf = new Function(src.slice(a, b) + "\nreturn regionZoneOf;")();
const cases = [
  ["경기_화성","gi"],["경기도","gi"],["인천","gi"],["인천_서구","gi"],["경기도 하남","gi"],["경기 시흥","gi"],
  ["고양시","gi"],["수원시","gi"],["시흥시","gi"],["김포시","gi"],["부평구","gi"],
  ["서울","sl"],["서울_광진","sl"],["서울 강서","sl"],["금천","sl"],
  ["경북_구미","sl"],["경상남도 부산시 사상구","sl"],["대전지역본부","sl"],["제주시 조천읍","sl"],
  ["광주","sl"],["광주광역시","sl"],["전남 광주","sl"],["충남_논산","sl"],["울산 울주군","sl"],
  [null,"none"],["","none"],["  ","none"],
];
let pass = 0;
for (const [v, want] of cases) {
  const got = regionZoneOf(v);
  if (got === want) pass++; else console.log("❌", JSON.stringify(v), "→", got, "(기대", want + ")");
}
console.log(`${pass}/${cases.length}`);
process.exit(pass === cases.length ? 0 : 1);
