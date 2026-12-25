// 🧪 리스트형 미리보기 전용 가짜 데이터 (개발 서버 /?preview=pipeline-list 에서만 쓴다)
//  ⚠️ 실제 업체가 아니다. 운영 DB 를 부르지 않고 화면 모양만 확인하기 위한 것이다.
function cs(id, co, group, year, month, status, notes, assignee, at, amt) {
  return { id: id, request_amount: amt || "", company_id: co, business_name: "", agency_group: group, status: status, year: year, month: month,
    notes: notes || "", assignee: assignee || "", updated_at: at || (year + "-" + String(month).padStart(2, "0") + "-15T05:00:00Z"), created_at: year + "-" + String(month).padStart(2, "0") + "-01T00:00:00Z" };
}
const SO = "소상공인시장진흥공단", SB = "신용보증기금", GB = "기술보증기금", JD = "신용보증재단", JJ = "중소벤처기업진흥공단", GJ = "구조혁신&사업전환", GG = "경기도 육성자금";

export const SAMPLE_COMPANIES = [
  { id: "c1", name: "(주)한빛정밀", representative: "김도현", type: "법인", business_type: "법인사업자", industry: "제조업", region: "경기 화성시", business_number: "123-45-67890", assignee: "양호", employee_count: 24, company_info: [{ label: "2025년 영업이익", value: "182,000,000" }],
    founded_year: 2014, founded_month: 7, revenue_2023: 1573600000, revenue_2024: 2362300000, revenue_2025: 2932800000,
    loans: [{ name: "기업은행", category: "운전자금 대출", amount: "15000만" }, { name: "기보", category: "보증 (2023 실행)", amount: "20000만" }],
    credit_flags: [], requested_docs: "2023 표준재무제표증명, 2024 표준재무제표증명, 2025 가결산 재무제표", received_docs: "2023 표준재무제표증명, 2024 표준재무제표증명", status_comment: "2025 가결산 확인 중" },
  { id: "c2", name: "다온푸드", representative: "이서연", type: "개인", business_type: "개인사업자", industry: "음식점업", region: "서울 마포구", business_number: "234-56-78901", assignee: "유진", employee_count: 3, company_info: [{ label: "2025년 영업이익", value: "14,000,000" }],
    founded_year: 2021, founded_month: 9, revenue_2023: 379500000, revenue_2024: 332300000, revenue_2025: 246900000,
    loans: [{ name: "서울신보", category: "보증 (2026.11 실행)", amount: "5000만" }, { name: "국민은행", category: "신용대출", amount: "3000만" }],
    credit_flags: [], requested_docs: "2024 표준재무제표증명, 2025 부가세과세표준증명", received_docs: "2024 표준재무제표증명, 2025 부가세과세표준증명", status_comment: "매출 감소 · 진행 의사 확인 완료" },
  { id: "c3", name: "(주)세움건설", representative: "박지훈", type: "법인", industry: "건설업", region: "충남 천안시", business_number: "345-67-89012", assignee: "관호", employee_count: 31,
    founded_year: 2012, founded_month: 3, revenue_2023: 5120000000, revenue_2024: 4830000000, revenue_2025: 4410000000,
    loans: [{ name: "농협은행", category: "시설자금", amount: "35000만" }], credit_flags: ["체납"], requested_docs: "국세완납증명", received_docs: "" },
  { id: "c4", name: "그린웨이브테크(주)", representative: "최유나", type: "법인", industry: "정보통신업", region: "경기 성남시", business_number: "456-78-90123", assignee: "양호", employee_count: 18,
    founded_year: 2019, founded_month: 5, revenue_2023: 820000000, revenue_2024: 1240000000, revenue_2025: 1610000000,
    loans: [], credit_flags: [], requested_docs: "", received_docs: "" },
  { id: "c5", name: "미소베이커리", representative: "정하늘", type: "개인", industry: "제조업(제과)", region: "전북 전주시", business_number: "567-89-01234", assignee: "유진",
    founded_year: 2020, founded_month: 2, revenue_2023: 210000000, revenue_2024: 268000000, revenue_2025: 201000000,
    loans: [{ name: "전북신보", category: "보증", amount: "2000만" }], credit_flags: [], requested_docs: "부가세과세표준증명", received_docs: "" },
  { id: "c6", name: "새봄물류", representative: "오세진", type: "개인", industry: "운수업", region: "인천 서구", business_number: "678-90-12345", assignee: "지혜",
    founded_year: 2017, founded_month: 11, revenue_2023: 640000000, revenue_2024: 690000000, revenue_2025: 735000000,
    loans: [], credit_flags: [], requested_docs: "", received_docs: "" },
  { id: "c7", name: "(주)도담에듀", representative: "한지민", type: "법인", industry: "교육서비스업", region: "서울 강남구", business_number: "789-01-23456", assignee: "정원",
    founded_year: 2022, founded_month: 1, revenue_2023: 150000000, revenue_2024: 410000000, revenue_2025: 560000000,
    loans: [{ name: "중진공", category: "창업기반자금", amount: "10000만" }], credit_flags: [], requested_docs: "", received_docs: "" },
  { id: "c8", name: "해솔농산", representative: "윤태호", type: "개인", industry: "농산물 도매업", region: "경북 안동시", business_number: "890-12-34567", assignee: "동일",
    founded_year: 2016, founded_month: 6, revenue_2023: 980000000, revenue_2024: 870000000, revenue_2025: 910000000,
    loans: [], credit_flags: ["연체"], requested_docs: "", received_docs: "" },
];

