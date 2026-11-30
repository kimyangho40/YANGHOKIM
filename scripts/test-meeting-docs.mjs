// 신규 미팅 서류 체크 → 업무노트 줄 만들기 테스트. App.js 의 ⛳ 미팅서류 구간을 소스째 떼어내 실행한다(DB 무접촉).
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(here, "..", "src", "App.js"), "utf8");
const a = src.indexOf("// ⛳ 미팅서류 시작"), b = src.indexOf("// ⛳ 미팅서류 끝");
if (a < 0 || b < 0) { console.error("마커를 찾지 못했습니다"); process.exit(1); }
const mod = new Function(src.slice(a, b) + "\nreturn { meetingDocGroups, meetingDocLeaves, meetingDocNoteItems };")();

let pass = 0, fail = 0;
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++; else { fail++; console.log("❌ " + name + "\n   got : " + JSON.stringify(got) + "\n   want: " + JSON.stringify(want)); }
};

// ① 2026년 기준 칸 10개(사업자등록증 · 재무제표 3 · 부가세 3 · 소개서 · 4대보험 · 세무조정)
const L = mod.meetingDocLeaves(2026).map((c) => c.label);
eq("2026 칸 수", L.length, 10);
eq("2026 연도", L.slice(1, 7), ["2024년 재무제표", "2025년 재무제표", "2026년 재무제표", "2024년 부가세 증명원", "2025년 부가세 증명원", "2026년 부가세 증명원"]);
eq("2027이면 한 해씩 밀림", mod.meetingDocLeaves(2027)[1].label, "2025년 재무제표");
eq("그룹 6개(최근 3년치 2개 포함)", mod.meetingDocGroups(2026).map((g) => g.label), ["사업자 등록증", "최근 3년치 재무제표", "최근 3년치 부가세 증명원", "회사 소개서 또는 사업계획서", "4대보험 명부", "세무조정 계산서"]);

// ② 받은 것만
let r = mod.meetingDocNoteItems(2026, { bizreg: true, fin2025: true }, { companyName: "(주)가나", includeMissing: false });
eq("받은 것만 2줄", r.items, [{ checked: true, text: "@(주)가나 서류: 사업자 등록증 받음" }, { checked: true, text: "@(주)가나 서류: 2025년 재무제표 받음" }]);
eq("받은 수", [r.got, r.total], [2, 10]);
eq("진행사항 없으면 빈 줄", r.memo, "");

// ③ 안 받은 것도 할 일로 → 10줄, 순서 유지
r = mod.meetingDocNoteItems(2026, { insur: true }, { companyName: "가나상사", includeMissing: true });
eq("10줄", r.items.length, 10);
eq("안 받은 건 미완료", r.items[0], { checked: false, text: "@가나상사 서류: 사업자 등록증 받기" });
eq("받은 건 완료", r.items[8], { checked: true, text: "@가나상사 서류: 4대보험 명부 받음" });

// ④ 진행사항 — 여러 줄은 한 줄로
r = mod.meetingDocNoteItems(2026, {}, { companyName: "가나상사", progress: " 기보 1억 검토\n\n다음 주 재무제표 전달 " });
eq("진행사항 한 줄", r.memo, "🤝 @가나상사 미팅 진행사항: 기보 1억 검토 / 다음 주 재무제표 전달");
eq("체크 없고 할 일 끄면 줄 0", r.items, []);

// ⑤ 업체 없을 때(화면에서는 저장이 막히지만 함수는 깨지지 않는다)
r = mod.meetingDocNoteItems(2026, { taxadj: true }, {});
eq("업체 없음", r.items, [{ checked: true, text: "서류: 세무조정 계산서 받음" }]);

console.log((fail ? "❌" : "✅") + " 미팅서류 " + pass + "/" + (pass + fail));
process.exit(fail ? 1 : 0);