export const SAMPLE_CASES = [
  // 한빛정밀 — 소진공 심사중 / 신보 실태조사 / 기보 약정 / 경기신보(재단) 진행중 / 중진공 신청전
  cs("a1", "c1", SB, 2026, 9, "진행 중", "", "양호"), cs("a2", "c1", SB, 2026, 10, "진행 중", "", "양호"),
  cs("a3", "c1", SB, 2026, 11, "심사중", "", "양호"), cs("a4", "c1", SB, 2026, 12, "실태 조사 예정", "신보 실태조사 12/27(토) 14시 확정. 대표 동석 필요, 2025 가결산 재무제표 12/26까지 요청.", "양호", "2026-12-18T02:00:00Z", "2억"),
  cs("a5", "c1", SO, 2026, 11, "온라인 신청 후 대기", "", "유진"), cs("a6", "c1", SO, 2026, 12, "심사중", "", "유진", "2026-11-27T02:00:00Z"),
  cs("a7a", "c1", GB, 2026, 9, "심사중", "", "양호"), cs("a7b", "c1", GB, 2026, 10, "실태 조사 완료", "", "양호"), cs("a7", "c1", GB, 2026, 11, "승인", "", "양호"), cs("a8", "c1", GB, 2026, 12, "약정", "", "양호", "2026-12-11T02:00:00Z", "3억"),
  cs("a9", "c1", JD, 2026, 12, "진행 중", "", "양호"), cs("a10", "c1", JJ, 2026, 12, "시작 전", "", "양호"),
  // 다온푸드 — 소진공 약정 / 재단 완료
  cs("b1", "c2", SO, 2026, 9, "심사중", "", "유진"), cs("b2", "c2", SO, 2026, 10, "실태 조사 완료", "", "유진"),
  cs("b3", "c2", SO, 2026, 11, "승인", "", "유진"), cs("b4", "c2", SO, 2026, 12, "약정", "소진공 5천만원 약정 완료. 실행 은행 지점 선택 안내 후 실행일 확정 필요.", "유진", "2026-12-17T02:00:00Z", "5천만"),
  cs("b5", "c2", JD, 2026, 11, "완료", "", "유진"),
  // 세움건설 — 신보 부결 / 재단 진행중 / 소진공 신청전
  cs("d1", "c3", SB, 2026, 11, "심사중", "", "관호"), cs("d2", "c3", SB, 2026, 12, "부결", "신보 12/9 부결(부채비율 과다). 국세 체납 해소 확인 후 재단 재신청 여부 결정.", "관호", "2026-12-16T02:00:00Z"),
  cs("d3", "c3", JD, 2026, 12, "진행 중", "", "관호"), cs("d4", "c3", SO, 2026, 12, "시작 전", "", "관호"),
  // 그린웨이브테크 — 7개 기관(전체보기 확인용)
  cs("e1", "c4", SO, 2026, 12, "완료", "", "양호"), cs("e2", "c4", SB, 2026, 12, "심사중", "", "양호"),
  cs("e3", "c4", GB, 2026, 12, "실태 조사 예정", "중진공 혁신성장 사업계획서 보완 중. 기보 실태조사 12/29 예정.", "양호", "2026-12-18T03:00:00Z"),
  cs("e4", "c4", JJ, 2026, 12, "진행 중", "", "양호"), cs("e5", "c4", JD, 2026, 12, "승인", "", "양호"),
  cs("e6", "c4", GG, 2026, 12, "시작 전", "", "양호"), cs("e7", "c4", GJ, 2026, 12, "서류 제출 완료", "", "양호"),
  // 미소베이커리 — 소진공 진행중 / 재단 심사중
  cs("f1", "c5", SO, 2026, 12, "진행 중", "대표 연락 2회 부재. 12/26 재통화 예정, 소진공 서류 0% 상태.", "유진", "2026-12-15T02:00:00Z"),
  cs("f2", "c5", JD, 2026, 12, "심사대기", "", "유진"),
  // 새봄물류 — 보류 포함
  cs("g1", "c6", SO, 2026, 10, "진행 중", "", "지혜"), cs("g2", "c6", SO, 2026, 12, "보류", "대표 요청으로 1월 이후 재개.", "지혜", "2026-12-10T02:00:00Z"),
  cs("g3", "c6", JD, 2026, 11, "승인", "", "지혜"),
  // 도담에듀 — 중진공 완료 / 신보 실태조사
  cs("h1", "c7", JJ, 2026, 10, "완료", "", "정원"), cs("h2", "c7", SB, 2026, 12, "실태 조사 완료", "실태조사 무난히 끝남. 결과 대기.", "정원", "2026-12-19T02:00:00Z"),
  // 해솔농산 — 연체로 위험
  cs("i1", "c8", SO, 2026, 12, "우선도 평가", "카드 연체 1건 확인. 해제 후 진행.", "동일", "2026-12-12T02:00:00Z"),
];

export const SAMPLE_LOGS = [
  { id: "l1", company_id: "c1", log_type: "manual_memo", memo: "신보 · 실태조사 일정 확정 (12/22)", logged_by: "양호", created_at: "2026-12-18T02:00:00Z" },
  { id: "l2", company_id: "c1", log_type: "manual_memo", memo: "기보 · 승인 → 약정 단계 진입", logged_by: "양호", created_at: "2026-12-11T02:00:00Z" },
  { id: "l3", company_id: "c1", log_type: "manual_memo", memo: "소진공 · 서류 접수 완료 → 심사중", logged_by: "유진", created_at: "2026-11-27T02:00:00Z" },
  { id: "l4", company_id: "c2", log_type: "manual_memo", memo: "소진공 · 약정 완료", logged_by: "유진", created_at: "2026-12-17T02:00:00Z" },
  { id: "l5", company_id: "c2", log_type: "manual_memo", memo: "소진공 · 승인 (5천만원)", logged_by: "유진", created_at: "2026-11-20T02:00:00Z" },
  { id: "l6", company_id: "c2", log_type: "manual_memo", memo: "서울신보 · 대출 실행 완료", logged_by: "유진", created_at: "2026-11-05T02:00:00Z" },
  { id: "l7", company_id: "c3", log_type: "manual_memo", memo: "신보 부결 통보 (부채비율)", logged_by: "관호", created_at: "2026-12-09T02:00:00Z" },
];
