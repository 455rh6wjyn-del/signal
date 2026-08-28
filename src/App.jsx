import React, { useState, useEffect, useRef, useMemo } from "react";
import storage from "./storage.js";
import { getPhoto, putPhoto, listPhotoKeys, clearPhotos } from "./photos.js";

/* 음식 태그를 모델에 물어보고 싶을 때 쓰는 중계 서버 주소.
   비워두면 아래 FOOD_RULES 로 기기 안에서 추천한다(기본값). */
const AI_ENDPOINT = import.meta.env.VITE_AI_ENDPOINT || "";

/* ═══════ 토큰 ═══════ */
const C = {
  bg: "#F5F4F9", card: "#FFFFFF", accent: "#6D5EF0", accentSoft: "#EEEBFD", accentText: "#5A4BE0",
  ink: "#1D1B26", sub: "#8B8797", line: "#EDEBF2", gray: "#A5A1B0", graySoft: "#F0EFF4",
  yellow: "#D99A2B", yellowSoft: "#FBF3E1", green: "#3FA870", greenSoft: "#E6F4EC",
  red: "#E06B5C", redSoft: "#FCEDEA", pink: "#D96BA0", pinkSoft: "#FBEAF3",
};
const font = { fontFamily: "'Pretendard','Apple SD Gothic Neo','Noto Sans KR',-apple-system,sans-serif" };

/* ═══════ 유틸 ═══════ */
const dkey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDays = (k, n) => { const d = new Date(k + "T00:00:00"); d.setDate(d.getDate() + n); return dkey(d); };
const diffDays = (a, b) => Math.round((new Date(b + "T00:00:00") - new Date(a + "T00:00:00")) / 86400000);
const daysSince = (k) => (k == null ? null : diffDays(k, dkey()));
const nowHM = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const uid = () => Math.random().toString(36).slice(2, 9);
const pctStr = (x) => `${Math.round((x || 0) * 100)}%`;
const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
const prettyDate = (k) => {
  const d = new Date(k + "T00:00:00");
  const gap = diffDays(k, dkey());
  const base = `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEK[d.getDay()]})`;
  return gap === 0 ? `오늘 · ${base}` : gap === 1 ? `어제 · ${base}` : gap === -1 ? `내일 · ${base}` : `${gap > 0 ? `${gap}일 전` : `${-gap}일 뒤`} · ${base}`;
};

const PHASES = ["월경기", "난포기", "배란기", "황체기"];
const phaseOf = (dateKey, info) => {
  if (!info?.lastPeriodStart) return null;
  const len = info.cycleLen || 28;
  let d = diffDays(info.lastPeriodStart, dateKey) % len;
  if (d < 0) d += len;
  return d < 5 ? "월경기" : d < 13 ? "난포기" : d < 16 ? "배란기" : "황체기";
};

/* ═══════ 슬롯 ═══════ */
const SKIN_SLOTS = ["아침", "저녁"];
const MEAL_MAIN = ["아침", "점심", "저녁"];
const SNACK = "간식";
const MEAL_SLOTS = [...MEAL_MAIN, SNACK];
const DEVICE_KINDS = [["absorb", "흡수 디바이스", "화장품이 잘 스며들게 도와요"], ["wipe", "닦아내는 디바이스", "화장품과 같이 쓰고 닦아내요"]];

/* ═══════ 음식 → 태그 추천 (기기 안에서 동작) ═══════
   키워드가 이름에 들어 있으면 그 태그를 얹는다. 위에서 아래로 훑으며 덮어쓰므로
   뒤쪽 규칙이 더 세다. 추천일 뿐이라 화면에서 언제든 고칠 수 있다. */
const FOOD_RULES = [
  [["샐러드", "닭가슴살", "현미", "두부", "나물", "미역", "오이", "토마토", "브로콜리", "고구마", "단호박"], { oily: 0, sugar: 1 }],
  [["회", "물회", "숙회", "초밥", "스시", "연어"], { oily: 0 }],
  [["국", "탕", "찌개", "전골", "죽"], { oily: 1 }],
  [["볶음", "구이", "전", "부침"], { oily: 2 }],
  [["삼겹살", "목살", "항정살", "오겹살", "베이컨", "족발", "보쌈", "갈비", "차돌"], { oily: 3, amount: "많이" }],
  [["장어", "곱창", "막창", "대창", "치킨", "튀김", "돈까스", "돈가스", "탕수육", "깐풍", "유린기", "감자튀김"], { oily: 3 }],
  [["피자", "라자냐", "그라탕", "크림파스타", "까르보나라"], { oily: 2, flour: true, dairy: true }],
  [["파스타", "스파게티", "라면", "국수", "칼국수", "우동", "짜장", "짬뽕", "냉면", "수제비", "빵", "토스트", "샌드위치", "버거", "햄버거", "만두", "떡볶이", "부침개", "전", "쿠키", "케이크", "도넛", "과자", "베이글", "크로와상"], { flour: true }],
  [["떡볶이", "마라", "불닭", "닭발", "엽기", "낙지볶음", "제육", "쭈꾸미", "주꾸미"], { spicy: 3 }],
  [["김치", "고추장", "비빔", "쫄면", "아귀찜", "닭갈비", "짬뽕", "김치찌개", "매운"], { spicy: 2 }],
  [["우유", "치즈", "요거트", "요구르트", "아이스크림", "버터", "생크림", "밀크"], { dairy: true }],
  [["라떼", "카페라떼", "카푸치노", "마키아토"], { dairy: true, caffeine: true }],
  [["커피", "아메리카노", "에스프레소", "콜드브루", "녹차", "홍차", "말차", "콜라", "에너지드링크", "몬스터"], { caffeine: true }],
  [["맥주", "소주", "와인", "막걸리", "위스키", "하이볼", "사케", "칵테일", "highball", "beer"], { alcohol: true }],
  [["케이크", "초콜릿", "초코", "사탕", "젤리", "도넛", "아이스크림", "탕후루", "마카롱", "빙수", "꿀", "시럽", "에이드", "주스", "콜라", "사이다", "버블티"], { sugar: 3 }],
  [["떡", "약과", "단팥", "잼", "시리얼"], { sugar: 2 }],
];
const EMPTY_TAGS = { spicy: 0, oily: 0, sugar: 0, dairy: false, flour: false, caffeine: false, alcohol: false, amount: "보통" };

/** 이름에서 태그를 추천한다. { tags, hits: ["삼겹살", …] } */
const guessTags = (rawName) => {
  const name = String(rawName || "").toLowerCase().replace(/\s/g, "");
  const tags = { ...EMPTY_TAGS };
  const hits = [];
  if (!name) return { tags, hits };
  FOOD_RULES.forEach(([words, patch]) => {
    const hit = words.find((w) => name.includes(w.toLowerCase().replace(/\s/g, "")));
    if (!hit) return;
    hits.push(hit);
    Object.entries(patch).forEach(([k, v]) => {
      if (typeof v === "number" && typeof tags[k] === "number") tags[k] = Math.max(tags[k], v);
      else tags[k] = v;
    });
  });
  return { tags, hits: [...new Set(hits)] };
};

/** 하루치 식사 태그를 사람이 읽는 한 줄로 요약한다 */
const mealSummary = (meals) => {
  if (!meals.length) return null;
  const avg = (k) => meals.reduce((a, m) => a + (m.tags?.[k] || 0), 0) / meals.length;
  const count = (k) => meals.filter((m) => m.tags?.[k]).length;
  const parts = [];
  const oily = avg("oily"), spicy = avg("spicy"), sugar = avg("sugar");
  parts.push(oily >= 2.2 ? "기름진 편" : oily >= 1.2 ? "보통" : "담백한 편");
  if (spicy >= 2) parts.push("매운 편");
  if (sugar >= 2) parts.push("단 편");
  [["flour", "밀가루"], ["dairy", "유제품"], ["caffeine", "카페인"], ["alcohol", "알코올"]].forEach(([k, l]) => {
    const n = count(k);
    if (n) parts.push(`${l} ${n}회`);
  });
  return parts.join(" · ");
};

/* ═══════ 초기값 ═══════ */
const DEFAULT = {
  settings: { waterGoal: 8, tierLow: 5, tierMid: 15, defaultLag: "2~3일 후", defaultLead: 1 },
  cycleInfo: { lastPeriodStart: null, cycleLen: 28 },
  zones: [
    { id: "z1", name: "이마", detailed: false, subs: [] },
    { id: "z2", name: "코", detailed: false, subs: [] },
    { id: "z3", name: "볼", detailed: false, subs: [] },
    { id: "z4", name: "턱", detailed: true, subs: ["턱 중앙", "턱 좌측", "턱 우측", "입 주변", "턱선·목"] },
  ],
  acneTypes: ["좁쌀", "화농성", "붉은 자국", "블랙헤드", "각질"],
  products: [
    { id: "cl1", type: "cleanser", brand: "", name: "클렌징 오일 (1차)", ing: "", verdict: "맞음", stage: "일상", testStart: null },
    { id: "cl2", type: "cleanser", brand: "", name: "폼 클렌저 (2차)", ing: "", verdict: "맞음", stage: "일상", testStart: null },
    { id: "cl3", type: "cleanser", brand: "", name: "시르미오네 비누", ing: "", verdict: "테스트중", stage: "일상", testStart: null },
    { id: "p1", type: "cosmetic", brand: "", name: "토너패드", ing: "", verdict: "테스트중", stage: "일상", testStart: null },
    { id: "p2", type: "cosmetic", brand: "", name: "비타C 세럼", ing: "", verdict: "맞음", stage: "일상", testStart: null },
    { id: "p3", type: "cosmetic", brand: "", name: "레티놀 PDRN 앰플", ing: "", verdict: "테스트중", stage: "일상", testStart: null },
    { id: "p4", type: "cosmetic", brand: "메디큐브", name: "모공패드", ing: "", verdict: "테스트중", stage: "일상", testStart: null },
    { id: "p5", type: "cosmetic", brand: "ISOI", name: "블레미쉬 패드", ing: "", verdict: "맞음", stage: "일상", testStart: null },
    { id: "p6", type: "cosmetic", brand: "", name: "로션", ing: "", verdict: "맞음", stage: "일상", testStart: null },
    { id: "p7", type: "cosmetic", brand: "", name: "크림", ing: "", verdict: "맞음", stage: "일상", testStart: null },
    { id: "p8", type: "cosmetic", brand: "", name: "슬리핑팩", ing: "", verdict: "테스트중", stage: "일상", testStart: null },
  ],
  devices: [
    { id: "d1", name: "듀얼소닉 프로페셔널 알파", icon: "⚡️", kind: "absorb", cycleDays: 7, lead: 1, lastUsed: null },
    { id: "d2", name: "알페이스S", icon: "💡", kind: "absorb", cycleDays: 3, lead: 1, lastUsed: null },
  ],
  methods: ["손", "쿼드쎄라", "패드"],
  amounts: ["소량", "보통", "듬뿍"],
  feels: ["매끈함", "촉촉함", "따가움", "화끈거림", "유분감", "무거움", "겉돎"],
  symptoms: ["소화불편", "속쓰림", "더부룩함"],
  presets: [
    { id: "r1", name: "아침 루틴", slot: "아침", cleanserIds: [], cosmeticIds: ["p1", "p2", "p6"], deviceIds: [] },
    { id: "r2", name: "저녁 루틴", slot: "저녁", cleanserIds: [], cosmeticIds: ["p1", "p3", "p7", "p8"], deviceIds: [] },
  ],
  cycles: [
    { id: "c3", name: "각질 제거", part: "피부", cycleDays: 5, lead: 1, icon: "🧽", lastDone: null },
    { id: "c4", name: "마스크팩", part: "피부", cycleDays: 4, lead: 1, icon: "🧖‍♀️", lastDone: null },
    { id: "c5", name: "체형 점검", part: "바디", cycleDays: 30, lead: 3, icon: "📐", lastDone: null },
    { id: "c6", name: "주간 얼굴 사진", part: "얼굴", cycleDays: 7, lead: 1, icon: "📷", lastDone: null },
  ],
  /* 운동은 근육과 따로 등록하고, moveIds 로 이어 붙인다.
     한 운동을 여러 근육에 물릴 수 있다(예: 폼롤러). */
  moves: [
    { id: "mv1", name: "소파 스트레칭" }, { id: "mv2", name: "폼롤러" },
    { id: "mv3", name: "목 이완 스트레칭" }, { id: "mv4", name: "힙브릿지" },
    { id: "mv5", name: "마사지볼" }, { id: "mv6", name: "발가락 벌리기" },
    { id: "mv7", name: "턱 당기기" },
  ],
  muscles: [
    { id: "m1", name: "장요근", status: "단축", cycleDays: 2, lead: 1, icon: "🦵", lastCare: null, moveIds: ["mv1", "mv2"] },
    { id: "m2", name: "흉쇄유돌근", status: "단축", cycleDays: 3, lead: 1, icon: "🧣", lastCare: null, moveIds: ["mv3"] },
    { id: "m3", name: "둔근", status: "약화", cycleDays: 2, lead: 1, icon: "🍑", lastCare: null, moveIds: ["mv4", "mv5"] },
    { id: "m4", name: "발 내재근", status: "약화", cycleDays: 3, lead: 1, icon: "🦶", lastCare: null, moveIds: ["mv6"] },
    { id: "m5", name: "심부경부굴곡근", status: "약화", cycleDays: 3, lead: 1, icon: "🙆‍♀️", lastCare: null, moveIds: ["mv7"] },
  ],
  faceTools: [
    { id: "f1", name: "옥 괄사 (넓은 면)", target: "볼·광대", cycleDays: 2, lead: 1, icon: "💎", lastUsed: null },
    { id: "f2", name: "빗형 괄사", target: "두피·측두근", cycleDays: 3, lead: 1, icon: "🪮", lastUsed: null },
    { id: "f3", name: "곡선 괄사", target: "턱선·목", cycleDays: 2, lead: 1, icon: "🌙", lastUsed: null },
  ],
  faceMetrics: ["부기", "좌우 비대칭", "턱선 흐림"],
  profile: {
    avoid: [
      { name: "코코넛오일", kind: "코메도제닉" }, { name: "이소프로필미리스테이트", kind: "코메도제닉" },
      { name: "라우르산", kind: "코메도제닉" }, { name: "라놀린", kind: "오클루시브" },
      { name: "페트롤라툼", kind: "오클루시브" }, { name: "미네랄오일", kind: "오클루시브" },
    ],
    good: ["나이아신아마이드", "살리실릭애씨드", "아젤라익애씨드", "판테놀"],
  },
  hypotheses: [], photos: [], days: {},
  savedMeals: [
    { id: "sm1", name: "아메리카노", tags: guessTags("아메리카노").tags },
    { id: "sm2", name: "카페라떼", tags: guessTags("카페라떼").tags },
    { id: "sm3", name: "물 한 컵", tags: { ...EMPTY_TAGS } },
  ],
};

const WASH_LV = ["대충", "보통", "꼼꼼히"];
const TAG_BOOLS = [["dairy", "유제품"], ["flour", "밀가루"], ["caffeine", "카페인"], ["alcohol", "알코올"]];
const TAG_LEVELS = [["spicy", "맵기"], ["oily", "기름짐"], ["sugar", "당류"]];
const LAGS = ["당일", "1일 후", "2~3일 후", "5~7일 후"];
const EFFECTS = ["피부 트러블", "속 불편", "근육 뻐근함", "얼굴 부기"];
const VERDICTS = ["맞음", "테스트중", "안맞음"];
const PRODUCT_TYPES = [["cleanser", "세안"], ["cosmetic", "기초"], ["gel", "디바이스용 젤"]];
const ICONS = ["✨", "⭐️", "❤️", "💖", "💧", "🌸", "🍋", "🧖‍♀️", "🧽", "⚡️", "💡", "📷", "📐", "💪", "🦵", "🍑", "🦶", "🧣", "🙆‍♀️", "💎", "🪮", "🌙", "🍽️", "😴", "🧠"];
const LV_TEXT = ["없음", "약간", "여러 개", "심함"];
const STAGES = ["보관중", "테스트중", "일상", "중단"];
const FEELS_CARE = ["시원함", "변화없음", "더 뻐근함"];
const TEST_DAYS = 14;

/* ═══════ 하루 기록 읽기 도우미 ═══════
   세안·화장품·디바이스가 슬롯(아침/저녁)으로 나뉜다.
   applied 배열 하나에 화장품(kind:"cosmetic")과 디바이스 사용(kind:"device")이 함께 들어간다 —
   "이 항목을 그 날 썼는가"를 물을 때 종류를 가리지 않고 한 군데만 보면 되게 하려고 그렇다. */
const washOf = (d, slot) => d?.skin?.wash?.[slot] || null;
const allCleansers = (d) => Object.values(d?.skin?.wash || {}).flatMap((w) => w?.cleansers || []);
const allWashZones = (d) => Object.values(d?.skin?.wash || {}).reduce((a, w) => ({ ...a, ...(w?.zones || {}) }), {});
const appliedOf = (d, slot) => (d?.skin?.applied || []).filter((a) => !slot || a.slot === slot);
const cosmeticsOf = (d, slot) => appliedOf(d, slot).filter((a) => a.kind !== "device");
const deviceUsesOf = (d, slot) => appliedOf(d, slot).filter((a) => a.kind === "device");
/* 그 날 그 항목(화장품이든 디바이스든)을 실제로 썼는지 — 흡수 디바이스는 화장품에 딸려서,
   닦아내는 디바이스는 함께 쓴 화장품이 딸려서 기록되므로 둘 다 훑는다 */
const usedIdsOf = (d, slot) => appliedOf(d, slot).flatMap((a) =>
  a.kind === "device" ? [a.deviceId, ...(a.withCosmeticIds || [])] : [a.productId, ...(a.absorbDeviceIds || [])]);
const mealsOf = (d, slot) => (d?.gut?.meals || []).filter((m) => !slot || m.slot === slot);
const skinSlotDone = (d, slot) => !!(washOf(d, slot)?.cleansers?.length || Object.keys(washOf(d, slot)?.zones || {}).length || appliedOf(d, slot).length);

/* ═══════ 예전 기록 이어받기 ═══════ */
const migrateDay = (d, deviceIdSet) => {
  if (!d) return d;
  const out = { ...d };
  if (d.skin) {
    const sk = { ...d.skin };
    if (sk.wash && (Array.isArray(sk.wash.cleansers) || sk.wash.zones)) {
      sk.wash = { 저녁: { cleansers: sk.wash.cleansers || [], zones: sk.wash.zones || {} } };
    }
    sk.applied = (sk.applied || []).map((a) => {
      if (a.kind === "device" || a.kind === "cosmetic") {
        return a.kind === "device"
          ? { id: a.id || uid(), kind: "device", deviceId: a.deviceId, slot: a.slot || "저녁", withCosmeticIds: a.withCosmeticIds || [], t: a.t }
          : { id: a.id || uid(), kind: "cosmetic", productId: a.productId, slot: a.slot || "저녁", amount: a.amount, method: a.method, feels: a.feels || [], absorbDeviceIds: a.absorbDeviceIds || [], t: a.t };
      }
      // 더 예전 형식: productId 하나만 있고 kind 가 없다. 디바이스 목록에 있는 id 면 device 로 옮긴다.
      const isDevice = deviceIdSet && deviceIdSet.has(a.productId);
      return isDevice
        ? { id: a.id || uid(), kind: "device", deviceId: a.productId, slot: a.slot || "저녁", withCosmeticIds: [], t: a.t }
        : { id: a.id || uid(), kind: "cosmetic", productId: a.productId, slot: a.slot || "저녁", amount: a.amount, method: a.method, feels: a.feels || [], absorbDeviceIds: [], t: a.t };
    });
    out.skin = sk;
  }
  if (d.gut) {
    out.gut = { ...d.gut, meals: (d.gut.meals || []).map((m) => ({ ...m, id: m.id || uid(), slot: m.slot || "점심" })) };
  }
  if (d.muscle) out.muscle = d.muscle.map((m) => ({ ...m, id: m.id || uid() }));
  return out;
};

const migrate = (raw) => {
  const s = { ...DEFAULT, ...(raw || {}) };
  s.settings = { ...DEFAULT.settings, ...(raw?.settings || {}) };
  s.cycleInfo = { ...DEFAULT.cycleInfo, ...(raw?.cycleInfo || {}) };
  s.profile = { ...DEFAULT.profile, ...(raw?.profile || {}) };

  // 예전엔 근육이 moves: ["이름", …] 를 직접 들고 있었다 → 운동 마스터로 분리
  if (!Array.isArray(raw?.moves)) {
    const moves = [];
    const byName = new Map();
    const pick = (nm) => {
      if (!byName.has(nm)) { const id = uid(); byName.set(nm, id); moves.push({ id, name: nm }); }
      return byName.get(nm);
    };
    s.muscles = (raw?.muscles || DEFAULT.muscles).map((m) => ({ ...m, moveIds: m.moveIds || (m.moves || []).map(pick) }));
    s.moves = moves.length ? moves : DEFAULT.moves;
  }
  s.muscles = (s.muscles || []).map((m) => { const { moves, ...rest } = m; return { ...rest, moveIds: m.moveIds || [] }; });

  // 예전엔 피부 기기(듀얼소닉 등)가 cycles 안에 섞여 있었다 → devices 로 분리
  if (!Array.isArray(raw?.devices)) {
    const fromCycles = (raw?.cycles || []).filter((c) => /듀얼소닉|알페이스/.test(c.name));
    s.devices = fromCycles.length
      ? fromCycles.map((c) => ({ id: c.id, name: c.name, icon: c.icon || "⚡️", kind: "absorb", cycleDays: c.cycleDays, lead: c.lead, lastUsed: c.lastDone }))
      : DEFAULT.devices;
    s.cycles = (raw?.cycles || DEFAULT.cycles).filter((c) => !/듀얼소닉|알페이스/.test(c.name));
  }
  s.devices = (s.devices || []).map((dv) => ({ ...dv, kind: dv.kind === "wipe" ? "wipe" : "absorb" }));

  s.presets = (raw?.presets || DEFAULT.presets).map((p) => ({
    id: p.id, name: p.name, slot: p.slot || "아침",
    cleanserIds: p.cleanserIds || [], cosmeticIds: p.cosmeticIds || p.items || [], deviceIds: p.deviceIds || [],
  }));

  const deviceIdSet = new Set(s.devices.map((dv) => dv.id));
  s.days = Object.fromEntries(Object.entries(raw?.days || {}).map(([k, d]) => [k, migrateDay(d, deviceIdSet)]));
  return s;
};

/* ═══════ 소품 ═══════
   ⚠️ 여기 있는 컴포넌트는 전부 모듈 최상단에 둔다.
   화면 컴포넌트 안에서 정의하면 글자 하나 칠 때마다 함수가 새로 만들어지고,
   리액트가 그걸 "다른 컴포넌트"로 보고 통째로 다시 그린다 → 입력창 포커스가 날아간다. */
const Card = ({ children, style }) => <div className="rounded-3xl p-5" style={{ background: C.card, ...style }}>{children}</div>;
const SectionTitle = ({ children, right }) => (
  <div className="flex items-center justify-between mb-3">
    <div className="text-base font-bold" style={{ color: C.ink }}>{children}</div>{right}
  </div>
);
const Chip = ({ active, onClick, children, tone, dense, style }) => (
  <button onClick={onClick} className={dense ? "px-2 py-1 rounded-md" : "px-2.5 py-1.5 rounded-lg"}
    style={{
      background: active ? (tone === "warn" ? C.redSoft : tone === "pink" ? C.pinkSoft : C.accentSoft) : C.graySoft,
      color: active ? (tone === "warn" ? C.red : tone === "pink" ? C.pink : C.accentText) : C.sub, border: "none",
      fontSize: dense ? 11 : 12.5, fontWeight: 600, lineHeight: 1.4, ...style,
    }}>{children}</button>
);
const Badge = ({ tone = "gray", children }) => {
  const m = { gray: [C.graySoft, C.sub], yellow: [C.yellowSoft, C.yellow], green: [C.greenSoft, C.green], red: [C.redSoft, C.red], accent: [C.accentSoft, C.accentText], pink: [C.pinkSoft, C.pink] };
  const [bg, col] = m[tone] || m.gray;
  return <span className="px-2 py-1 rounded-lg text-xs font-bold" style={{ background: bg, color: col }}>{children}</span>;
};
const Bar = ({ pct, color }) => (
  <div className="h-2 rounded-full" style={{ background: C.graySoft }}>
    <div className="h-2 rounded-full transition-all" style={{ background: color || C.accent, width: pctStr(Math.max(0, Math.min(1, pct || 0))) }} />
  </div>
);
const Field = ({ label, children }) => (
  <div className="mb-3"><div className="text-xs font-semibold mb-1.5" style={{ color: C.sub }}>{label}</div>{children}</div>
);
const NumStep = ({ value, onChange, unit, min = 1 }) => (
  <div className="flex items-center gap-2">
    <button onClick={() => onChange(Math.max(min, value - 1))} className="w-8 h-8 rounded-xl font-extrabold" style={{ background: C.card, color: C.accentText, border: "none" }}>−</button>
    <span className="text-sm font-extrabold w-16 text-center" style={{ color: C.ink }}>{value}{unit}</span>
    <button onClick={() => onChange(value + 1)} className="w-8 h-8 rounded-xl font-extrabold" style={{ background: C.card, color: C.accentText, border: "none" }}>+</button>
  </div>
);
const Input = (p) => {
  const { small, ...rest } = p;
  return (
    <input {...rest} className={(small ? "px-2.5 py-1.5 rounded-lg " : "px-3 py-2 rounded-xl ") + (p.className || "")}
      style={{ background: C.card, border: `1px solid ${C.line}`, color: C.ink, outline: "none", fontSize: small ? 12.5 : 14, ...(p.style || {}) }} />
  );
};
const Btn = ({ children, onClick, disabled, kind = "primary", className = "" }) => {
  const st = kind === "primary" ? { background: C.accent, color: "#fff" }
    : kind === "soft" ? { background: C.accentSoft, color: C.accentText }
      : kind === "danger" ? { background: C.redSoft, color: C.red }
        : { background: C.graySoft, color: C.sub };
  return (
    <button onClick={onClick} disabled={disabled} className={"py-2.5 rounded-xl text-sm font-bold " + className}
      style={{ ...st, border: "none", opacity: disabled ? 0.5 : 1 }}>{children}</button>
  );
};
const Toggle = ({ on, onClick }) => (
  <button onClick={onClick} className="w-12 h-7 rounded-full relative shrink-0" style={{ background: on ? C.accent : C.graySoft, border: "none" }}>
    <span className="absolute top-1 w-5 h-5 rounded-full bg-white transition-all" style={{ left: on ? 26 : 4 }} />
  </button>
);
const Chevron = ({ open }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" className="shrink-0"
    style={{ transform: open ? "rotate(90deg)" : "none", transition: "transform .15s" }}>
    <path d="M9 5l7 7-7 7" stroke={open ? "#6D5EF0" : "#A5A1B0"} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
/* 설정 화면의 접이식 큰 묶음(예: "피부 기록 항목") — 안쪽 항목들은 아래 카드 리스트가 담당한다 */
const Acc = ({ id, title, desc, openId, setOpen, children }) => (
  <Card style={{ padding: 0, overflow: "hidden" }}>
    <button onClick={() => setOpen(openId === id ? "" : id)} className="w-full text-left p-5" style={{ background: "none", border: "none" }}>
      <div className="flex items-center justify-between">
        <div>
          <div className="text-base font-bold" style={{ color: C.ink }}>{title}</div>
          <div className="text-xs mt-0.5" style={{ color: C.sub }}>{desc}</div>
        </div>
        <Chevron open={openId === id} />
      </div>
    </button>
    {openId === id && <div className="px-5 pb-5">{children}</div>}
  </Card>
);
const IconPick = ({ cur, onPick }) => (
  <div className="flex flex-wrap gap-1 mb-2">
    {ICONS.map((ic) => (
      <button key={ic} onClick={() => onPick(ic)} className="w-8 h-8 rounded-lg text-base"
        style={{ background: cur === ic ? C.accentSoft : C.card, border: "none" }}>{ic}</button>
    ))}
  </div>
);

/* ═══════ 드래그로 순서 바꾸기 ═══════
   포인터 이벤트만 쓴다(터치/마우스 공통) — 아이폰 사파리도 문제없이 동작한다.
   카드 자체를 누르고 8px 이상 움직이면 드래그로, 움직이지 않고 떼면 탭(열기/닫기)으로 처리한다.
   드래그 중엔 손가락 아래에 있는 카드를 document.elementFromPoint 로 찾아 표시만 하다가,
   손을 떼는 순간 한 번에 순서를 바꾼다. */
const useDragReorder = (items, onReorder) => {
  const [dragId, setDragId] = useState(null);
  const [overId, setOverId] = useState(null);
  const ref = useRef({ items, onReorder });
  ref.current = { items, onReorder };

  useEffect(() => {
    if (dragId == null) return;
    const move = (e) => {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const holder = el && el.closest("[data-drag-id]");
      if (holder) setOverId(holder.getAttribute("data-drag-id"));
    };
    const up = () => {
      setOverId((curOver) => {
        const { items: curItems, onReorder: cb } = ref.current;
        if (curOver != null && String(curOver) !== String(dragId)) {
          const arr = [...curItems];
          const from = arr.findIndex((x) => String(x.id) === String(dragId));
          const to = arr.findIndex((x) => String(x.id) === String(curOver));
          if (from !== -1 && to !== -1) {
            const [moved] = arr.splice(from, 1);
            arr.splice(to, 0, moved);
            cb(arr);
          }
        }
        return null;
      });
      setDragId(null);
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [dragId]);

  return { dragId, overId, startDrag: (id) => setDragId(id) };
};

/* 드래그 가능한 카드 하나 — 별도 손잡이 없이 카드 자체를 누른다.
   움직임이 거의 없으면 탭(onTap), 8px 이상 움직이면 드래그로 판단한다. */
const DragCard = ({ id, dragState, active, tone, onTap, children }) => {
  const { dragId, overId, startDrag } = dragState;
  const dragging = String(dragId) === String(id);
  const over = overId != null && String(overId) === String(id) && !dragging;

  const onPointerDown = (e) => {
    const sx = e.clientX, sy = e.clientY;
    let moved = false, started = false;
    const onMove = (ev) => {
      if (moved) return;
      if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > 8) {
        moved = true;
        if (!started) { started = true; startDrag(id); }
      }
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      if (!moved) onTap();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  return (
    <div data-drag-id={id} onPointerDown={onPointerDown} className="rounded-lg select-none cursor-pointer"
      style={{
        padding: "5px 9px",
        background: active ? (tone === "pink" ? C.pinkSoft : C.accentSoft) : C.graySoft,
        color: active ? (tone === "pink" ? C.pink : C.accentText) : C.sub,
        opacity: dragging ? 0.4 : 1,
        boxShadow: over ? `0 0 0 2px ${C.accent} inset` : "none",
        touchAction: "none", fontSize: 11.5, fontWeight: 600,
      }}>{children}</div>
  );
};

/* 문자열 목록(트러블 유형, 사용량 단계… 등) 전용 — 커피노트 원두 등록처럼
   아래 입력창에서 추가하면 위에 작은 카드로 쌓이고, 탭하면 그 자리에서 수정·삭제한다. */
const SimpleCardList = ({ list, onChange, placeholder, tone }) => {
  const [openIdx, setOpenIdx] = useState(-1);
  const [draftText, setDraftText] = useState("");
  const [newText, setNewText] = useState("");
  const items = list.map((t, i) => ({ id: `${i}:${t}`, text: t, i }));
  const dragState = useDragReorder(items, (reordered) => onChange(reordered.map((x) => x.text)));

  const openEdit = (i) => { setOpenIdx(i); setDraftText(list[i]); };
  const saveEdit = () => {
    if (!draftText.trim()) return;
    const copy = [...list]; copy[openIdx] = draftText.trim(); onChange(copy); setOpenIdx(-1);
  };
  const removeEdit = () => { onChange(list.filter((_, i) => i !== openIdx)); setOpenIdx(-1); };

  return (
    <div>
      <div className="flex flex-wrap gap-1.5 mb-2">
        {items.map((it) => (
          <DragCard key={it.id} id={it.id} dragState={dragState} tone={tone} active={openIdx === it.i}
            onTap={() => setOpenIdx(openIdx === it.i ? -1 : it.i)}>{it.text}</DragCard>
        ))}
        {items.length === 0 && <div className="text-xs" style={{ color: C.sub }}>항목이 없어요. 아래에서 추가해 주세요.</div>}
      </div>
      {openIdx > -1 && (
        <div className="flex items-center gap-1.5 mb-2 p-2 rounded-xl" style={{ background: C.graySoft }}>
          <Input value={draftText} onChange={(e) => setDraftText(e.target.value)} small className="flex-1" />
          <button onClick={saveEdit} className="px-2.5 py-1 rounded-lg text-xs font-bold shrink-0" style={{ background: C.accent, color: "#fff", border: "none" }}>저장</button>
          <button onClick={removeEdit} className="px-2.5 py-1 rounded-lg text-xs font-bold shrink-0" style={{ background: C.redSoft, color: C.red, border: "none" }}>삭제</button>
        </div>
      )}
      <div className="flex items-center gap-1.5">
        <Input value={newText} onChange={(e) => setNewText(e.target.value)} placeholder={placeholder} small className="flex-1" />
        <button onClick={() => { if (newText.trim()) { onChange(list.concat([newText.trim()])); setNewText(""); } }}
          className="px-2.5 py-1 rounded-lg text-xs font-bold shrink-0" style={{ background: C.accentSoft, color: C.accentText, border: "none" }}>추가</button>
      </div>
    </div>
  );
};

/* 객체 목록(주기 항목, 화장품, 디바이스, 근육, 괄사…) 전용 — 카드 줄 + 드래그 정렬은 같고,
   열었을 때 보여줄 편집 폼만 사용하는 쪽에서 정해서 넘긴다. */
const ObjectCardList = ({ items, openId, setOpenId, labelOf, toneOf, onReorder, renderEditor, addSlot }) => {
  const dragState = useDragReorder(items, onReorder);
  return (
    <div>
      <div className="flex flex-wrap gap-1.5 mb-2">
        {items.map((it) => (
          <DragCard key={it.id} id={it.id} dragState={dragState} active={openId === it.id} tone={toneOf ? toneOf(it) : undefined}
            onTap={() => setOpenId(openId === it.id ? "" : it.id)}>{labelOf(it)}</DragCard>
        ))}
        {items.length === 0 && <div className="text-xs" style={{ color: C.sub }}>항목이 없어요. 아래에서 추가해 주세요.</div>}
      </div>
      {openId && items.some((it) => it.id === openId) && (
        <div className="rounded-xl p-3 mb-2" style={{ background: C.graySoft }}>
          {renderEditor(items.find((it) => it.id === openId))}
        </div>
      )}
      {addSlot}
    </div>
  );
};

/* 날짜 이동 막대 — 지난 날짜에도 기록할 수 있다. 요란하지 않게 아주 얇게 */
/* 실제 <input type=date> 는 안 보이게 겹쳐두고, 달력 아이콘 자리를 탭하면 그게 눌린다
   (iOS 사파리에서 인라인으로 펼쳐진 날짜 입력이 레이아웃을 깨던 문제를 피했다). */
const DateBar = ({ date, setDate, isToday }) => (
  <div className="flex items-center gap-1 mb-4 px-1">
    <button onClick={() => setDate(addDays(date, -1))} className="w-7 h-7 rounded-lg text-sm shrink-0"
      style={{ background: "none", color: C.sub, border: "none" }}>‹</button>
    <div className="flex-1 flex items-baseline justify-center gap-1.5 min-w-0">
      <span className="text-sm font-bold truncate" style={{ color: isToday ? C.ink : C.accentText }}>{prettyDate(date)}</span>
      <span className="relative inline-flex items-center justify-center shrink-0" style={{ width: 18, height: 18 }}>
        <span style={{ fontSize: 12, opacity: 0.5, pointerEvents: "none" }}>📅</span>
        <input type="date" value={date} max={dkey()} onChange={(e) => e.target.value && setDate(e.target.value)}
          className="absolute inset-0" style={{ opacity: 0, border: "none", outline: "none" }} />
      </span>
    </div>
    <button onClick={() => setDate(addDays(date, 1))} disabled={isToday}
      className="w-7 h-7 rounded-lg text-sm shrink-0" style={{ background: "none", color: C.sub, border: "none", opacity: isToday ? 0.3 : 1 }}>›</button>
    {!isToday && (
      <button onClick={() => setDate(dkey())} className="px-2.5 h-7 rounded-lg text-xs font-bold shrink-0"
        style={{ background: C.accentSoft, color: C.accentText, border: "none" }}>오늘</button>
    )}
  </div>
);

const shrink = (file, max = 520) => new Promise((res, rej) => {
  const url = URL.createObjectURL(file);
  const im = new Image();
  im.onload = () => {
    URL.revokeObjectURL(url);
    const sc = Math.min(1, max / Math.max(im.width, im.height));
    const cv = document.createElement("canvas");
    cv.width = Math.round(im.width * sc); cv.height = Math.round(im.height * sc);
    cv.getContext("2d").drawImage(im, 0, 0, cv.width, cv.height);
    cv.toBlob((blob) => (blob ? res(blob) : rej(new Error("이미지를 변환하지 못했어요."))), "image/jpeg", 0.7);
  };
  im.onerror = () => { URL.revokeObjectURL(url); rej(new Error("이미지를 읽지 못했어요.")); };
  im.src = url;
});

/* ═══════ 홈 ═══════ */
/* 정보 표시용 카드 — 눌러서 완료 처리하는 기능은 없다.
   기록은 각 탭(피부/바디)에서 직접 한다. 크기를 줄여서 한눈에 여러 개가 들어오게 했다. */
/* 이름 길이와 상관없이 카드 모양이 늘 같도록 높이를 고정하고, 세 줄을 균등하게 나눈다 */
const Tile = ({ it }) => {
  const tone = it.over ? C.red : it.due ? C.yellow : C.green;
  const head = it.gap === null ? "처음" : it.over ? `+${it.gap - it.cycleDays + 1}일` : `D-${Math.max(0, it.left)}`;
  return (
    <div className="rounded-2xl p-3 flex flex-col justify-between" style={{ background: C.card, height: 92 }}>
      <div className="flex items-center gap-1.5">
        <span className="text-sm shrink-0">{it.icon}</span>
        <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: tone }} />
        <span className="text-xs font-semibold truncate" style={{ color: C.sub }}>{it.part}</span>
      </div>
      <div className="text-xs font-bold leading-tight truncate" style={{ color: C.ink }}>{it.name}</div>
      <div className="flex items-baseline gap-1">
        <span className="text-base font-extrabold" style={{ color: tone }}>{head}</span>
        <span className="text-[10px]" style={{ color: C.sub }}>{it.gap === null ? "기록 없음" : `${it.gap}일째`}</span>
      </div>
    </div>
  );
};

/* 가로 스크롤 카드 줄 — 세 장씩 보이고 옆으로 밀어 더 본다 */
const HScroll = ({ children }) => (
  <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4" style={{ scrollSnapType: "x mandatory", WebkitOverflowScrolling: "touch" }}>
    {React.Children.map(children, (c) => (
      <div className="shrink-0" style={{ width: "calc(33.33% - 6px)", scrollSnapAlign: "start" }}>{c}</div>
    ))}
  </div>
);

function HomeTab({ state, setState, day, setDay, board, bestPattern, causeLabel, tierOf, tierMsg, setTab, todayPhase, alerts, testInfo, fetchWeather, wxBusy, wxErr, isToday }) {
  const c = day.common || {};
  const setCommon = (p) => setDay({ common: { ...c, ...p } });
  const due = board.filter((b) => b.due), soon = board.filter((b) => !b.due);
  const meals = mealsOf(day);
  const summary = mealSummary(meals);

  return (
    <div className="space-y-4">
      {meals.length > 0 && (
        <Card style={{ borderLeft: `4px solid ${C.green}` }}>
          <SectionTitle right={<Badge tone="green">{meals.length}끼</Badge>}>🍽️ {isToday ? "오늘" : "이 날"} 식사</SectionTitle>
          <div className="text-sm font-bold mb-2" style={{ color: C.ink }}>{summary}</div>
          {MEAL_SLOTS.map((slot) => {
            const list = mealsOf(day, slot);
            if (!list.length) return null;
            return (
              <div key={slot} className="flex items-start gap-2 text-sm mb-1">
                <span className="text-xs font-bold w-8 shrink-0 pt-0.5" style={{ color: C.sub }}>{slot}</span>
                <span className="flex-1" style={{ color: C.ink }}>{list.map((m) => m.name).join(", ")}</span>
              </div>
            );
          })}
        </Card>
      )}

      <div className="flex items-center justify-between px-1">
        <div className="text-base font-extrabold" style={{ color: C.ink }}>⭐️ 지금 할 때 됐어요</div>
        <Badge tone={due.length ? "red" : "green"}>{due.length}건</Badge>
      </div>
      {due.length === 0
        ? <Card><div className="text-sm" style={{ color: C.sub }}>다 챙겼어요! 오늘은 여유롭네요 ✨</div></Card>
        : <HScroll>{due.map((it) => <Tile key={it.key} it={it} />)}</HScroll>}

      <div className="flex items-center justify-between px-1 pt-1">
        <div className="text-base font-extrabold" style={{ color: C.ink }}>🗓️ 다가오는 항목</div>
        <button onClick={() => setTab("settings")} className="text-xs font-bold" style={{ background: "none", border: "none", color: C.accentText }}>주기 설정 →</button>
      </div>
      {soon.length === 0
        ? <Card><div className="text-sm" style={{ color: C.sub }}>표시할 항목이 없어요.</div></Card>
        : <HScroll>{soon.map((it) => <Tile key={it.key} it={it} />)}</HScroll>}

      {alerts.testing.length > 0 && (
        <Card style={{ borderLeft: `4px solid ${C.yellow}` }}>
          <SectionTitle>🧪 테스트 중인 제품</SectionTitle>
          {alerts.testing.map((p) => {
            const t = testInfo(p);
            return (
              <div key={p.id} className="mb-2.5">
                <div className="text-sm font-bold" style={{ color: C.ink }}>{p.name} · 테스트 {t?.dayN}일차</div>
                {t?.done ? (
                  <div className="text-xs mt-1" style={{ color: C.accentText }}>
                    2주 완료 — 테스트 중 트러블 {t.during.n ? pctStr(t.during.rate) : "–"} vs 직전 2주 {t.before.n ? pctStr(t.before.rate) : "–"} · 설정에서 판정해 주세요
                  </div>
                ) : <div className="text-xs mt-1" style={{ color: C.sub }}>{TEST_DAYS - t.dayN}일 남음 · 이 기간엔 다른 새 제품을 같이 시작하지 않는 게 좋아요</div>}
              </div>
            );
          })}
        </Card>
      )}

      <Card>
        <SectionTitle right={todayPhase ? <Badge tone="pink">🌸 {todayPhase}</Badge> : null}>❤️ 공통 컨디션</SectionTitle>
        <Field label="😴 수면 · 애플 건강 앱에 뜨는 시간을 그대로 입력해도 돼요">
          <div className="flex items-center gap-2 mb-1.5">
            <input type="number" min="0" max="14" step="0.5" placeholder="시간"
              value={c.sleepHours ?? ""} onChange={(e) => { const v = e.target.value; setCommon({ sleepHours: v === "" ? null : Number(v) }); }}
              className="w-20 px-3 py-2 rounded-xl text-sm" style={{ background: C.card, border: `1px solid ${C.line}`, color: C.ink, outline: "none" }} />
            <span className="text-xs" style={{ color: C.sub }}>시간</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {["6시간 이하", "7시간", "8시간 이상"].map((v) => (
              <Chip key={v} active={c.sleep === v} onClick={() => setCommon({ sleep: c.sleep === v ? null : v })}>{v}</Chip>
            ))}
          </div>
        </Field>
        <Field label="🧠 스트레스">
          <div className="flex flex-wrap gap-1.5">
            {["낮음", "보통", "높음"].map((v) => (
              <Chip key={v} active={c.stress === v} onClick={() => setCommon({ stress: c.stress === v ? null : v })}>{v}</Chip>
            ))}
          </div>
        </Field>
        <div className="flex items-center justify-between mb-3">
          <div className="text-xs font-semibold" style={{ color: C.sub }}>
            💧 물 <span className="font-extrabold text-sm" style={{ color: C.ink }}>{c.water || 0}</span> / {state.settings.waterGoal}잔
          </div>
          <div className="flex gap-1.5">
            <Chip onClick={() => setCommon({ water: Math.max(0, (c.water || 0) - 1) })}>−1</Chip>
            <Chip active onClick={() => setCommon({ water: (c.water || 0) + 1 })}>+1잔</Chip>
          </div>
        </div>
        <div className="pt-3" style={{ borderTop: `1px solid ${C.line}` }}>
          <div className="flex items-center justify-between">
            <div className="text-xs font-semibold" style={{ color: C.sub }}>
              🌤️ 날씨 {c.weather ? <span className="font-extrabold text-sm" style={{ color: C.ink }}>{c.weather.temp}℃ · 습도 {c.weather.hum}%</span> : "미수집"}
            </div>
            <Chip active={!c.weather} onClick={fetchWeather}>{wxBusy ? "가져오는 중…" : c.weather ? "다시 가져오기" : "위치로 가져오기"}</Chip>
          </div>
          {wxErr && <div className="text-xs mt-1.5" style={{ color: C.red }}>{wxErr}</div>}
          {!c.weather && !wxErr && <div className="text-xs mt-1.5" style={{ color: C.gray }}>건조한 날·추운 날이 트러블과 관련 있는지 자동으로 같이 봐줘요.</div>}
        </div>
      </Card>

      <Card>
        <SectionTitle>🍎 애플 건강 앱 연동</SectionTitle>
        <div className="text-sm mb-2" style={{ color: C.ink }}>
          이 앱은 사파리로 열리는 웹앱(PWA)이라, 애플 건강 앱의 수면·걸음수를 자동으로 가져올 방법이 없어요.
        </div>
        <div className="text-xs p-3 rounded-xl" style={{ background: C.graySoft, color: C.sub }}>
          HealthKit은 iOS 앱에만 열려 있는 기능이라 웹 페이지에는 애초에 권한 창 자체가 뜨지 않아요.
          지금은 건강 앱을 열어서 숫자를 확인한 뒤, 위 수면 칸에 그대로 옮겨 적는 게 제일 가까운 방법이에요.
        </div>
      </Card>

      <Card style={{ borderLeft: `4px solid ${C.accent}` }}>
        <SectionTitle>🔍 최근 발견한 패턴</SectionTitle>
        {bestPattern ? (
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Badge tone={bestPattern.auto ? "accent" : "pink"}>{bestPattern.auto ? "🤖 자동 탐지" : "🔍 직접 등록"}</Badge>
            </div>
            <div className="text-sm font-bold mb-1" style={{ color: C.ink }}>{causeLabel(bestPattern.h.cause)} → {bestPattern.h.effect} ({bestPattern.h.lag})</div>
            <Badge tone={tierOf(bestPattern.n)}>{tierMsg(bestPattern.n, bestPattern.match)}</Badge>
            <div className="text-xs mt-2" style={{ color: C.sub }}>한 날 {pctStr(bestPattern.withRate)} vs 안 한 날 {pctStr(bestPattern.withoutRate)}</div>
          </div>
        ) : <div className="text-sm" style={{ color: C.sub }}>기록이 쌓이면 자동으로 후보를 찾아 여기에 보여줘요. 리포트 → 분석에서 전체를 볼 수 있어요.</div>}
        <div className="text-xs mt-2" style={{ color: C.gray }}>※ 상관관계이지 원인이라는 뜻은 아니에요</div>
      </Card>
    </div>
  );
}

/* ═══════ 피부 ═══════
   슬롯(아침/저녁) 하나를 통째로 초안으로 만들고, "저장하기" 한 번으로 세안·화장품·디바이스를
   같이 확정한다. 화장품 하나 누른다고 바로 기록되지 않는다 — 전부 고른 다음에 저장한다. */

/* 루틴 — 이 탭 안에서 등록·수정한다(설정 탭이 아니라). 톱니바�퀴를 누르면 관리 패널이 펼쳐진다. */
function RoutinePanel({ presets, setState, slot, products, devices, onLoad }) {
  const [gearOpen, setGearOpen] = useState(false);
  const [editId, setEditId] = useState("");
  const [draft, setDraft] = useState(null);
  const list = presets.filter((p) => p.slot === slot);
  const cleansers = products.filter((p) => p.type === "cleanser");
  const cosmetics = products.filter((p) => p.type === "cosmetic" || p.type === "gel");

  const startNew = () => { setEditId("new"); setDraft({ name: "", cleanserIds: [], cosmeticIds: [], deviceIds: [] }); };
  const startEdit = (p) => { setEditId(p.id); setDraft({ name: p.name, cleanserIds: p.cleanserIds, cosmeticIds: p.cosmeticIds, deviceIds: p.deviceIds }); };
  const cancel = () => { setEditId(""); setDraft(null); };
  const save = () => {
    if (!draft.name.trim()) return;
    if (editId === "new") {
      setState((s) => ({ ...s, presets: s.presets.concat([{ id: uid(), name: draft.name.trim(), slot, cleanserIds: draft.cleanserIds, cosmeticIds: draft.cosmeticIds, deviceIds: draft.deviceIds }]) }));
    } else {
      setState((s) => ({ ...s, presets: s.presets.map((p) => p.id === editId ? { ...p, name: draft.name.trim(), cleanserIds: draft.cleanserIds, cosmeticIds: draft.cosmeticIds, deviceIds: draft.deviceIds } : p) }));
    }
    cancel();
  };
  const remove = () => { setState((s) => ({ ...s, presets: s.presets.filter((p) => p.id !== editId) })); cancel(); };
  const toggleIn = (key, id) => setDraft((d) => ({ ...d, [key]: d[key].includes(id) ? d[key].filter((x) => x !== id) : d[key].concat(id) }));

  return (
    <Card>
      <div className="flex items-center gap-1.5 mb-2">
        <div className="text-xs font-semibold flex-1" style={{ color: C.sub }}>🧴 {slot} 루틴 · 눌러서 아래 칸에 불러오기</div>
        <button onClick={() => setGearOpen((v) => !v)} className="w-7 h-7 rounded-lg text-sm shrink-0"
          style={{ background: gearOpen ? C.accent : C.graySoft, color: gearOpen ? "#fff" : C.sub, border: "none" }}>⚙️</button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {list.length === 0 && <div className="text-xs" style={{ color: C.sub }}>등록된 루틴이 없어요. 톱니바퀴를 눌러 만들어 보세요.</div>}
        {list.map((p) => <Chip key={p.id} onClick={() => onLoad(p)}>{p.name}</Chip>)}
      </div>

      {gearOpen && (
        <div className="mt-3 pt-3" style={{ borderTop: `1px solid ${C.line}` }}>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {list.map((p) => (
              <Chip key={p.id} tone="pink" active={editId === p.id} onClick={() => editId === p.id ? cancel() : startEdit(p)}>{p.name}</Chip>
            ))}
            <button onClick={startNew} className="px-2.5 py-2 rounded-xl text-sm font-semibold" style={{ background: C.accentSoft, color: C.accentText, border: "none" }}>+ 새 루틴</button>
          </div>
          {editId && draft && (
            <div className="rounded-xl p-3" style={{ background: C.graySoft }}>
              <Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="루틴 이름" className="w-full mb-2" />
              {cleansers.length > 0 && (
                <Field label="세안">
                  <div className="flex flex-wrap gap-1.5">
                    {cleansers.map((p) => <Chip key={p.id} dense active={draft.cleanserIds.includes(p.id)} onClick={() => toggleIn("cleanserIds", p.id)}>{p.name}</Chip>)}
                  </div>
                </Field>
              )}
              <Field label="화장품">
                <div className="flex flex-wrap gap-1.5">
                  {cosmetics.map((p) => <Chip key={p.id} dense active={draft.cosmeticIds.includes(p.id)} onClick={() => toggleIn("cosmeticIds", p.id)}>{p.name}</Chip>)}
                </div>
              </Field>
              {devices.length > 0 && (
                <Field label="디바이스">
                  <div className="flex flex-wrap gap-1.5">
                    {devices.map((d) => <Chip key={d.id} dense active={draft.deviceIds.includes(d.id)} onClick={() => toggleIn("deviceIds", d.id)}>{d.icon} {d.name}</Chip>)}
                  </div>
                </Field>
              )}
              <div className="flex gap-2 mt-1">
                {editId !== "new" && <Btn kind="danger" className="px-4 py-2! text-xs" onClick={remove}>삭제</Btn>}
                <Btn className="flex-1 py-2! text-xs" onClick={save}>{editId === "new" ? "등록" : "저장"}</Btn>
              </div>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

function SkinSlotEditor({ date, slot, day, setDay, state, setState, flash }) {
  const skin = day.skin || {};
  const cleansersAll = state.products.filter((p) => p.type === "cleanser");
  const cosmeticsAll = state.products.filter((p) => p.type === "cosmetic" || p.type === "gel");
  const absorbDevices = state.devices.filter((d) => d.kind === "absorb");
  const wipeDevices = state.devices.filter((d) => d.kind === "wipe");

  const wash = washOf(day, slot) || { cleansers: [], zones: {} };
  const cosmetics = cosmeticsOf(day, slot);
  const devs = deviceUsesOf(day, slot);
  const sig = JSON.stringify([wash, cosmetics, devs]);

  const initial = useMemo(() => {
    const first = cosmetics[0];
    return {
      cleanserIds: wash.cleansers || [], washZones: wash.zones || {},
      cosmeticIds: cosmetics.map((a) => a.productId),
      amount: first?.amount || "보통", method: first?.method || "손", feels: first?.feels || [],
      absorbDeviceIds: first?.absorbDeviceIds || [],
      wipeDeviceIds: devs.map((a) => a.deviceId),
      wipeWithCosmeticIds: devs[0]?.withCosmeticIds || [],
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  const [draft, setDraft] = useState(initial);
  useEffect(() => { setDraft(initial); }, [initial]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);

  const toggle = (key, id) => setDraft((d) => ({ ...d, [key]: d[key].includes(id) ? d[key].filter((x) => x !== id) : d[key].concat(id) }));
  const loadPreset = (p) => {
    const absorb = p.deviceIds.filter((id) => absorbDevices.some((d) => d.id === id));
    const wipe = p.deviceIds.filter((id) => wipeDevices.some((d) => d.id === id));
    setDraft((d) => ({ ...d, cleanserIds: p.cleanserIds, cosmeticIds: p.cosmeticIds, absorbDeviceIds: absorb, wipeDeviceIds: wipe, wipeWithCosmeticIds: p.cosmeticIds }));
    flash(`${p.name} 불러옴 · 확인하고 저장하세요`);
  };
  const cycleWashZone = (name) => setDraft((d) => ({ ...d, washZones: { ...d.washZones, [name]: WASH_LV[(WASH_LV.indexOf(d.washZones[name]) + 1) % WASH_LV.length] } }));

  const save = () => {
    const others = (skin.applied || []).filter((a) => a.slot !== slot);
    const cosmeticEntries = draft.cosmeticIds.map((pid) => ({
      id: uid(), kind: "cosmetic", productId: pid, slot, amount: draft.amount, method: draft.method, feels: draft.feels, absorbDeviceIds: draft.absorbDeviceIds, t: nowHM(),
    }));
    const deviceEntries = draft.wipeDeviceIds.map((did) => ({
      id: uid(), kind: "device", deviceId: did, slot, withCosmeticIds: draft.wipeWithCosmeticIds, t: nowHM(),
    }));
    setDay({ skin: { ...skin, wash: { ...(skin.wash || {}), [slot]: { cleansers: draft.cleanserIds, zones: draft.washZones } }, applied: [...others, ...cosmeticEntries, ...deviceEntries] } });
    const usedDeviceIds = new Set([...draft.absorbDeviceIds, ...draft.wipeDeviceIds]);
    if (usedDeviceIds.size) setState((s) => ({ ...s, devices: s.devices.map((dv) => usedDeviceIds.has(dv.id) ? { ...dv, lastUsed: date } : dv) }));
    flash(`${slot} 기록 저장됨 ✓`);
  };

  const nameOfLocal = (id) => {
    const p = state.products.find((x) => x.id === id); if (p) return `${p.brand ? p.brand + " " : ""}${p.name}`;
    const d = state.devices.find((x) => x.id === id); return d ? d.name : "항목";
  };
  const deleteSavedCleanser = (id) => setDay({ skin: { ...skin, wash: { ...(skin.wash || {}), [slot]: { ...wash, cleansers: (wash.cleansers || []).filter((x) => x !== id) } } } });
  const deleteSavedApplied = (id) => setDay({ skin: { ...skin, applied: (skin.applied || []).filter((x) => x.id !== id) } });

  return (
    <>
      <RoutinePanel presets={state.presets} setState={setState} slot={slot} products={state.products} devices={state.devices} onLoad={loadPreset} />

      <Card>
        <SectionTitle>Step 1. {slot} 세안</SectionTitle>
        <Field label="클렌징 제품">
          {cleansersAll.length === 0 && <div className="text-xs mb-2" style={{ color: C.sub }}>설정 → 내 화장품에서 클렌징을 등록해 주세요.</div>}
          <div className="flex flex-wrap gap-1.5">
            {cleansersAll.map((p) => (
              <Chip key={p.id} active={draft.cleanserIds.includes(p.id)} onClick={() => toggle("cleanserIds", p.id)}>{p.brand ? `${p.brand} ` : ""}{p.name}</Chip>
            ))}
          </div>
        </Field>
        <Field label="부위별 세정 강도 · 탭해서 바꾸기">
          <div className="grid grid-cols-4 gap-2">
            {state.zones.map((z) => {
              const v = draft.washZones[z.name];
              return (
                <button key={z.id} onClick={() => cycleWashZone(z.name)} className="rounded-2xl py-3 text-center" style={{ background: v ? C.accentSoft : C.graySoft, border: "none" }}>
                  <div className="text-sm font-bold" style={{ color: v ? C.accentText : C.sub }}>{z.name}</div>
                  <div className="text-xs mt-0.5" style={{ color: v ? C.accentText : C.gray }}>{v || "미입력"}</div>
                </button>
              );
            })}
          </div>
        </Field>
      </Card>

      <Card>
        <SectionTitle>Step 2. {slot} 화장품</SectionTitle>
        <Field label="바른 화장품 · 여러 개 선택 가능">
          <div className="flex flex-wrap gap-1.5">
            {cosmeticsAll.map((p) => (
              <Chip key={p.id} active={draft.cosmeticIds.includes(p.id)} tone={p.verdict === "안맞음" ? "warn" : undefined}
                onClick={() => toggle("cosmeticIds", p.id)}>{p.brand ? `${p.brand} ` : ""}{p.name}{p.verdict === "안맞음" ? " ⚠" : ""}</Chip>
            ))}
          </div>
        </Field>
        {draft.cosmeticIds.length > 0 && (
          <>
            <Field label="양"><div className="flex gap-1.5">{state.amounts.map((a) => <Chip key={a} active={draft.amount === a} onClick={() => setDraft({ ...draft, amount: a })}>{a}</Chip>)}</div></Field>
            <Field label="방법"><div className="flex gap-1.5 flex-wrap">{state.methods.map((m) => <Chip key={m} active={draft.method === m} onClick={() => setDraft({ ...draft, method: m })}>{m}</Chip>)}</div></Field>
            <Field label="느낌">
              <div className="flex gap-1.5 flex-wrap">
                {state.feels.map((f) => (
                  <Chip key={f} active={draft.feels.includes(f)} tone={["따가움", "화끈거림"].includes(f) ? "warn" : undefined} onClick={() => toggle("feels", f)}>{f}</Chip>
                ))}
              </div>
            </Field>
            {absorbDevices.length > 0 && (
              <Field label="흡수 디바이스 · 이 화장품들을 흡수시키는 데 쓴 기기">
                <div className="flex flex-wrap gap-1.5">
                  {absorbDevices.map((d) => <Chip key={d.id} active={draft.absorbDeviceIds.includes(d.id)} onClick={() => toggle("absorbDeviceIds", d.id)}>{d.icon} {d.name}</Chip>)}
                </div>
              </Field>
            )}
          </>
        )}
      </Card>

      {wipeDevices.length > 0 && (
        <Card>
          <SectionTitle>Step 3. {slot} 디바이스</SectionTitle>
          <Field label="닦아내는 디바이스">
            <div className="flex flex-wrap gap-1.5">
              {wipeDevices.map((d) => <Chip key={d.id} active={draft.wipeDeviceIds.includes(d.id)} onClick={() => toggle("wipeDeviceIds", d.id)}>{d.icon} {d.name}</Chip>)}
            </div>
          </Field>
          {draft.wipeDeviceIds.length > 0 && cosmeticsAll.length > 0 && (
            <Field label="함께 쓴 화장품">
              <div className="flex flex-wrap gap-1.5">
                {(draft.cosmeticIds.length ? cosmeticsAll.filter((p) => draft.cosmeticIds.includes(p.id)) : cosmeticsAll).map((p) => (
                  <Chip key={p.id} active={draft.wipeWithCosmeticIds.includes(p.id)} onClick={() => toggle("wipeWithCosmeticIds", p.id)}>{p.name}</Chip>
                ))}
              </div>
            </Field>
          )}
        </Card>
      )}

      <Btn className="w-full" disabled={!dirty} onClick={save}>{dirty ? `${slot} 기록 저장하기` : "저장됨 ✓"}</Btn>

      {(wash.cleansers?.length > 0 || cosmetics.length > 0 || devs.length > 0) && (
        <Card>
          <SectionTitle>🗂️ {slot}에 저장된 기록 <span className="text-xs font-normal" style={{ color: C.sub }}>· 바로 삭제 가능</span></SectionTitle>
          {(wash.cleansers || []).map((id) => (
            <div key={id} className="flex items-center gap-2 text-sm mb-1.5">
              <span>🫧</span><span className="flex-1" style={{ color: C.ink }}>{nameOfLocal(id)}</span>
              <button onClick={() => deleteSavedCleanser(id)} className="text-xs" style={{ background: "none", border: "none", color: C.red }}>삭제</button>
            </div>
          ))}
          {cosmetics.map((a) => (
            <div key={a.id} className="flex items-center gap-2 text-sm mb-1.5">
              <span>💧</span><span className="flex-1" style={{ color: C.ink }}>{nameOfLocal(a.productId)} <span className="text-xs" style={{ color: C.sub }}>{a.amount}/{a.method}</span></span>
              <button onClick={() => deleteSavedApplied(a.id)} className="text-xs" style={{ background: "none", border: "none", color: C.red }}>삭제</button>
            </div>
          ))}
          {devs.map((a) => (
            <div key={a.id} className="flex items-center gap-2 text-sm mb-1.5">
              <span>🔌</span><span className="flex-1" style={{ color: C.ink }}>{nameOfLocal(a.deviceId)}</span>
              <button onClick={() => deleteSavedApplied(a.id)} className="text-xs" style={{ background: "none", border: "none", color: C.red }}>삭제</button>
            </div>
          ))}
        </Card>
      )}
    </>
  );
}

const SkinResultCard = ({ zones, acneTypes, initial, onSave }) => {
  const [draft, setDraft] = useState(initial || { zones: {}, subs: {}, types: {} });
  const [detailZone, setDetailZone] = useState(null);
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial || { zones: {}, subs: {}, types: {} });
  const tColor = (v) => v === undefined ? C.graySoft : v === 0 ? C.greenSoft : v === 1 ? C.yellowSoft : v === 2 ? "#F7D9C4" : C.redSoft;
  const tText = (v) => v === undefined ? "미입력" : LV_TEXT[v];
  const cycleTrouble = (z) => setDraft((d) => ({ ...d, zones: { ...d.zones, [z]: d.zones[z] === undefined ? 0 : (d.zones[z] + 1) % 4 } }));
  const setSub = (zone, sub, v) => setDraft((d) => ({ ...d, subs: { ...d.subs, [`${zone}>${sub}`]: v } }));
  const toggleType = (zone, t) => setDraft((d) => {
    const cur = d.types[zone] || [];
    return { ...d, types: { ...d.types, [zone]: cur.includes(t) ? cur.filter((x) => x !== t) : cur.concat(t) } };
  });

  return (
    <Card>
      <SectionTitle right={dirty ? <Badge tone="accent">저장 안 됨</Badge> : null}>🔎 피부 상태 <span className="text-xs font-normal" style={{ color: C.sub }}>· 하루 한 번 · 탭 후 저장</span></SectionTitle>
      <div className="grid grid-cols-4 gap-2 mb-2">
        {zones.map((z) => {
          const v = draft.zones[z.name];
          return (
            <div key={z.id}>
              <button onClick={() => cycleTrouble(z.name)} className="w-full rounded-2xl py-3 text-center" style={{ background: tColor(v), border: "none" }}>
                <div className="text-sm font-bold" style={{ color: v >= 2 ? C.red : C.ink }}>{z.name}</div>
                <div className="text-xs mt-0.5" style={{ color: v >= 2 ? C.red : C.sub }}>{tText(v)}</div>
              </button>
              {z.detailed && (
                <button onClick={() => setDetailZone(detailZone === z.name ? null : z.name)} className="w-full mt-1 py-1 rounded-lg text-xs font-bold"
                  style={{ background: detailZone === z.name ? C.accent : C.accentSoft, color: detailZone === z.name ? "#fff" : C.accentText, border: "none" }}>
                  자세히
                </button>
              )}
            </div>
          );
        })}
      </div>

      {detailZone && (() => {
        const z = zones.find((x) => x.name === detailZone);
        return (
          <div className="rounded-2xl p-3 mt-3 mb-3" style={{ background: C.graySoft }}>
            <div className="text-sm font-extrabold mb-2" style={{ color: C.ink }}>🔬 {detailZone} 세부 기록</div>
            <Field label="세부 위치별 정도">
              {z.subs.map((s) => {
                const v = draft.subs[`${detailZone}>${s}`];
                return (
                  <div key={s} className="flex items-center gap-1.5 mb-1.5 flex-wrap">
                    <span className="text-xs font-bold w-20" style={{ color: C.ink }}>{s}</span>
                    {[0, 1, 2, 3].map((n) => (
                      <Chip key={n} active={v === n} tone={n >= 2 ? "warn" : undefined} onClick={() => setSub(detailZone, s, n)}>{LV_TEXT[n]}</Chip>
                    ))}
                  </div>
                );
              })}
            </Field>
            <Field label="트러블 유형 (여러 개 선택)">
              <div className="flex flex-wrap gap-1.5">
                {acneTypes.map((t) => (
                  <Chip key={t} active={(draft.types[detailZone] || []).includes(t)} onClick={() => toggleType(detailZone, t)}>{t}</Chip>
                ))}
              </div>
            </Field>
            <div className="text-xs" style={{ color: C.gray }}>세부 위치와 유형은 설정 → 피부 기록 항목에서 편집할 수 있어요.</div>
          </div>
        );
      })()}

      <Btn kind={dirty ? "primary" : "ghost"} className="w-full" disabled={!dirty} onClick={() => onSave(draft)}>{dirty ? "저장" : "저장됨"}</Btn>
    </Card>
  );
};

function SkinTab({ state, setState, day, setDay, flash, date }) {
  const [slot, setSlot] = useState("저녁");
  const skin = day.skin || {};
  const saveSkinResult = (result) => { setDay({ skin: { ...skin, result } }); flash("피부 상태 저장됨"); };

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {SKIN_SLOTS.map((s) => (
          <button key={s} onClick={() => setSlot(s)} className="flex-1 py-3 rounded-2xl text-sm font-bold flex items-center justify-center gap-1.5"
            style={{ background: slot === s ? C.accent : C.card, color: slot === s ? "#fff" : C.sub, border: "none" }}>
            {s === "아침" ? "🌤️" : "🌙"} {s}
            {skinSlotDone(day, s) && <span className="w-1.5 h-1.5 rounded-full" style={{ background: slot === s ? "#fff" : C.green }} />}
          </button>
        ))}
      </div>

      <SkinSlotEditor key={`${date}-${slot}`} date={date} slot={slot} day={day} setDay={setDay} state={state} setState={setState} flash={flash} />

      <SkinResultCard key={date} zones={state.zones} acneTypes={state.acneTypes} initial={skin.result} onSave={saveSkinResult} />
    </div>
  );
}

/* ═══════ 근육 + 얼굴 ═══════ */
function MuscleTab({ state, setState, day, setDay, today, flash, photos, addPhoto }) {
  const [sub, setSub] = useState("body");
  const [carePick, setCarePick] = useState(null);
  const [cmp, setCmp] = useState(null);
  const fileRef = useRef(null);
  const sessions = day.muscle || [];
  const face = day.face || {};
  const moveById = (id) => state.moves.find((m) => m.id === id);

  const feelStats = (mId, moveId) => {
    let good = 0;
    Object.values(state.days).forEach((d) => (d.muscle || []).forEach((s) => {
      if (s.muscleId === mId && s.moveId === moveId && s.feel === "시원함") good++;
    }));
    return good;
  };
  const recordCare = (m, moveId, feel) => {
    setState((s) => ({ ...s, muscles: s.muscles.map((x) => x.id === m.id ? { ...x, lastCare: today } : x) }));
    setDay({ muscle: sessions.concat([{ id: uid(), muscleId: m.id, moveId, feel, t: nowHM() }]) });
    setCarePick(null); flash("케어 기록 완료 💪");
  };
  const deleteCare = (id) => setDay({ muscle: sessions.filter((s) => s.id !== id) });
  const useTool = (f) => {
    setState((s) => ({ ...s, faceTools: s.faceTools.map((x) => x.id === f.id ? { ...x, lastUsed: today } : x) }));
    setDay({ face: { ...face, tools: (face.tools || []).concat([{ id: uid(), toolId: f.id, t: nowHM() }]) } });
    flash(`${f.name} 사용 기록 💖`);
  };
  const cycleMetric = (k) => {
    const r = { ...(face.result || {}) };
    r[k] = r[k] === undefined ? 0 : (r[k] + 1) % 4;
    setDay({ face: { ...face, result: r } });
  };
  const onPhoto = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try {
      const blob = await shrink(f);
      await addPhoto(today, blob);
      setState((s) => ({ ...s, cycles: s.cycles.map((c) => c.name === "주간 얼굴 사진" ? { ...c, lastDone: today } : c) }));
      flash("사진 저장됨 📷");
    } catch { flash("사진 저장 실패"); }
  };

  const overdue = state.muscles.filter((m) => { const g = daysSince(m.lastCare); return g === null || g >= m.cycleDays; });
  const mTone = (v) => v === undefined ? C.graySoft : v === 0 ? C.greenSoft : v === 1 ? C.yellowSoft : v === 2 ? "#F7D9C4" : C.redSoft;
  const dates = Object.keys(photos).sort();
  const latest = dates[dates.length - 1];

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {[["body", "💪 바디"], ["face", "💖 얼굴 라인"]].map(([k, l]) => (
          <button key={k} onClick={() => setSub(k)} className="flex-1 py-3 rounded-2xl text-sm font-bold"
            style={{ background: sub === k ? C.accent : C.card, color: sub === k ? "#fff" : C.sub, border: "none" }}>{l}</button>
        ))}
      </div>

      {sub === "body" ? (
        <>
          <Card>
            <SectionTitle right={<Badge tone={sessions.length ? "green" : "gray"}>{sessions.length}건</Badge>}>💪 오늘 케어 기록</SectionTitle>
            {sessions.length === 0
              ? <div className="text-sm" style={{ color: C.sub }}>바디 케어는 매일 하지 않아도 괜찮아요. 한 날만 기록하면 돼요.</div>
              : sessions.map((s) => {
                const m = state.muscles.find((x) => x.id === s.muscleId);
                const mv = moveById(s.moveId);
                return (
                  <div key={s.id} className="flex items-center gap-2 text-sm mb-1.5">
                    <span>{m?.icon || "💪"}</span>
                    <span className="flex-1" style={{ color: C.ink }}>{m?.name || "부위"} · {mv?.name || "동작"}{s.feel ? ` → ${s.feel}` : ""}</span>
                    <span className="text-xs" style={{ color: C.sub }}>{s.t}</span>
                    <button onClick={() => deleteCare(s.id)} className="text-xs" style={{ background: "none", border: "none", color: C.red }}>삭제</button>
                  </div>
                );
              })}
          </Card>
          <Card style={{ borderLeft: `4px solid ${C.accent}` }}>
            <SectionTitle>⭐️ 주기 도래 부위</SectionTitle>
            {overdue.length === 0 ? <div className="text-sm" style={{ color: C.sub }}>모든 부위를 주기 안에 챙겼어요 ✨</div>
              : overdue.map((m) => {
                const cands = m.moveIds.map(moveById).filter(Boolean);
                const best = [...cands].sort((a, b) => feelStats(m.id, b.id) - feelStats(m.id, a.id))[0];
                const g = daysSince(m.lastCare);
                return (
                  <div key={m.id} className="text-sm mb-1.5" style={{ color: C.ink }}>
                    {m.icon} <b>{m.name}</b> — {g === null ? "기록 없음" : `${g}일째`}
                    {best && <> → <span style={{ color: C.accentText, fontWeight: 700 }}>{best.name}</span></>}
                    {best && feelStats(m.id, best.id) > 0 && <span className="text-xs" style={{ color: C.green }}> 👍{feelStats(m.id, best.id)}</span>}
                  </div>
                );
              })}
          </Card>
          <Card>
            <SectionTitle right={<span className="text-xs" style={{ color: C.sub }}>운동 등록은 설정에서</span>}>💪 근육 마스터</SectionTitle>
            {state.muscles.map((m) => {
              const gap = daysSince(m.lastCare);
              const due = gap === null || gap >= m.cycleDays;
              const cands = m.moveIds.map(moveById).filter(Boolean);
              return (
                <div key={m.id} className="rounded-2xl p-3 mb-2" style={{ background: C.graySoft }}>
                  <div className="flex items-center gap-2 mb-1">
                    <span>{m.icon}</span>
                    <div className="text-sm font-extrabold flex-1" style={{ color: C.ink }}>{m.name}</div>
                    <Badge tone={m.status === "정상" ? "green" : "yellow"}>{m.status}</Badge>
                    <Badge tone={due ? "red" : "green"}>{gap === null ? "처음" : `${gap}일째`}</Badge>
                  </div>
                  {carePick === m.id ? (
                    <div>
                      {cands.length === 0 && <div className="text-xs mb-2" style={{ color: C.sub }}>연결된 운동이 없어요. 설정 → 바디에서 운동을 매칭해 주세요.</div>}
                      {cands.map((mv) => (
                        <div key={mv.id} className="flex items-center gap-1.5 mb-1.5 flex-wrap">
                          <span className="text-sm font-bold" style={{ color: C.ink }}>{mv.name}</span>
                          {FEELS_CARE.map((f) => (
                            <Chip key={f} active tone={f === "더 뻐근함" ? "warn" : undefined} onClick={() => recordCare(m, mv.id, f)}>{f}</Chip>
                          ))}
                        </div>
                      ))}
                      <button onClick={() => setCarePick(null)} className="text-xs" style={{ border: "none", background: "none", color: C.sub }}>닫기</button>
                    </div>
                  ) : <Btn kind="ghost" className="w-full" onClick={() => setCarePick(m.id)}>케어 기록하기</Btn>}
                </div>
              );
            })}
          </Card>
        </>
      ) : (
        <>
          <Card style={{ borderLeft: `4px solid ${C.pink}` }}>
            <SectionTitle right={<span className="text-xs" style={{ color: C.sub }}>도구 편집은 설정에서</span>}>💖 괄사 · 얼굴 라인</SectionTitle>
            {state.faceTools.length === 0 && <div className="text-sm" style={{ color: C.sub }}>설정 → 괄사에서 도구를 등록해 주세요.</div>}
            {state.faceTools.map((f) => {
              const gap = daysSince(f.lastUsed);
              const due = gap === null || gap >= f.cycleDays;
              return (
                <div key={f.id} className="flex items-center gap-2 mb-2.5">
                  <span>{f.icon}</span>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-bold truncate" style={{ color: C.ink }}>{f.name}</div>
                    <div className="text-xs" style={{ color: due ? C.red : C.sub }}>{f.target} · {gap === null ? "처음" : `${gap}일째`} / 주기 {f.cycleDays}일</div>
                  </div>
                  <Btn kind={due ? "primary" : "ghost"} className="px-3 py-2! text-xs" onClick={() => useTool(f)}>사용</Btn>
                </div>
              );
            })}
          </Card>

          <Card>
            <SectionTitle right={<span className="text-xs" style={{ color: C.sub }}>항목 추가는 설정에서</span>}>🪞 얼굴 상태</SectionTitle>
            <div className="grid grid-cols-3 gap-2">
              {state.faceMetrics.map((k) => {
                const v = face.result?.[k];
                return (
                  <button key={k} onClick={() => cycleMetric(k)} className="rounded-2xl py-3 text-center" style={{ background: mTone(v), border: "none" }}>
                    <div className="text-sm font-bold" style={{ color: v >= 2 ? C.red : C.ink }}>{k}</div>
                    <div className="text-xs mt-0.5" style={{ color: v >= 2 ? C.red : C.sub }}>{v === undefined ? "미입력" : LV_TEXT[v]}</div>
                  </button>
                );
              })}
            </div>
          </Card>

          <Card>
            <SectionTitle right={<Badge tone="pink">{dates.length}장</Badge>}>📷 주간 얼굴 사진</SectionTitle>
            <Btn kind="soft" className="w-full mb-3" onClick={() => fileRef.current?.click()}>📷 오늘 사진 찍기 / 올리기</Btn>
            <input ref={fileRef} type="file" accept="image/*" onChange={onPhoto} style={{ display: "none" }} />
            {dates.length === 0
              ? <div className="text-xs" style={{ color: C.sub }}>같은 각도·같은 조명으로 주 1회 찍어두면 4주 뒤 차이가 보여요.</div>
              : (
                <>
                  <div className="flex gap-2 mb-3">
                    <div className="flex-1">
                      <div className="text-xs font-bold mb-1" style={{ color: C.sub }}>비교 · {cmp || dates[0]}</div>
                      <img src={photos[cmp || dates[0]]} alt="past" className="w-full rounded-2xl" />
                    </div>
                    <div className="flex-1">
                      <div className="text-xs font-bold mb-1" style={{ color: C.accentText }}>최신 · {latest}</div>
                      <img src={photos[latest]} alt="latest" className="w-full rounded-2xl" />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {dates.map((d) => <Chip key={d} active={(cmp || dates[0]) === d} onClick={() => setCmp(d)}>{d.slice(5)}</Chip>)}
                  </div>
                  <div className="text-xs mt-2" style={{ color: C.gray }}>사진은 이 기기의 브라우저 저장소(IndexedDB)에만 있어요. 서버로 올라가지 않아요.</div>
                </>
              )}
          </Card>
        </>
      )}
    </div>
  );
}

/* ═══════ 이너 ═══════ */
/* 음식 태그를 "#키워드" 몇 개로 요약한다 — 숫자 슬라이더를 보여주지 않고 결과만 보여준다 */
const foodKeywords = (items) => {
  if (!items.length) return [];
  const avg = (k) => items.reduce((a, i) => a + (i.tags[k] || 0), 0) / items.length;
  const any = (k) => items.some((i) => i.tags[k]);
  const out = [];
  const oily = avg("oily"); if (oily >= 2) out.push("기름짐"); else if (oily >= 1) out.push("약간 기름짐");
  const spicy = avg("spicy"); if (spicy >= 2) out.push("매운맛"); else if (spicy >= 1) out.push("약간 매움");
  const sugar = avg("sugar"); if (sugar >= 2) out.push("단맛");
  if (any("dairy")) out.push("유제품");
  if (any("flour")) out.push("밀가루");
  if (any("caffeine")) out.push("카페인");
  if (any("alcohol")) out.push("알코올");
  return out;
};

function GutTab({ state, setState, day, setDay, flash }) {
  const gut = day.gut || {};
  const setGut = (p) => setDay({ gut: { ...gut, ...p } });
  const [slot, setSlot] = useState("점심");
  const [showSaved, setShowSaved] = useState(false);
  const [draftItems, setDraftItems] = useState([]); // 이번 끼니에 담는 중인 음식들
  const [newName, setNewName] = useState("");
  const [openDraftId, setOpenDraftId] = useState("");
  const blank = () => Object.fromEntries(state.symptoms.map((k) => [k, 0]));
  const [symp, setSymp] = useState(blank);

  const addDraft = (name, tags) => {
    if (!name.trim()) return;
    setDraftItems((d) => d.concat([{ id: uid(), name: name.trim(), tags: tags || guessTags(name).tags }]));
  };
  const removeDraft = (id) => { setDraftItems((d) => d.filter((x) => x.id !== id)); if (openDraftId === id) setOpenDraftId(""); };
  const updateDraft = (id, patch) => setDraftItems((d) => d.map((x) => x.id === id ? { ...x, tags: { ...x.tags, ...patch } } : x));
  const saveAsMenu = (it) => {
    setState((s) => ({ ...s, savedMeals: s.savedMeals.concat([{ id: uid(), name: it.name, tags: it.tags }]) }));
    flash("메뉴로 저장됨 ⭐️");
  };
  const commit = () => {
    if (!draftItems.length) return;
    const entries = draftItems.map((it) => ({ id: uid(), t: nowHM(), slot, name: it.name, tags: it.tags }));
    setGut({ meals: (gut.meals || []).concat(entries) });
    flash(`${slot} 식사 ${entries.length}개 기록 완료 🍽️`);
    setDraftItems([]); setOpenDraftId("");
  };

  const list = mealsOf(day, slot);
  const keywords = foodKeywords(draftItems);

  return (
    <div className="space-y-4">
      <Card>
        <SectionTitle>🍽️ 식사 기록</SectionTitle>

        <Field label="끼니">
          <div className="flex gap-1.5 flex-wrap">
            {MEAL_SLOTS.map((s) => (
              <Chip key={s} active={slot === s} onClick={() => setSlot(s)}>
                {s}{mealsOf(day, s).length > 0 ? ` (${mealsOf(day, s).length})` : ""}
              </Chip>
            ))}
          </div>
        </Field>

        {draftItems.length > 0 && (
          <div className="mb-3">
            <div className="flex flex-wrap gap-1.5 mb-2">
              {draftItems.map((it) => (
                <div key={it.id} className="flex items-center gap-1 rounded-lg" style={{ background: C.accentSoft, padding: "5px 4px 5px 9px" }}>
                  <button onClick={() => setOpenDraftId(openDraftId === it.id ? "" : it.id)} style={{ background: "none", border: "none", color: C.accentText, fontSize: 11.5, fontWeight: 600 }}>{it.name}</button>
                  <button onClick={() => removeDraft(it.id)} style={{ background: "none", border: "none", color: C.accentText, fontSize: 11, padding: "0 4px", opacity: 0.6 }}>✕</button>
                </div>
              ))}
            </div>
            {keywords.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {keywords.map((k) => <Badge key={k} tone="accent">#{k}</Badge>)}
              </div>
            )}
          </div>
        )}

        {openDraftId && (() => {
          const it = draftItems.find((x) => x.id === openDraftId);
          if (!it) return null;
          return (
            <div className="rounded-xl p-3 mb-3" style={{ background: C.graySoft }}>
              {TAG_LEVELS.map(([k, l]) => (
                <div key={k} className="flex items-center gap-1.5 mb-1.5 flex-wrap">
                  <span className="text-xs font-bold w-10" style={{ color: C.ink }}>{l}</span>
                  {[0, 1, 2, 3].map((v) => <Chip key={v} dense active={it.tags[k] === v} onClick={() => updateDraft(it.id, { [k]: v })}>{v}</Chip>)}
                </div>
              ))}
              <div className="flex flex-wrap gap-1.5 mb-2">
                {TAG_BOOLS.map(([k, l]) => <Chip key={k} dense active={it.tags[k]} onClick={() => updateDraft(it.id, { [k]: !it.tags[k] })}>{l}</Chip>)}
              </div>
              <div className="flex gap-2">
                <Btn kind="ghost" className="flex-1 py-2! text-xs" onClick={() => saveAsMenu(it)}>⭐️ 메뉴로 저장</Btn>
                <Btn kind="danger" className="flex-1 py-2! text-xs" onClick={() => removeDraft(it.id)}>빼기</Btn>
              </div>
            </div>
          );
        })()}

        {state.savedMeals.length > 0 && (
          <div className="mb-2">
            <button onClick={() => setShowSaved((v) => !v)} className="flex items-center gap-1 mb-1.5" style={{ background: "none", border: "none", color: C.accentText, fontSize: 12, fontWeight: 700 }}>
              자주 먹는 메뉴 {showSaved ? "▲" : "▼"}
            </button>
            {showSaved && (
              <div className="flex flex-wrap gap-1.5">
                {state.savedMeals.map((m) => <Chip key={m.id} onClick={() => addDraft(m.name, { ...m.tags })}>{m.name}</Chip>)}
              </div>
            )}
          </div>
        )}

        <div className="flex items-center gap-1.5 mb-3">
          <Input small value={newName} onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { addDraft(newName); setNewName(""); } }}
            placeholder="음식 이름 (예: 삼겹살)" className="flex-1" />
          <button onClick={() => { addDraft(newName); setNewName(""); }}
            className="px-2.5 py-1 rounded-lg text-xs font-bold shrink-0" style={{ background: C.accentSoft, color: C.accentText, border: "none" }}>추가</button>
        </div>

        <Btn className="w-full" disabled={!draftItems.length} onClick={commit}>{slot} 식사로 기록하기</Btn>
        {AI_ENDPOINT && <div className="text-xs mt-2" style={{ color: C.gray }}>중계 서버가 연결돼 있어요 · 더 정확한 판단이 필요하면 사진도 첨부해 보세요.</div>}
      </Card>

      <Card>
        <SectionTitle right={<Badge tone={list.length ? "green" : "gray"}>{list.length}건</Badge>}>{slot} 기록</SectionTitle>
        {list.length === 0 ? <div className="text-sm" style={{ color: C.sub }}>아직 기록이 없어요.</div> : (
          <div className="flex flex-wrap gap-1.5">
            {list.map((m) => (
              <div key={m.id} className="flex items-center gap-1 rounded-lg" style={{ background: C.graySoft, padding: "5px 4px 5px 9px" }}>
                <span style={{ fontSize: 11.5, fontWeight: 600, color: C.ink }}>{m.name}</span>
                <button onClick={() => setGut({ meals: gut.meals.filter((x) => x.id !== m.id) })}
                  style={{ background: "none", border: "none", color: C.gray, fontSize: 11, padding: "0 4px" }}>✕</button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card>
        <SectionTitle>🫧 속 상태 기록</SectionTitle>
        {state.symptoms.map((k) => (
          <div key={k} className="flex items-center gap-1.5 mb-2 flex-wrap">
            <span className="text-sm font-bold w-16" style={{ color: C.ink }}>{k}</span>
            {[0, 1, 2, 3].map((v) => <Chip key={v} active={symp[k] === v} tone={v >= 2 ? "warn" : undefined} onClick={() => setSymp({ ...symp, [k]: v })}>{v === 0 ? "없음" : v}</Chip>)}
          </div>
        ))}
        <Btn className="w-full mt-1" onClick={() => {
          setGut({ results: (gut.results || []).concat([{ id: uid(), t: nowHM(), symptoms: symp }]) });
          setSymp(blank()); flash("속 상태 기록 완료");
        }}>지금 상태 기록</Btn>
        {(gut.results || []).length > 0 && (
          <div className="mt-3 pt-3" style={{ borderTop: `1px solid ${C.line}` }}>
            {gut.results.map((r) => (
              <div key={r.id} className="flex items-center gap-2 text-xs mb-1">
                <b style={{ color: C.ink }}>{r.t}</b>
                <span style={{ color: C.sub }}>{Object.entries(r.symptoms).filter(([, v]) => v > 0).map(([k, v]) => `${k} ${LV_TEXT[v]}`).join(", ") || "특이사항 없음"}</span>
                <button onClick={() => setGut({ results: gut.results.filter((x) => x.id !== r.id) })} className="ml-auto" style={{ background: "none", border: "none", color: C.red }}>삭제</button>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

/* 항목 하나의 사용 이력을 달력으로 — 이번 달 칸에 쓴 날만 점을 찍는다 */
const MiniCalendar = ({ usedDates }) => {
  const [monthOffset, setMonthOffset] = useState(0);
  const base = new Date();
  base.setDate(1);
  base.setMonth(base.getMonth() + monthOffset);
  const year = base.getFullYear(), month = base.getMonth();
  const firstDow = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < firstDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  const keyOf = (d) => `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const usedCount = [...usedDates].filter((k) => k.startsWith(`${year}-${String(month + 1).padStart(2, "0")}`)).length;

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <button onClick={() => setMonthOffset((m) => m - 1)} className="w-8 h-8 rounded-lg text-sm font-extrabold" style={{ background: C.graySoft, color: C.accentText, border: "none" }}>‹</button>
        <div className="text-sm font-bold" style={{ color: C.ink }}>{year}년 {month + 1}월 <span className="text-xs font-normal" style={{ color: C.sub }}>· {usedCount}일 사용</span></div>
        <button onClick={() => setMonthOffset((m) => Math.min(0, m + 1))} disabled={monthOffset === 0} className="w-8 h-8 rounded-lg text-sm font-extrabold" style={{ background: C.graySoft, color: C.accentText, border: "none", opacity: monthOffset === 0 ? 0.35 : 1 }}>›</button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center mb-1">
        {WEEK.map((w) => <div key={w} className="text-xs font-bold" style={{ color: C.gray }}>{w}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((d, i) => {
          if (d === null) return <div key={i} />;
          const used = usedDates.has(keyOf(d));
          const isToday = keyOf(d) === dkey();
          return (
            <div key={i} className="aspect-square rounded-lg flex items-center justify-center text-xs font-semibold"
              style={{ background: used ? C.accentSoft : "transparent", color: used ? C.accentText : C.sub, border: isToday ? `1.5px solid ${C.accent}` : "none" }}>
              {d}
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ═══════ 리포트 ═══════ */
function ReportTab({ state, setState, today, date, dailyReport, rangeReport, hypoStats, causeLabel, tierOf, tierMsg, phaseStats, setTab, autoFindings, uid, itemOptions, itemUsageDates }) {
  const [seg, setSeg] = useState("day");
  const [itemId, setItemId] = useState("");
  const SEGS = [["day", "일간"], ["week", "주간"], ["month", "월간"], ["analysis", "분석"]];
  const r = dailyReport;
  const w = rangeReport(7), mo = rangeReport(30);
  const usedDates = itemId ? itemUsageDates(itemId) : null;

  const Range = ({ d, label }) => (
    <>
      <Card>
        <SectionTitle right={<Badge tone="accent">{d.days}일</Badge>}>📊 {label} 요약</SectionTitle>
        <div className="grid grid-cols-2 gap-3">
          {[["기록한 날", `${d.recordedDays} / ${d.days}일`], ["주기 준수율", pctStr(d.cycleKeep)],
            ["트러블", `${d.troubleDays} / ${d.skinLogged}일`], ["속 불편", `${d.gutDays} / ${d.gutLogged}일`]].map(([l, v]) => (
            <div key={l} className="rounded-2xl p-3" style={{ background: C.graySoft }}>
              <div className="text-xs mb-1" style={{ color: C.sub }}>{l}</div>
              <div className="text-lg font-extrabold" style={{ color: C.ink }}>{v}</div>
            </div>
          ))}
        </div>
        <div className="text-xs mt-3" style={{ color: d.missing ? C.yellow : C.sub }}>
          {d.missing ? `📭 ${d.missing}일은 기록이 없어서 분석에서 빠졌어요` : "✅ 기간 내 모든 날에 기록이 있어요"}
        </div>
      </Card>
      <Card>
        <SectionTitle>🧴 많이 쓴 제품</SectionTitle>
        {d.topProducts.length === 0 ? <div className="text-sm" style={{ color: C.sub }}>기록이 없어요.</div>
          : d.topProducts.map((p) => (
            <div key={p.name} className="flex items-center justify-between text-sm mb-1.5">
              <span style={{ color: C.ink }}>{p.name}</span>
              <span className="text-xs" style={{ color: C.sub }}>{p.n}회</span>
            </div>
          ))}
      </Card>
      <Card>
        <SectionTitle>💪 케어한 부위</SectionTitle>
        {d.topMuscles.length === 0 ? <div className="text-sm" style={{ color: C.sub }}>기록이 없어요.</div>
          : d.topMuscles.map((p) => (
            <div key={p.name} className="flex items-center justify-between text-sm mb-1.5">
              <span style={{ color: C.ink }}>{p.name}</span>
              <span className="text-xs" style={{ color: C.sub }}>{p.n}회</span>
            </div>
          ))}
        {d.neglected.length > 0 && (
          <div className="text-xs mt-2" style={{ color: C.red }}>⚠️ 기간 내 한 번도 못 챙긴 부위: {d.neglected.join(", ")}</div>
        )}
      </Card>
    </>
  );

  return (
    <div className="space-y-4">
      <div className="flex gap-1.5">
        {SEGS.map(([k, l]) => (
          <button key={k} onClick={() => setSeg(k)} className="flex-1 py-2.5 rounded-2xl text-sm font-bold"
            style={{ background: seg === k ? C.accent : C.card, color: seg === k ? "#fff" : C.sub, border: "none" }}>{l}</button>
        ))}
      </div>

      {seg === "day" && (
        <>
          <Card style={{ borderLeft: `4px solid ${C.accent}` }}>
            <SectionTitle>📋 {prettyDate(date)} 리포트</SectionTitle>
            <div className="text-sm mb-3" style={{ color: C.ink }}>{r.headline}</div>
            <div className="flex gap-1.5">
              {[["skin", "✨ 피부"], ["muscle", "💪 바디"], ["gut", "🍽️ 이너"]].map(([t, l]) => (
                <button key={t} onClick={() => setTab(t)} className="flex-1 px-2 py-1.5 rounded-lg whitespace-nowrap"
                  style={{ background: C.accentSoft, color: C.accentText, border: "none", fontSize: 11.5, fontWeight: 700 }}>{l} 고치기</button>
              ))}
            </div>
          </Card>

          {r.mealSummary && (
            <Card style={{ borderLeft: `4px solid ${C.green}` }}>
              <SectionTitle>🍽️ 식사 요약</SectionTitle>
              <div className="text-sm font-bold" style={{ color: C.ink }}>{r.mealSummary}</div>
            </Card>
          )}

          <Card>
            <SectionTitle right={<Badge tone={r.careCount ? "green" : "gray"}>{r.careCount}건</Badge>}>✅ 오늘 한 케어</SectionTitle>
            {r.careGroups.length === 0 ? <div className="text-sm" style={{ color: C.sub }}>아직 기록된 케어가 없어요.</div>
              : r.careGroups.map((g) => (
                <div key={g.key} className="mb-3 last:mb-0">
                  <div className="text-xs font-bold mb-1.5" style={{ color: C.sub }}>{g.label}</div>
                  {g.items.map((c, i) => (
                    <div key={i} className="flex items-center gap-2 text-sm mb-1.5">
                      <span>{c.icon}</span><span className="flex-1" style={{ color: C.ink }}>{c.text}</span>
                      <span className="text-xs" style={{ color: C.sub }}>{c.t}</span>
                    </div>
                  ))}
                </div>
              ))}
          </Card>

          <Card>
            <SectionTitle>🔎 오늘 상태</SectionTitle>
            {r.states.length === 0 ? <div className="text-sm" style={{ color: C.sub }}>상태 기록이 없어요.</div>
              : r.states.map((s, i) => (
                <div key={i} className="flex items-center gap-2 mb-1.5">
                  <Badge tone={s.tone}>{s.label}</Badge>
                  <span className="text-sm" style={{ color: C.ink }}>{s.text}</span>
                </div>
              ))}
          </Card>

          <Card>
            <SectionTitle>🕵️ 며칠 전 뭘 했나</SectionTitle>
            {r.suspects.length === 0 ? (
              <div className="text-sm" style={{ color: C.sub }}>
                {r.hasIssue ? "며칠 전 기록이 아직 없어요. 기록이 쌓이면 여기서 후보를 짚어줄게요." : "오늘 눈에 띄는 이상이 없어서 되짚을 게 없어요 ✨"}
              </div>
            ) : (
              <>
                {r.suspects.map((s, i) => (
                  <div key={i} className="rounded-2xl p-3 mb-2" style={{ background: C.graySoft }}>
                    <div className="text-sm font-bold mb-1" style={{ color: C.ink }}>{s.dayAgo}일 전 · {s.name}</div>
                    <div className="text-xs mb-1.5" style={{ color: C.sub }}>
                      과거 기록: 쓴 날 {s.n ? pctStr(s.withRate) : "–"} vs 안 쓴 날 {s.without ? pctStr(s.withoutRate) : "–"}
                    </div>
                    <Badge tone={s.n <= state.settings.tierLow ? "gray" : s.gap > 0.15 ? "red" : "green"}>
                      {s.n <= state.settings.tierLow ? `표본 ${s.n}회 · 아직 판단 이름` : s.gap > 0.15 ? `차이 +${Math.round(s.gap * 100)}%p · 관련 가능성` : "뚜렷한 차이 없음"}
                    </Badge>
                  </div>
                ))}
                <div className="text-xs" style={{ color: C.gray }}>※ 시간상 앞에 있었다는 것뿐, 원인이라는 뜻은 아니에요.</div>
              </>
            )}
          </Card>
        </>
      )}

      {seg === "week" && <Range d={w} label="최근 7일" />}
      {seg === "month" && <Range d={mo} label="최근 30일" />}

      {seg === "analysis" && (
        <>
          <Card style={{ borderLeft: `4px solid ${C.accent}` }}>
            <SectionTitle right={<Badge tone="accent">{autoFindings.dayCount}일치</Badge>}>🤖 자동 탐지</SectionTitle>
            {!autoFindings.ready ? (
              <div className="text-sm" style={{ color: C.sub }}>
                기록이 10일 이상 쌓이면 앱이 알아서 모든 조합을 훑어 후보를 찾아줘요. 지금은 {autoFindings.dayCount}일치 기록이 있어요.
              </div>
            ) : autoFindings.list.length === 0 ? (
              <div className="text-sm" style={{ color: C.sub }}>지금까지 기준을 넘긴 조합이 없어요. 조건이 뚜렷한 게 아직 안 보인다는 뜻이에요.</div>
            ) : (
              <>
                {autoFindings.list.map((f, i) => {
                  const already = state.hypotheses.some((h) => h.cause === f.cause && h.effect === f.effect);
                  const up = f.gap > 0;
                  return (
                    <div key={i} className="rounded-2xl p-3 mb-2" style={{ background: C.graySoft }}>
                      <div className="text-sm font-bold mb-1" style={{ color: C.ink }}>{f.label} → {f.effect}</div>
                      <div className="text-xs mb-2" style={{ color: C.sub }}>
                        시차 {f.lag} · 한 날 {pctStr(f.withRate)} ({f.n}일) vs 안 한 날 {pctStr(f.withoutRate)} ({f.without}일)
                        {f.skipped > 0 && ` · 미기록 ${f.skipped}일 제외`}
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge tone={up ? "red" : "green"}>{up ? `+${Math.round(f.gap * 100)}%p 높음` : `${Math.round(-f.gap * 100)}%p 낮음`}</Badge>
                        <Badge tone={tierOf(f.n)}>{tierOf(f.n) === "gray" ? "표본 적음" : tierOf(f.n) === "yellow" ? "가능성" : "꾸준함"}</Badge>
                        <button disabled={already} onClick={() => setState((s) => ({ ...s, hypotheses: s.hypotheses.concat([{ id: uid(), cause: f.cause, effect: f.effect, lag: f.lag }]) }))}
                          className="ml-auto px-3 py-1.5 rounded-xl text-xs font-bold"
                          style={{ background: already ? C.graySoft : C.accentSoft, color: already ? C.gray : C.accentText, border: "none" }}>
                          {already ? "의심 목록에 있음" : "의심 목록에 추가"}
                        </button>
                      </div>
                    </div>
                  );
                })}
                <div className="text-xs" style={{ color: C.gray }}>
                  ※ 수많은 조합을 훑기 때문에 우연히 걸린 것도 섞여 있어요. 신경 쓰이는 건 의심 목록에 넣고 따로 지켜보는 게 좋아요.
                </div>
              </>
            )}
          </Card>

          <Card>
            <SectionTitle right={usedDates ? <Badge tone="accent">{usedDates.size}일 사용</Badge> : null}>🗓️ 항목별 사용 달력</SectionTitle>
            <select value={itemId} onChange={(e) => setItemId(e.target.value)} className="w-full px-3 py-2.5 rounded-xl text-sm mb-3"
              style={{ background: C.graySoft, border: "none", color: C.ink, outline: "none" }}>
              <option value="">항목을 골라주세요</option>
              {itemOptions.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
            {itemId ? <MiniCalendar usedDates={usedDates} /> : <div className="text-sm" style={{ color: C.sub }}>화장품·클렌징·디바이스·괄사 중 하나를 고르면 달력에 쓴 날이 표시돼요.</div>}
          </Card>

          <Card>
            <SectionTitle>🌸 생리주기 위상별 트러블</SectionTitle>
            {!state.cycleInfo.lastPeriodStart ? (
              <>
                <div className="text-sm mb-3" style={{ color: C.sub }}>설정에서 마지막 생리 시작일을 넣으면 위상별로 볼 수 있어요.</div>
                <Btn className="w-full" onClick={() => setTab("settings")}>설정하러 가기</Btn>
              </>
            ) : PHASES.map((p) => {
              const s = phaseStats[p];
              return (
                <div key={p} className="mb-3">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-sm font-bold" style={{ color: C.ink }}>{p}</span>
                    <span className="text-xs" style={{ color: C.sub }}>{s.n === 0 ? "기록 없음" : `${s.n}일 중 ${s.hit}일 · ${pctStr(s.rate)}`}</span>
                  </div>
                  <Bar pct={s.rate} color={s.rate >= 0.5 ? C.red : s.rate > 0 ? C.yellow : C.green} />
                </div>
              );
            })}
          </Card>

          <div className="text-base font-extrabold px-1 pt-1" style={{ color: C.ink }}>🔍 직접 등록한 의심 목록</div>
          {state.hypotheses.length === 0 ? (
            <Card>
              <div className="text-sm mb-3" style={{ color: C.sub }}>직접 찍어둔 의심 항목이 없어요. 설정에서 추가하면 과거 기록까지 소급 계산돼요.</div>
              <Btn className="w-full" onClick={() => setTab("settings")}>의심 항목 추가하러 가기</Btn>
            </Card>
          ) : state.hypotheses.map((h) => {
            const st = hypoStats(h);
            const gapPP = Math.round((st.withRate - st.withoutRate) * 100);
            return (
              <Card key={h.id}>
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="flex-1">
                    <div className="text-sm font-extrabold mb-1" style={{ color: C.ink }}>{causeLabel(h.cause)} → {h.effect}</div>
                    <div className="text-xs mb-2" style={{ color: C.sub }}>시차 {h.lag}</div>
                    <Badge tone={tierOf(st.n)}>{tierMsg(st.n, st.match)}</Badge>
                  </div>
                  <button onClick={() => setState((s) => ({ ...s, hypotheses: s.hypotheses.filter((x) => x.id !== h.id) }))} style={{ border: "none", background: "none", color: C.gray, fontSize: 16 }}>✕</button>
                </div>
                <div className="rounded-2xl p-3" style={{ background: C.graySoft }}>
                  <div className="text-xs font-bold mb-2" style={{ color: C.sub }}>기준선 비교</div>
                  <div className="flex items-center justify-between text-xs mb-1" style={{ color: C.ink }}><span>한 날 ({st.n}일)</span><b>{st.n ? pctStr(st.withRate) : "–"}</b></div>
                  <Bar pct={st.withRate} color={C.red} />
                  <div className="flex items-center justify-between text-xs mb-1 mt-2.5" style={{ color: C.ink }}><span>안 한 날 ({st.without}일)</span><b>{st.without ? pctStr(st.withoutRate) : "–"}</b></div>
                  <Bar pct={st.withoutRate} color={C.gray} />
                  {st.skipped > 0 && <div className="text-xs mt-2" style={{ color: C.gray }}>📭 미기록 {st.skipped}일은 계산에서 제외됨</div>}
                  <div className="text-xs mt-2.5" style={{ color: gapPP > 15 ? C.red : gapPP < -15 ? C.green : C.sub }}>
                    {st.n === 0 || st.without === 0 ? "양쪽 데이터가 모두 쌓여야 비교할 수 있어요."
                      : gapPP > 15 ? `한 날이 ${gapPP}%p 더 높아요 — 관련 가능성이 있어요`
                        : gapPP < -15 ? `한 날이 ${-gapPP}%p 더 낮아요 — 오히려 도움이 될 수도`
                          : `차이 ${Math.abs(gapPP)}%p — 뚜렷한 차이는 아니에요`}
                  </div>
                </div>
              </Card>
            );
          })}
        </>
      )}
    </div>
  );
}

/* ═══════ 설정 ═══════
   모든 목록은 같은 모양이다 — 작은 카드로 쌓이고, 카드를 눌러 끌면 순서가 바뀌고,
   탭하면 그 자리에서 바로 열려 수정·삭제한다. 새로 추가하는 칸은 항상 맨 아래, 작게. */
function SettingsTab({ state, setState, causeOptions, flash, testInfo, testingOther, startTest, markCycleDone, exportJSON, exportCSV, resetAll }) {
  const [openId, setOpenId] = useState("");     // 큰 묶음(Acc) 하나만 열림
  const [editCycle, setEditCycle] = useState("");
  const [editProduct, setEditProduct] = useState("");
  const [editDevice, setEditDevice] = useState("");
  const [editZone, setEditZone] = useState("");
  const [editFaceTool, setEditFaceTool] = useState("");
  const [editMuscle, setEditMuscle] = useState("");
  const [editMove, setEditMove] = useState("");
  const [editHyp, setEditHyp] = useState("");
  const [addingCycle, setAddingCycle] = useState(false);
  const [addingProduct, setAddingProduct] = useState(false);
  const [addingDevice, setAddingDevice] = useState(false);
  const [addingZone, setAddingZone] = useState(false);
  const [addingFaceTool, setAddingFaceTool] = useState(false);
  const [addingMuscle, setAddingMuscle] = useState(false);
  const [addingMove, setAddingMove] = useState(false);
  const [addingHyp, setAddingHyp] = useState(false);
  const [addingAvoid, setAddingAvoid] = useState(false);

  const [nc, setNc] = useState({ name: "", part: "피부", cycleDays: 7, lead: 1 });
  const [np, setNp] = useState({ type: "cosmetic", brand: "", name: "", ing: "" });
  const [nd, setNd] = useState({ name: "", kind: "absorb", cycleDays: 7, lead: 1 });
  const [nz, setNz] = useState("");
  const [nf, setNf] = useState({ name: "", target: "", cycleDays: 2, lead: 1 });
  const [nm, setNm] = useState({ name: "", cycleDays: 3 });
  const [nMove, setNMove] = useState("");
  const [na, setNa] = useState({ name: "", kind: "코메도제닉" });
  const [ingResult, setIngResult] = useState(null);
  const [hyp, setHyp] = useState({ cause: "", effect: "피부 트러블", lag: state.settings.defaultLag });

  const S = state.settings;
  const setS = (p) => setState((s) => ({ ...s, settings: { ...s.settings, ...p } }));
  const upd = (key, id, patch) => setState((s) => ({ ...s, [key]: s[key].map((x) => x.id === id ? { ...x, ...patch } : x) }));
  const del = (key, id, closeFn) => { closeFn(""); setState((s) => ({ ...s, [key]: s[key].filter((x) => x.id !== id) })); };
  const vTone = (v) => v === "맞음" ? "green" : v === "안맞음" ? "red" : "yellow";
  const toggleMoveOnMuscle = (m, moveId) => {
    const on = m.moveIds.includes(moveId);
    upd("muscles", m.id, { moveIds: on ? m.moveIds.filter((x) => x !== moveId) : m.moveIds.concat(moveId) });
  };
  const checkIng = () => {
    const list = np.ing.split(/[,、\n]/).map((x) => x.trim().replace(/\s/g, "")).filter(Boolean);
    const warns = [], goods = [];
    list.forEach((ing, i) => {
      state.profile.avoid.forEach((a) => { if (ing.includes(a.name.replace(/\s/g, ""))) warns.push({ ing, kind: a.kind, pos: i + 1 }); });
      state.profile.good.forEach((g) => { if (ing.includes(g.replace(/\s/g, ""))) goods.push({ ing, pos: i + 1 }); });
    });
    setIngResult({ total: list.length, warns, goods });
  };

  return (
    <div className="space-y-3">
      {/* 주기 항목 */}
      <Acc id="cycles" openId={openId} setOpen={setOpenId} title="⏰ 주기 항목" desc={`${state.cycles.length}개 · 눌러서 끌면 순서 변경`}>
        <div className="flex items-center justify-between mb-3 p-3 rounded-2xl" style={{ background: C.accentSoft }}>
          <span className="text-xs font-bold" style={{ color: C.accentText }}>기본 알림 시점</span>
          <NumStep value={S.defaultLead ?? 1} min={0} unit="일 전" onChange={(v) => setS({ defaultLead: v })} />
        </div>
        <ObjectCardList
          items={state.cycles} openId={editCycle} setOpenId={setEditCycle}
          labelOf={(c) => `${c.icon} ${c.name}`}
          onReorder={(arr) => setState((s) => ({ ...s, cycles: arr }))}
          renderEditor={(c) => (
            <>
              <Input value={c.name} onChange={(e) => upd("cycles", c.id, { name: e.target.value })} className="w-full mb-2" placeholder="이름" />
              <Field label="영역"><div className="flex gap-1.5">{["피부", "바디", "얼굴", "이너"].map((p) => <Chip key={p} dense active={c.part === p} onClick={() => upd("cycles", c.id, { part: p })}>{p}</Chip>)}</div></Field>
              <div className="flex items-center justify-between mb-2"><span className="text-xs" style={{ color: C.sub }}>권장주기</span><NumStep value={c.cycleDays} unit="일" onChange={(v) => upd("cycles", c.id, { cycleDays: v })} /></div>
              <div className="flex items-center justify-between mb-2"><span className="text-xs" style={{ color: C.sub }}>⏰ 며칠 전부터</span><NumStep value={c.lead ?? S.defaultLead ?? 1} min={0} unit="일 전" onChange={(v) => upd("cycles", c.id, { lead: v })} /></div>
              <IconPick cur={c.icon} onPick={(ic) => upd("cycles", c.id, { icon: ic })} />
              <div className="flex gap-2">
                <Btn kind="soft" className="flex-1 py-2! text-xs" onClick={() => markCycleDone(c.id)}>오늘 했음</Btn>
                <Btn kind="ghost" className="flex-1 py-2! text-xs" onClick={() => upd("cycles", c.id, { lastDone: null })}>기록 초기화</Btn>
                <Btn kind="danger" className="flex-1 py-2! text-xs" onClick={() => del("cycles", c.id, setEditCycle)}>삭제</Btn>
              </div>
            </>
          )}
          addSlot={addingCycle ? (
            <div className="rounded-xl p-3 mt-1" style={{ background: C.graySoft }}>
              <Input value={nc.name} onChange={(e) => setNc({ ...nc, name: e.target.value })} placeholder="예: 두피 스케일링" className="w-full mb-2" />
              <div className="flex gap-1.5 mb-2">{["피부", "바디", "얼굴", "이너"].map((p) => <Chip key={p} dense active={nc.part === p} onClick={() => setNc({ ...nc, part: p })}>{p}</Chip>)}</div>
              <div className="flex items-center justify-between mb-2"><span className="text-xs" style={{ color: C.sub }}>주기</span><NumStep value={nc.cycleDays} unit="일" onChange={(v) => setNc({ ...nc, cycleDays: v })} /></div>
              <div className="flex gap-2">
                <Btn kind="ghost" className="flex-1 py-2! text-xs" onClick={() => setAddingCycle(false)}>취소</Btn>
                <Btn className="flex-1 py-2! text-xs" onClick={() => {
                  if (!nc.name.trim()) return;
                  setState((s) => ({ ...s, cycles: s.cycles.concat([{ id: uid(), ...nc, name: nc.name.trim(), icon: "✨", lastDone: null }]) }));
                  setNc({ name: "", part: "피부", cycleDays: 7, lead: 1 }); setAddingCycle(false); flash("추가됨 ✨");
                }}>추가하기</Btn>
              </div>
            </div>
          ) : <button onClick={() => setAddingCycle(true)} className="mt-1 px-3 py-2 rounded-xl text-xs font-bold" style={{ background: C.accentSoft, color: C.accentText, border: "none" }}>+ 항목 추가</button>}
        />
      </Acc>

      {/* 내 화장품 */}
      <Acc id="products" openId={openId} setOpen={setOpenId} title="🧴 내 화장품" desc={`${state.products.length}개 · 세안 / 기초 / 디바이스용 젤`}>
        <ObjectCardList
          items={state.products} openId={editProduct} setOpenId={setEditProduct}
          labelOf={(p) => `${p.type === "cleanser" ? "🫧" : p.type === "gel" ? "🧴" : "💧"} ${p.brand ? p.brand + " " : ""}${p.name}`}
          toneOf={(p) => p.stage === "테스트중" ? "pink" : undefined}
          onReorder={(arr) => setState((s) => ({ ...s, products: arr }))}
          renderEditor={(p) => (
            <>
              <Input value={p.brand} onChange={(e) => upd("products", p.id, { brand: e.target.value })} placeholder="브랜드" className="w-full mb-2" />
              <Input value={p.name} onChange={(e) => upd("products", p.id, { name: e.target.value })} placeholder="상품명" className="w-full mb-2" />
              <textarea value={p.ing} onChange={(e) => upd("products", p.id, { ing: e.target.value })} rows={2} placeholder="전성분"
                className="w-full px-3 py-2 rounded-xl text-sm mb-2" style={{ background: C.card, border: `1px solid ${C.line}`, color: C.ink, outline: "none", resize: "none" }} />
              <Field label="종류">
                <div className="flex gap-1.5">{PRODUCT_TYPES.map(([v, l]) => <Chip key={v} dense active={p.type === v} onClick={() => upd("products", p.id, { type: v })}>{l}</Chip>)}</div>
              </Field>
              <Field label="판정">
                <div className="flex gap-1.5">{VERDICTS.map((x) => <Chip key={x} dense active={p.verdict === x} tone={x === "안맞음" ? "warn" : undefined} onClick={() => upd("products", p.id, { verdict: x })}>{x}</Chip>)}</div>
              </Field>
              <Field label="사용 단계">
                <div className="flex gap-1.5 flex-wrap">
                  {STAGES.map((x) => (
                    <Chip key={x} dense active={(p.stage || "일상") === x} onClick={() => {
                      if (x === "테스트중") {
                        const other = testingOther(p.id);
                        if (other && !window.confirm(`${other.name}을(를) 테스트 중이에요. 둘을 같이 시작하면 어느 쪽 때문인지 구분이 안 돼요. 그래도 시작할까요?`)) return;
                        startTest(p); return;
                      }
                      upd("products", p.id, { stage: x, testStart: x === "테스트중" ? p.testStart : null });
                    }}>{x === "테스트중" ? "🧪 테스트중" : x}</Chip>
                  ))}
                </div>
              </Field>
              {(() => {
                const t = testInfo(p);
                if (!t) return null;
                return (
                  <div className="rounded-xl p-3 mb-2" style={{ background: C.card }}>
                    <div className="text-xs font-bold mb-1" style={{ color: C.accentText }}>테스트 {t.dayN}일차 / {TEST_DAYS}일</div>
                    <div className="text-xs" style={{ color: C.sub }}>
                      테스트 중 트러블 {t.during.n ? `${pctStr(t.during.rate)} (${t.during.n}일)` : "기록 부족"} · 직전 2주 {t.before.n ? `${pctStr(t.before.rate)} (${t.before.n}일)` : "기록 부족"}
                    </div>
                    {t.done && (
                      <div className="flex gap-2 mt-2">
                        <Btn kind="soft" className="flex-1 py-2! text-xs" onClick={() => upd("products", p.id, { stage: "일상", verdict: "맞음", testStart: null })}>일상으로 (맞음)</Btn>
                        <Btn kind="danger" className="flex-1 py-2! text-xs" onClick={() => upd("products", p.id, { stage: "중단", verdict: "안맞음", testStart: null })}>중단 (안맞음)</Btn>
                      </div>
                    )}
                  </div>
                );
              })()}
              <Btn kind="danger" className="w-full py-2! text-xs" onClick={() => del("products", p.id, setEditProduct)}>삭제</Btn>
            </>
          )}
          addSlot={addingProduct ? (
            <div className="rounded-xl p-3 mt-1" style={{ background: C.graySoft }}>
              <div className="flex gap-1.5 mb-2">{PRODUCT_TYPES.map(([v, l]) => <Chip key={v} dense active={np.type === v} onClick={() => setNp({ ...np, type: v })}>{l}</Chip>)}</div>
              <Input value={np.brand} onChange={(e) => setNp({ ...np, brand: e.target.value })} placeholder="브랜드" className="w-full mb-2" />
              <Input value={np.name} onChange={(e) => setNp({ ...np, name: e.target.value })} placeholder="상품명" className="w-full mb-2" />
              <textarea value={np.ing} onChange={(e) => setNp({ ...np, ing: e.target.value })} rows={2} placeholder="전성분 · 쉼표로 붙여넣기"
                className="w-full px-3 py-2 rounded-xl text-sm mb-2" style={{ background: C.card, border: `1px solid ${C.line}`, color: C.ink, outline: "none", resize: "none" }} />
              <div className="flex gap-2 mb-2">
                <Btn kind="soft" className="flex-1 py-2! text-xs" disabled={!np.ing.trim()} onClick={checkIng}>성분 대조</Btn>
                <Btn kind="ghost" className="flex-1 py-2! text-xs" onClick={() => setAddingProduct(false)}>취소</Btn>
                <Btn className="flex-1 py-2! text-xs" disabled={!np.name.trim()} onClick={() => {
                  setState((s) => ({ ...s, products: s.products.concat([{ id: uid(), type: np.type, brand: np.brand.trim(), name: np.name.trim(), ing: np.ing.trim(), verdict: "테스트중", stage: "보관중", testStart: null }]) }));
                  setNp({ type: "cosmetic", brand: "", name: "", ing: "" }); setIngResult(null); setAddingProduct(false); flash("등록됨 🧴");
                }}>등록하기</Btn>
              </div>
              {ingResult && (
                <div className="space-y-1.5">
                  <div className="text-xs" style={{ color: C.sub }}>총 {ingResult.total}개 성분</div>
                  {ingResult.warns.length === 0 ? <Badge tone="green">주의 성분 없음</Badge>
                    : ingResult.warns.map((w, i) => <div key={i} className="text-sm font-semibold" style={{ color: C.red }}>⚠ {w.ing} ({w.kind}) — {w.pos}번째{w.pos <= 7 ? " · 함량 높을 수 있음" : ""}</div>)}
                  {ingResult.goods.map((g, i) => <div key={i} className="text-sm font-semibold" style={{ color: C.green }}>✓ {g.ing} — 도움 성분</div>)}
                </div>
              )}
            </div>
          ) : <button onClick={() => setAddingProduct(true)} className="mt-1 px-3 py-2 rounded-xl text-xs font-bold" style={{ background: C.accentSoft, color: C.accentText, border: "none" }}>+ 제품 추가</button>}
        />
      </Acc>

      {/* 디바이스 */}
      <Acc id="devices" openId={openId} setOpen={setOpenId} title="🔌 디바이스" desc={`${state.devices.length}개 · 흡수 / 닦아내는 종류`}>
        <ObjectCardList
          items={state.devices} openId={editDevice} setOpenId={setEditDevice}
          labelOf={(d) => `${d.icon} ${d.name}`}
          toneOf={(d) => d.kind === "wipe" ? "pink" : undefined}
          onReorder={(arr) => setState((s) => ({ ...s, devices: arr }))}
          renderEditor={(d) => (
            <>
              <Input value={d.name} onChange={(e) => upd("devices", d.id, { name: e.target.value })} placeholder="기기 이름" className="w-full mb-2" />
              <Field label="종류">
                <div className="flex gap-1.5">
                  {DEVICE_KINDS.map(([v, l]) => <Chip key={v} dense active={d.kind === v} onClick={() => upd("devices", d.id, { kind: v })}>{l}</Chip>)}
                </div>
              </Field>
              <div className="text-xs mb-2" style={{ color: C.gray }}>{DEVICE_KINDS.find(([v]) => v === d.kind)?.[2]}</div>
              <div className="flex items-center justify-between mb-2"><span className="text-xs" style={{ color: C.sub }}>주기</span><NumStep value={d.cycleDays} unit="일" onChange={(v) => upd("devices", d.id, { cycleDays: v })} /></div>
              <IconPick cur={d.icon} onPick={(ic) => upd("devices", d.id, { icon: ic })} />
              <Btn kind="danger" className="w-full py-2! text-xs" onClick={() => del("devices", d.id, setEditDevice)}>삭제</Btn>
            </>
          )}
          addSlot={addingDevice ? (
            <div className="rounded-xl p-3 mt-1" style={{ background: C.graySoft }}>
              <Input value={nd.name} onChange={(e) => setNd({ ...nd, name: e.target.value })} placeholder="예: 이온영동 기기" className="w-full mb-2" />
              <div className="flex gap-1.5 mb-2">{DEVICE_KINDS.map(([v, l]) => <Chip key={v} dense active={nd.kind === v} onClick={() => setNd({ ...nd, kind: v })}>{l}</Chip>)}</div>
              <div className="flex gap-2">
                <Btn kind="ghost" className="flex-1 py-2! text-xs" onClick={() => setAddingDevice(false)}>취소</Btn>
                <Btn className="flex-1 py-2! text-xs" onClick={() => {
                  if (!nd.name.trim()) return;
                  setState((s) => ({ ...s, devices: s.devices.concat([{ id: uid(), name: nd.name.trim(), kind: nd.kind, icon: "🔌", cycleDays: nd.cycleDays, lead: nd.lead, lastUsed: null }]) }));
                  setNd({ name: "", kind: "absorb", cycleDays: 7, lead: 1 }); setAddingDevice(false); flash("등록됨 🔌");
                }}>추가하기</Btn>
              </div>
            </div>
          ) : <button onClick={() => setAddingDevice(true)} className="mt-1 px-3 py-2 rounded-xl text-xs font-bold" style={{ background: C.accentSoft, color: C.accentText, border: "none" }}>+ 디바이스 추가</button>}
        />
      </Acc>

      {/* 피부 기록 항목 */}
      <Acc id="skin" openId={openId} setOpen={setOpenId} title="✨ 피부 기록 항목" desc="부위 · 세부 위치 · 트러블 유형 · 양/방법/느낌">
        <div className="text-xs font-bold mb-1.5 px-1" style={{ color: C.sub }}>부위</div>
        <ObjectCardList
          items={state.zones} openId={editZone} setOpenId={setEditZone}
          labelOf={(z) => z.detailed ? `🔬 ${z.name}` : z.name}
          onReorder={(arr) => setState((s) => ({ ...s, zones: arr }))}
          renderEditor={(z) => (
            <>
              <Input value={z.name} onChange={(e) => upd("zones", z.id, { name: e.target.value })} className="w-full mb-2" placeholder="부위 이름" />
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs" style={{ color: C.sub }}>세부 기록 사용</span>
                <Toggle on={z.detailed} onClick={() => upd("zones", z.id, { detailed: !z.detailed })} />
              </div>
              {z.detailed && (
                <div className="mb-2">
                  <div className="text-xs font-semibold mb-1.5" style={{ color: C.sub }}>세부 위치</div>
                  <SimpleCardList list={z.subs} onChange={(v) => upd("zones", z.id, { subs: v })} placeholder="세부 위치 추가" />
                </div>
              )}
              <Btn kind="danger" className="w-full py-2! text-xs" onClick={() => del("zones", z.id, setEditZone)}>삭제</Btn>
            </>
          )}
          addSlot={addingZone ? (
            <div className="rounded-xl p-3 mt-1 flex items-center gap-1.5" style={{ background: C.graySoft }}>
              <Input value={nz} onChange={(e) => setNz(e.target.value)} placeholder="예: 목" small className="flex-1" />
              <button onClick={() => {
                if (!nz.trim()) return;
                setState((s) => ({ ...s, zones: s.zones.concat([{ id: uid(), name: nz.trim(), detailed: false, subs: [] }]) }));
                setNz(""); setAddingZone(false); flash("추가됨");
              }} className="px-2.5 py-1 rounded-lg text-xs font-bold shrink-0" style={{ background: C.accent, color: "#fff", border: "none" }}>추가</button>
            </div>
          ) : <button onClick={() => setAddingZone(true)} className="mt-1 px-3 py-2 rounded-xl text-xs font-bold" style={{ background: C.accentSoft, color: C.accentText, border: "none" }}>+ 부위 추가</button>}
        />
        <div className="text-xs font-bold mt-4 mb-1.5 px-1" style={{ color: C.sub }}>트러블 유형</div>
        <SimpleCardList list={state.acneTypes} onChange={(v) => setState((s) => ({ ...s, acneTypes: v }))} placeholder="예: 좁쌀" />
        <div className="text-xs font-bold mt-4 mb-1.5 px-1" style={{ color: C.sub }}>화장품 사용량 단계</div>
        <SimpleCardList list={state.amounts} onChange={(v) => setState((s) => ({ ...s, amounts: v }))} placeholder="예: 아주 조금" />
        <div className="text-xs font-bold mt-4 mb-1.5 px-1" style={{ color: C.sub }}>화장품 바르는 방법</div>
        <SimpleCardList list={state.methods} onChange={(v) => setState((s) => ({ ...s, methods: v }))} placeholder="예: 스패츄라" />
        <div className="text-xs font-bold mt-4 mb-1.5 px-1" style={{ color: C.sub }}>발림 느낌 태그</div>
        <SimpleCardList list={state.feels} onChange={(v) => setState((s) => ({ ...s, feels: v }))} placeholder="예: 밀림" />
      </Acc>

      {/* 괄사 */}
      <Acc id="face" openId={openId} setOpen={setOpenId} title="💖 괄사 · 얼굴 라인" desc={`도구 ${state.faceTools.length}개 · 상태 항목 ${state.faceMetrics.length}개`}>
        <div className="text-xs font-bold mb-1.5 px-1" style={{ color: C.sub }}>괄사 도구</div>
        <ObjectCardList
          items={state.faceTools} openId={editFaceTool} setOpenId={setEditFaceTool}
          labelOf={(f) => `${f.icon} ${f.name}`}
          onReorder={(arr) => setState((s) => ({ ...s, faceTools: arr }))}
          renderEditor={(f) => (
            <>
              <Input value={f.name} onChange={(e) => upd("faceTools", f.id, { name: e.target.value })} placeholder="도구 이름" className="w-full mb-2" />
              <Input value={f.target} onChange={(e) => upd("faceTools", f.id, { target: e.target.value })} placeholder="주 사용 부위" className="w-full mb-2" />
              <div className="flex items-center justify-between mb-2"><span className="text-xs" style={{ color: C.sub }}>주기</span><NumStep value={f.cycleDays} unit="일" onChange={(v) => upd("faceTools", f.id, { cycleDays: v })} /></div>
              <IconPick cur={f.icon} onPick={(ic) => upd("faceTools", f.id, { icon: ic })} />
              <Btn kind="danger" className="w-full py-2! text-xs" onClick={() => del("faceTools", f.id, setEditFaceTool)}>삭제</Btn>
            </>
          )}
          addSlot={addingFaceTool ? (
            <div className="rounded-xl p-3 mt-1" style={{ background: C.graySoft }}>
              <Input value={nf.name} onChange={(e) => setNf({ ...nf, name: e.target.value })} placeholder="도구 이름" className="w-full mb-2" />
              <Input value={nf.target} onChange={(e) => setNf({ ...nf, target: e.target.value })} placeholder="주 사용 부위" className="w-full mb-2" />
              <div className="flex gap-2">
                <Btn kind="ghost" className="flex-1 py-2! text-xs" onClick={() => setAddingFaceTool(false)}>취소</Btn>
                <Btn className="flex-1 py-2! text-xs" onClick={() => {
                  if (!nf.name.trim()) return;
                  setState((s) => ({ ...s, faceTools: s.faceTools.concat([{ id: uid(), name: nf.name.trim(), target: nf.target.trim(), cycleDays: nf.cycleDays, lead: nf.lead, icon: "💖", lastUsed: null }]) }));
                  setNf({ name: "", target: "", cycleDays: 2, lead: 1 }); setAddingFaceTool(false); flash("추가됨 💖");
                }}>추가하기</Btn>
              </div>
            </div>
          ) : <button onClick={() => setAddingFaceTool(true)} className="mt-1 px-3 py-2 rounded-xl text-xs font-bold" style={{ background: C.accentSoft, color: C.accentText, border: "none" }}>+ 도구 추가</button>}
        />
        <div className="text-xs font-bold mt-4 mb-1.5 px-1" style={{ color: C.sub }}>얼굴 상태 항목</div>
        <SimpleCardList list={state.faceMetrics} onChange={(v) => setState((s) => ({ ...s, faceMetrics: v }))} placeholder="예: 눈 밑 부기" tone="pink" />
      </Acc>

      {/* 바디 */}
      <Acc id="muscle" openId={openId} setOpen={setOpenId} title="💪 바디 · 근육 · 운동" desc={`부위 ${state.muscles.length}개 · 운동 ${state.moves.length}개`}>
        <div className="text-xs font-bold mb-1.5 px-1" style={{ color: C.sub }}>근육 부위</div>
        <ObjectCardList
          items={state.muscles} openId={editMuscle} setOpenId={setEditMuscle}
          labelOf={(m) => `${m.icon} ${m.name}`}
          onReorder={(arr) => setState((s) => ({ ...s, muscles: arr }))}
          renderEditor={(m) => (
            <>
              <Input value={m.name} onChange={(e) => upd("muscles", m.id, { name: e.target.value })} placeholder="부위 이름" className="w-full mb-2" />
              <Field label="상태"><div className="flex gap-1.5">{["단축", "신장", "약화", "정상"].map((st) => <Chip key={st} dense active={m.status === st} onClick={() => upd("muscles", m.id, { status: st })}>{st}</Chip>)}</div></Field>
              <div className="flex items-center justify-between mb-2"><span className="text-xs" style={{ color: C.sub }}>주기</span><NumStep value={m.cycleDays} unit="일" onChange={(v) => upd("muscles", m.id, { cycleDays: v })} /></div>
              <IconPick cur={m.icon} onPick={(ic) => upd("muscles", m.id, { icon: ic })} />
              <Field label="연결된 운동 · 여러 개 선택 가능">
                <div className="flex flex-wrap gap-1.5">
                  {state.moves.length === 0 && <div className="text-xs" style={{ color: C.sub }}>아래에서 운동을 먼저 등록해 주세요.</div>}
                  {state.moves.map((mv) => <Chip key={mv.id} dense active={m.moveIds.includes(mv.id)} onClick={() => toggleMoveOnMuscle(m, mv.id)}>{mv.name}</Chip>)}
                </div>
              </Field>
              <Btn kind="danger" className="w-full py-2! text-xs" onClick={() => del("muscles", m.id, setEditMuscle)}>삭제</Btn>
            </>
          )}
          addSlot={addingMuscle ? (
            <div className="rounded-xl p-3 mt-1" style={{ background: C.graySoft }}>
              <Input value={nm.name} onChange={(e) => setNm({ ...nm, name: e.target.value })} placeholder="부위 이름" className="w-full mb-2" />
              <div className="flex gap-2">
                <Btn kind="ghost" className="flex-1 py-2! text-xs" onClick={() => setAddingMuscle(false)}>취소</Btn>
                <Btn className="flex-1 py-2! text-xs" onClick={() => {
                  if (!nm.name.trim()) return;
                  setState((s) => ({ ...s, muscles: s.muscles.concat([{ id: uid(), name: nm.name.trim(), status: "정상", cycleDays: nm.cycleDays, lead: 1, icon: "💪", lastCare: null, moveIds: [] }]) }));
                  setNm({ name: "", cycleDays: 3 }); setAddingMuscle(false); flash("추가됨 💪");
                }}>추가하기</Btn>
              </div>
            </div>
          ) : <button onClick={() => setAddingMuscle(true)} className="mt-1 px-3 py-2 rounded-xl text-xs font-bold" style={{ background: C.accentSoft, color: C.accentText, border: "none" }}>+ 부위 추가</button>}
        />

        <div className="text-xs font-bold mt-4 mb-1.5 px-1" style={{ color: C.sub }}>🏃 운동 마스터 · 근육과 독립적으로 관리</div>
        <ObjectCardList
          items={state.moves} openId={editMove} setOpenId={setEditMove}
          labelOf={(mv) => mv.name}
          onReorder={(arr) => setState((s) => ({ ...s, moves: arr }))}
          renderEditor={(mv) => {
            const usedBy = state.muscles.filter((m) => m.moveIds.includes(mv.id));
            return (
              <>
                <div className="flex items-center gap-1.5 mb-2">
                  <Input value={mv.name} onChange={(e) => upd("moves", mv.id, { name: e.target.value })} small className="flex-1" />
                  <button onClick={() => setEditMove("")} className="px-2.5 py-1 rounded-lg text-xs font-bold shrink-0" style={{ background: C.accent, color: "#fff", border: "none" }}>저장</button>
                </div>
                {usedBy.length > 0 && <div className="text-xs mb-2" style={{ color: C.sub }}>연결된 부위: {usedBy.map((m) => m.name).join(", ")}</div>}
                <Btn kind="danger" className="w-full py-2! text-xs" onClick={() => {
                  setState((s) => ({ ...s, moves: s.moves.filter((x) => x.id !== mv.id), muscles: s.muscles.map((m) => ({ ...m, moveIds: m.moveIds.filter((x) => x !== mv.id) })) }));
                  setEditMove("");
                }}>삭제</Btn>
              </>
            );
          }}
          addSlot={addingMove ? (
            <div className="rounded-xl p-3 mt-1 flex items-center gap-1.5" style={{ background: C.graySoft }}>
              <Input value={nMove} onChange={(e) => setNMove(e.target.value)} placeholder="예: 폼롤러, 스쿼트…" small className="flex-1" />
              <button onClick={() => { if (nMove.trim()) { setState((s) => ({ ...s, moves: s.moves.concat([{ id: uid(), name: nMove.trim() }]) })); setNMove(""); } }}
                className="px-2.5 py-1 rounded-lg text-xs font-bold shrink-0" style={{ background: C.accent, color: "#fff", border: "none" }}>추가</button>
            </div>
          ) : <button onClick={() => setAddingMove(true)} className="mt-1 px-3 py-2 rounded-xl text-xs font-bold" style={{ background: C.accentSoft, color: C.accentText, border: "none" }}>+ 운동 추가</button>}
        />
      </Acc>

      {/* 이너 */}
      <Acc id="inner" openId={openId} setOpen={setOpenId} title="🍽️ 이너 기록 항목" desc={`속 상태 ${state.symptoms.length}개 항목`}>
        <SimpleCardList list={state.symptoms} onChange={(v) => setState((s) => ({ ...s, symptoms: v }))} placeholder="예: 트림, 복부 팽만" />
      </Acc>

      {/* 의심 목록 */}
      <Acc id="hyp" openId={openId} setOpen={setOpenId} title="🔍 의심 목록" desc={`직접 등록 ${state.hypotheses.length}개 · 자동 탐지는 리포트에서`}>
        <ObjectCardList
          items={state.hypotheses} openId={editHyp} setOpenId={setEditHyp}
          labelOf={(h) => `${(causeOptions.find((o) => o.v === h.cause) || {}).l || h.cause} → ${h.effect}`}
          onReorder={() => {}}
          renderEditor={(h) => (
            <>
              <div className="flex gap-1.5 mb-2 flex-wrap">{EFFECTS.map((v) => <Chip key={v} dense active={h.effect === v} onClick={() => upd("hypotheses", h.id, { effect: v })}>{v}</Chip>)}</div>
              <div className="flex gap-1.5 mb-2 flex-wrap">{LAGS.map((v) => <Chip key={v} dense active={h.lag === v} onClick={() => upd("hypotheses", h.id, { lag: v })}>{v}</Chip>)}</div>
              <Btn kind="danger" className="w-full py-2! text-xs" onClick={() => del("hypotheses", h.id, setEditHyp)}>삭제</Btn>
            </>
          )}
          addSlot={addingHyp ? (
            <div className="rounded-xl p-3 mt-1" style={{ background: C.graySoft }}>
              <Field label="원인 · 설정에서 항목을 추가하면 자동으로 늘어나요">
                <select value={hyp.cause} onChange={(e) => setHyp({ ...hyp, cause: e.target.value })} className="w-full px-3 py-2.5 rounded-xl text-sm"
                  style={{ background: C.card, border: `1px solid ${C.line}`, color: C.ink, outline: "none" }}>
                  <option value="">선택하세요</option>
                  {causeOptions.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
                </select>
              </Field>
              <Field label="결과"><div className="flex gap-1.5 flex-wrap">{EFFECTS.map((v) => <Chip key={v} dense active={hyp.effect === v} onClick={() => setHyp({ ...hyp, effect: v })}>{v}</Chip>)}</div></Field>
              <Field label="예상 시차"><div className="flex gap-1.5 flex-wrap">{LAGS.map((v) => <Chip key={v} dense active={hyp.lag === v} onClick={() => setHyp({ ...hyp, lag: v })}>{v}</Chip>)}</div></Field>
              <div className="flex gap-2">
                <Btn kind="ghost" className="flex-1 py-2! text-xs" onClick={() => setAddingHyp(false)}>취소</Btn>
                <Btn className="flex-1 py-2! text-xs" disabled={!hyp.cause} onClick={() => {
                  setState((s) => ({ ...s, hypotheses: s.hypotheses.concat([{ id: uid(), ...hyp }]) }));
                  setHyp({ cause: "", effect: "피부 트러블", lag: S.defaultLag }); setAddingHyp(false); flash("의심 목록에 추가됨 🔍");
                }}>추가</Btn>
              </div>
            </div>
          ) : <button onClick={() => setAddingHyp(true)} className="mt-1 px-3 py-2 rounded-xl text-xs font-bold" style={{ background: C.accentSoft, color: C.accentText, border: "none" }}>+ 의심 항목 추가</button>}
        />
        <div className="flex items-center justify-between mt-4 p-3 rounded-2xl" style={{ background: C.accentSoft }}>
          <span className="text-xs font-bold" style={{ color: C.accentText }}>신뢰도 구간 · 회색 ~{S.tierLow}회 · 노랑 ~{S.tierMid}회</span>
        </div>
        <div className="flex items-center justify-between mt-2"><span className="text-xs" style={{ color: C.sub }}>회색 ~</span><NumStep value={S.tierLow} unit="회" onChange={(v) => setS({ tierLow: v })} /></div>
        <div className="flex items-center justify-between mt-2"><span className="text-xs" style={{ color: C.sub }}>노랑 ~</span><NumStep value={S.tierMid} unit="회" onChange={(v) => setS({ tierMid: v })} /></div>
      </Acc>

      {/* 기타 */}
      <Acc id="etc" openId={openId} setOpen={setOpenId} title="🌸 생리주기 · 목표값 · 성분" desc="분석 기준 설정">
        <div className="text-xs font-bold mb-1.5" style={{ color: C.sub }}>🌸 생리주기</div>
        <Field label="마지막 생리 시작일">
          <input type="date" value={state.cycleInfo.lastPeriodStart || ""} onChange={(e) => setState((s) => ({ ...s, cycleInfo: { ...s.cycleInfo, lastPeriodStart: e.target.value || null } }))}
            className="w-full px-3 py-2.5 rounded-xl text-sm" style={{ background: C.card, border: `1px solid ${C.line}`, color: C.ink, outline: "none" }} />
        </Field>
        <div className="flex items-center justify-between mb-4"><span className="text-sm" style={{ color: C.ink }}>평균 주기</span>
          <NumStep value={state.cycleInfo.cycleLen} unit="일" onChange={(v) => setState((s) => ({ ...s, cycleInfo: { ...s.cycleInfo, cycleLen: v } }))} /></div>

        <div className="text-xs font-bold mb-1.5 pt-3" style={{ color: C.sub, borderTop: `1px solid ${C.line}` }}>🎯 목표값</div>
        <div className="flex items-center justify-between mb-4"><span className="text-sm" style={{ color: C.ink }}>하루 물</span><NumStep value={S.waterGoal} unit="잔" onChange={(v) => setS({ waterGoal: v })} /></div>

        <div className="text-xs font-bold mb-1.5 pt-3" style={{ color: C.sub, borderTop: `1px solid ${C.line}` }}>🧪 주의 성분</div>
        <div className="flex flex-wrap gap-1.5 mb-2">
          {state.profile.avoid.map((a, i) => (
            <DragCard key={`${i}:${a.name}`} id={`${i}:${a.name}`}
              dragState={{ dragId: null, overId: null, grip: () => ({}) }}
              active={addingAvoid === i} onTap={() => setAddingAvoid(addingAvoid === i ? false : i)}>
              {a.name} · {a.kind}
            </DragCard>
          ))}
        </div>
        {typeof addingAvoid === "number" && (
          <div className="flex items-center gap-1.5 mb-2 p-2 rounded-xl" style={{ background: C.graySoft }}>
            <button onClick={() => { setState((s) => ({ ...s, profile: { ...s.profile, avoid: s.profile.avoid.filter((_, j) => j !== addingAvoid) } })); setAddingAvoid(false); }}
              className="px-2.5 py-1 rounded-lg text-xs font-bold" style={{ background: C.redSoft, color: C.red, border: "none" }}>이 성분 삭제</button>
          </div>
        )}
        <div className="flex items-center gap-1.5 mb-1.5">
          <Input value={na.name} onChange={(e) => setNa({ ...na, name: e.target.value })} placeholder="주의 성분 이름" small className="flex-1" />
        </div>
        <div className="flex gap-1.5 mb-4">
          {["코메도제닉", "오클루시브"].map((k) => (
            <Chip key={k} dense active={na.kind === k} onClick={() => setNa({ ...na, kind: k })}>{k}</Chip>
          ))}
          <button onClick={() => {
            if (!na.name.trim()) return;
            setState((s) => ({ ...s, profile: { ...s.profile, avoid: s.profile.avoid.concat([{ name: na.name.trim(), kind: na.kind }]) } }));
            setNa({ name: "", kind: na.kind });
          }} className="px-2.5 py-1 rounded-lg text-xs font-bold ml-auto" style={{ background: C.accent, color: "#fff", border: "none" }}>추가</button>
        </div>

        <div className="text-xs font-bold mb-1.5 pt-3" style={{ color: C.sub, borderTop: `1px solid ${C.line}` }}>도움 되는 성분</div>
        <SimpleCardList list={state.profile.good} onChange={(v) => setState((s) => ({ ...s, profile: { ...s.profile, good: v } }))} placeholder="예: 세라마이드" />

        <div className="text-xs font-bold mb-1.5 pt-3 mt-2" style={{ color: C.sub, borderTop: `1px solid ${C.line}` }}>🗂️ 데이터 관리 · 기록된 날 {Object.keys(state.days).length}일</div>
        <div className="flex gap-2 mb-2">
          <Btn kind="soft" className="flex-1 py-2! text-xs" onClick={exportJSON}>백업 (JSON)</Btn>
          <Btn kind="soft" className="flex-1 py-2! text-xs" onClick={exportCSV}>일별 표 (CSV)</Btn>
        </div>
        <div className="text-xs mb-3" style={{ color: C.gray }}>기록은 이 브라우저에만 있으니 기기를 바꾸기 전에 꼭 백업해 두세요. (사진은 JSON에 담기지 않아요)</div>
        <Btn kind="danger" className="w-full" onClick={resetAll}>전체 초기화</Btn>
      </Acc>
    </div>
  );
}

/* ═══════ 메인 ═══════ */
export default function BodySignal() {
  const [state, setState] = useState(null);
  const [photos, setPhotos] = useState({});
  const urlsRef = useRef({});
  const [tab, setTab] = useState("home");
  const [date, setDate] = useState(dkey()); // 기록 대상 날짜 — 지난 날짜도 고를 수 있다
  const [toast, setToast] = useState(null);
  const timer = useRef(null);
  const today = dkey();
  const isToday = date === today;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let st = DEFAULT;
      try {
        const r = await storage.get("bodysignal-v5");
        if (r?.value) st = migrate(JSON.parse(r.value));
        else {
          const legacy = await storage.get("bodysignal-v4");
          if (legacy?.value) st = migrate(JSON.parse(legacy.value));
        }
      } catch { }
      if (cancelled) return;
      setState(st);

      try {
        const keys = (await listPhotoKeys()).map(String).sort();
        const next = {};
        for (const d of keys) {
          const blob = await getPhoto(d);
          if (blob) next[d] = URL.createObjectURL(blob);
        }
        if (cancelled) { Object.values(next).forEach(URL.revokeObjectURL); return; }
        urlsRef.current = next;
        setPhotos(next);
        setState((s) => (s ? { ...s, photos: Object.keys(next) } : s));
      } catch { }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => () => { Object.values(urlsRef.current).forEach(URL.revokeObjectURL); }, []);

  useEffect(() => {
    if (!state) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      try { await storage.set("bodysignal-v5", JSON.stringify(state)); }
      catch { flash("저장 공간이 부족해요. 설정 → 데이터 관리에서 백업해 주세요."); }
    }, 700);
    return () => clearTimeout(timer.current);
  }, [state]);

  const flash = (m) => { setToast(m); setTimeout(() => setToast(null), 1600); };
  const day = state?.days?.[date] || {};
  const setDay = (patch) => setState((s) => ({ ...s, days: { ...s.days, [date]: { ...(s.days[date] || {}), ...patch } } }));

  const addPhoto = async (d, blob) => {
    await putPhoto(d, blob);
    const url = URL.createObjectURL(blob);
    const old = urlsRef.current[d];
    urlsRef.current = { ...urlsRef.current, [d]: url };
    setPhotos(urlsRef.current);
    if (old) URL.revokeObjectURL(old);
    setState((s) => ({ ...s, photos: s.photos.includes(d) ? s.photos : s.photos.concat([d]) }));
  };

  const resetAll = async () => {
    if (!window.confirm("모든 기록과 설정을 초기화할까요? 저장된 사진도 함께 지워져요.")) return;
    Object.values(urlsRef.current).forEach(URL.revokeObjectURL);
    urlsRef.current = {};
    setPhotos({});
    try { await clearPhotos(); } catch { }
    setState(DEFAULT);
    setDate(dkey());
  };

  const markCycleDone = (id) => {
    setState((s) => ({ ...s, cycles: s.cycles.map((c) => c.id === id ? { ...c, lastDone: today } : c) }));
    flash("오늘 한 것으로 기록했어요 ✓");
  };

  /* ── 홈 화면 리마인더 보드 — 주기 항목 + 근육 + 괄사 + 디바이스 ── */
  const board = useMemo(() => {
    if (!state) return [];
    const dl = state.settings.defaultLead ?? 1;
    const mk = (key, id, kind, name, part, cycleDays, last, lead, icon) => {
      const gap = daysSince(last), L = lead ?? dl, alertAt = Math.max(1, cycleDays - L);
      return {
        key, id, kind, name, part, cycleDays, gap, icon, due: gap === null || gap >= alertAt,
        over: gap !== null && gap >= cycleDays, left: gap === null ? 0 : cycleDays - gap,
        ratio: gap === null ? 1 : Math.min(gap / cycleDays, 1),
      };
    };
    return [
      ...state.cycles.map((c) => mk("c" + c.id, c.id, "cycle", c.name, c.part, c.cycleDays, c.lastDone, c.lead, c.icon || "✨")),
      ...state.muscles.map((m) => mk("m" + m.id, m.id, "muscle", m.name, "바디", m.cycleDays, m.lastCare, m.lead, m.icon || "💪")),
      ...state.faceTools.map((f) => mk("f" + f.id, f.id, "face", f.name, "얼굴", f.cycleDays, f.lastUsed, f.lead, f.icon || "💖")),
      ...state.devices.map((dv) => mk("dv" + dv.id, dv.id, "device", dv.name, "피부", dv.cycleDays, dv.lastUsed, dv.lead, dv.icon || "🔌")),
    ].sort((a, b) => b.ratio - a.ratio);
  }, [state]);

  /* ═══════ 분석 ═══════ */
  const causePresent = (d, cause) => {
    if (!d) return false;
    const [type, key] = cause.split(":");
    if (type === "product") return cosmeticsOf(d).some((a) => a.productId === key) || allCleansers(d).includes(key);
    if (type === "device") return usedIdsOf(d).includes(key);
    if (type === "face") return (d.face?.tools || []).some((a) => a.toolId === key);
    if (type === "tag") return mealsOf(d).some((m) => {
      const t = m.tags || {};
      return ["dairy", "flour", "caffeine", "alcohol"].includes(key) ? !!t[key] : (t[key] || 0) >= 2;
    });
    if (type === "common") {
      const c = d.common || {};
      if (key === "sleepLow") return c.sleep === "6시간 이하" || (c.sleepHours != null && c.sleepHours <= 6);
      if (key === "stressHigh") return c.stress === "높음";
      if (key === "dryAir") return (c.weather?.hum ?? 999) <= 40;
      if (key === "coldDay") return (c.weather?.temp ?? 999) <= 10;
    }
    if (type === "wash") return Object.values(allWashZones(d)).includes("대충");
    return false;
  };
  const hasTrouble = (d) => Object.values(d?.skin?.result?.zones || {}).some((v) => v >= 2)
    || Object.values(d?.skin?.result?.subs || {}).some((v) => v >= 2);
  const hasGut = (d) => (d?.gut?.results || []).some((r) => Object.values(r.symptoms || {}).some((v) => v >= 2));
  const recorded = (d, effect) => {
    if (!d) return false;
    if (effect === "피부 트러블") return Object.keys(d.skin?.result?.zones || {}).length > 0 || Object.keys(d.skin?.result?.subs || {}).length > 0;
    if (effect === "속 불편") return (d.gut?.results || []).length > 0;
    if (effect === "근육 뻐근함") return (d.muscle || []).length > 0;
    if (effect === "얼굴 부기") return Object.keys(d.face?.result || {}).length > 0;
    return false;
  };
  const causeRecorded = (d, cause) => {
    if (!d) return false;
    const t = cause.split(":")[0];
    if (t === "product" || t === "wash" || t === "device") return !!(appliedOf(d).length || Object.keys(allWashZones(d)).length);
    if (t === "face") return !!(d.face?.tools?.length);
    if (t === "tag") return !!(d.gut?.meals?.length);
    if (t === "common") {
      if (cause.split(":")[1] === "dryAir" || cause.split(":")[1] === "coldDay") return !!d.common?.weather;
      return !!(d.common && (d.common.sleep || d.common.sleepHours != null || d.common.stress));
    }
    return false;
  };
  const effectStatus = (days, base, effect, lag) => {
    const offs = lag === "당일" ? [0] : lag === "1일 후" ? [1] : lag === "2~3일 후" ? [2, 3] : [5, 6, 7];
    let anyRecorded = false;
    for (const o of offs) {
      const d = days[addDays(base, o)];
      if (!recorded(d, effect)) continue;
      anyRecorded = true;
      if (effect === "피부 트러블" && hasTrouble(d)) return true;
      if (effect === "속 불편" && hasGut(d)) return true;
      if (effect === "근육 뻐근함" && (d.muscle || []).some((m) => m.feel === "더 뻐근함")) return true;
      if (effect === "얼굴 부기" && Object.values(d.face?.result || {}).some((v) => v >= 2)) return true;
    }
    return anyRecorded ? false : null;
  };
  const hypoStats = (h) => {
    if (!state) return { n: 0, match: 0, without: 0, wMatch: 0, withRate: 0, withoutRate: 0, skipped: 0 };
    let n = 0, match = 0, without = 0, wMatch = 0, skipped = 0;
    Object.keys(state.days).forEach((k) => {
      const d = state.days[k];
      const eff = effectStatus(state.days, k, h.effect, h.lag);
      if (eff === null || !causeRecorded(d, h.cause)) { skipped++; return; }
      if (causePresent(d, h.cause)) { n++; if (eff) match++; } else { without++; if (eff) wMatch++; }
    });
    return { n, match, without, wMatch, skipped, withRate: n ? match / n : 0, withoutRate: without ? wMatch / without : 0 };
  };
  const itemStats = (id, kind) => {
    let n = 0, hit = 0, without = 0, wHit = 0, skipped = 0;
    Object.keys(state.days).forEach((k) => {
      const d = state.days[k];
      const eff = effectStatus(state.days, k, "피부 트러블", "2~3일 후");
      const cr = kind === "face" ? !!(d.face?.tools?.length) : !!(appliedOf(d).length);
      if (eff === null || !cr) { skipped++; return; }
      const has = kind === "face" ? (d.face?.tools || []).some((a) => a.toolId === id) : usedIdsOf(d).includes(id);
      if (has) { n++; if (eff) hit++; } else { without++; if (eff) wHit++; }
    });
    return { n, without, skipped, withRate: n ? hit / n : 0, withoutRate: without ? wHit / without : 0, gap: (n ? hit / n : 0) - (without ? wHit / without : 0) };
  };
  /* 항목 하나(화장품·클렌징·디바이스·괄사)를 쓴 날짜를 전부 모은다 — 리포트의 사용 달력용 */
  const itemUsageDates = (id) => {
    const set = new Set();
    Object.keys(state.days).forEach((k) => {
      const d = state.days[k];
      if (usedIdsOf(d).includes(id) || (d.face?.tools || []).some((f) => f.toolId === id)) set.add(k);
    });
    return set;
  };
  const itemOptions = useMemo(() => {
    if (!state) return [];
    return [
      ...state.products.map((p) => ({ id: p.id, label: `${p.type === "cleanser" ? "🫧" : p.type === "gel" ? "🧴" : "💧"} ${p.brand ? p.brand + " " : ""}${p.name}` })),
      ...state.devices.map((dv) => ({ id: dv.id, label: `${dv.icon || "🔌"} ${dv.name}` })),
      ...state.faceTools.map((f) => ({ id: f.id, label: `${f.icon || "💖"} ${f.name}` })),
    ];
  }, [state]);
  const tierOf = (n) => !state ? "gray" : n <= state.settings.tierLow ? "gray" : n <= state.settings.tierMid ? "yellow" : "green";
  const tierMsg = (n, match) => {
    const t = tierOf(n);
    return t === "gray" ? `아직 판단하기 일러요 (n=${n})` : t === "yellow" ? `관련이 있을 수도 있어요 (n=${n}, 일치 ${match}회)` : `관련성이 꾸준히 보여요 (n=${n}, 일치 ${match}회)`;
  };

  const phaseStats = useMemo(() => {
    const out = {}; PHASES.forEach((p) => (out[p] = { n: 0, hit: 0, rate: 0 }));
    if (!state?.cycleInfo?.lastPeriodStart) return out;
    Object.keys(state.days).forEach((k) => {
      const p = phaseOf(k, state.cycleInfo); if (!p) return;
      const d = state.days[k];
      if (!d.skin?.result?.zones) return;
      out[p].n++; if (hasTrouble(d)) out[p].hit++;
    });
    PHASES.forEach((p) => (out[p].rate = out[p].n ? out[p].hit / out[p].n : 0));
    return out;
  }, [state]);

  const nameOf = (id) => {
    const p = state.products.find((x) => x.id === id);
    if (p) return `${p.brand ? p.brand + " " : ""}${p.name}`;
    const dv = state.devices.find((x) => x.id === id);
    if (dv) return dv.name;
    const c = state.cycles.find((x) => x.id === id);
    if (c) return c.name;
    const f = state.faceTools.find((x) => x.id === id);
    return f ? f.name : "항목";
  };

  const dailyReport = useMemo(() => {
    if (!state) return { careGroups: [], careCount: 0, states: [], suspects: [], headline: "", hasIssue: false, mealSummary: null };
    const d = state.days[date] || {};
    const skinCares = [], bodyCares = [], faceCares = [];
    allCleansers(d).forEach((id) => skinCares.push({ icon: "🫧", text: `세안 · ${nameOf(id)}`, t: "" }));
    appliedOf(d).forEach((a) => {
      if (a.kind === "device") skinCares.push({ icon: "🔌", text: `[${a.slot}] ${nameOf(a.deviceId)}${a.withCosmeticIds?.length ? ` · ${a.withCosmeticIds.map(nameOf).join(", ")}` : ""}`, t: a.t });
      else skinCares.push({ icon: "💧", text: `[${a.slot}] ${nameOf(a.productId)} (${a.amount}/${a.method})`, t: a.t });
    });
    (d.muscle || []).forEach((m) => {
      const mu = state.muscles.find((x) => x.id === m.muscleId);
      const mv = state.moves.find((x) => x.id === m.moveId);
      bodyCares.push({ icon: mu?.icon || "💪", text: `${mu?.name || "부위"} · ${mv?.name || m.move || "케어"}${m.feel ? ` → ${m.feel}` : ""}`, t: m.t });
    });
    (d.face?.tools || []).forEach((f) => {
      const ft = state.faceTools.find((x) => x.id === f.toolId);
      faceCares.push({ icon: ft?.icon || "💖", text: `${ft?.name || "괄사"} 사용`, t: f.t });
    });
    const careGroups = [
      { key: "skin", label: "✨ 피부", items: skinCares },
      { key: "body", label: "💪 바디", items: bodyCares },
      { key: "face", label: "💖 얼굴", items: faceCares },
    ].filter((g) => g.items.length > 0);
    const careCount = skinCares.length + bodyCares.length + faceCares.length;

    const meals = mealsOf(d);
    const summary = mealSummary(meals);

    const states = [];
    const zEntries = Object.entries(d.skin?.result?.zones || {}).filter(([, v]) => v >= 1);
    if (zEntries.length) states.push({ tone: zEntries.some(([, v]) => v >= 2) ? "red" : "yellow", label: "피부", text: zEntries.map(([k, v]) => `${k} ${LV_TEXT[v]}`).join(", ") });
    const sEntries = Object.entries(d.skin?.result?.subs || {}).filter(([, v]) => v >= 2);
    if (sEntries.length) states.push({ tone: "red", label: "세부", text: sEntries.map(([k, v]) => `${k.split(">")[1]} ${LV_TEXT[v]}`).join(", ") });
    const types = Object.entries(d.skin?.result?.types || {}).filter(([, v]) => v.length);
    if (types.length) states.push({ tone: "gray", label: "유형", text: types.map(([k, v]) => `${k}: ${v.join("·")}`).join(" / ") });
    const gutBad = (d.gut?.results || []).flatMap((r) => Object.entries(r.symptoms).filter(([, v]) => v >= 2).map(([k]) => k));
    if (gutBad.length) states.push({ tone: "red", label: "속", text: [...new Set(gutBad)].join(", ") });
    const faceBad = Object.entries(d.face?.result || {}).filter(([, v]) => v >= 2).map(([k]) => k);
    if (faceBad.length) states.push({ tone: "pink", label: "얼굴", text: faceBad.join(", ") });
    const tough = (d.muscle || []).filter((m) => m.feel === "더 뻐근함").length;
    if (tough) states.push({ tone: "yellow", label: "근육", text: `${tough}개 동작에서 더 뻐근함` });

    const hasIssue = hasTrouble(d) || hasGut(d) || faceBad.length > 0;
    const suspects = [];
    if (hasIssue) {
      [2, 3, 5, 6, 7].forEach((ago) => {
        const past = state.days[addDays(date, -ago)];
        if (!past) return;
        const ids = [...new Set(usedIdsOf(past))];
        ids.forEach((id) => {
          if (suspects.some((s) => s.id === id)) return;
          suspects.push({ id, name: nameOf(id), dayAgo: ago, ...itemStats(id, "skin") });
        });
        (past.face?.tools || []).forEach((f) => {
          if (suspects.some((s) => s.id === f.toolId)) return;
          suspects.push({ id: f.toolId, name: nameOf(f.toolId), dayAgo: ago, ...itemStats(f.toolId, "face") });
        });
      });
    }
    suspects.sort((a, b) => b.gap - a.gap);

    const dayWord = date === today ? "오늘" : "이 날";
    const headline = hasIssue
      ? `${dayWord}은 눈에 띄는 변화가 있어요. 케어 ${careCount}건 기록됨. 아래에서 며칠 전 기록을 함께 볼 수 있어요.`
      : careCount ? `${dayWord} 케어 ${careCount}건 기록됨. 특별한 이상 신호는 없어요 ✨`
        : `아직 ${dayWord} 기록이 없어요. 피부·바디·이너 탭에서 바로 기록하거나 고칠 수 있어요.`;
    return { careGroups, careCount, states, suspects: suspects.slice(0, 4), headline, hasIssue, mealSummary: summary };
  }, [state, date, today]);

  const rangeReport = (days) => {
    const empty = { days, recordedDays: 0, cycleKeep: 0, troubleDays: 0, gutDays: 0, skinLogged: 0, gutLogged: 0, missing: days, topProducts: [], topMuscles: [], neglected: [] };
    if (!state) return empty;
    const keys = [];
    for (let i = 0; i < days; i++) keys.push(addDays(today, -i));
    const rec = keys.map((k) => state.days[k]).filter(Boolean);
    if (!rec.length) return empty;
    const recordedDays = keys.filter((k) => state.days[k]).length;
    const skinLogged = keys.filter((k) => recorded(state.days[k], "피부 트러블")).length;
    const gutLogged = keys.filter((k) => recorded(state.days[k], "속 불편")).length;
    const troubleDays = keys.filter((k) => hasTrouble(state.days[k])).length;
    const gutDays = keys.filter((k) => hasGut(state.days[k])).length;
    const missing = days - recordedDays;
    const pCount = {}, mCount = {};
    keys.forEach((k) => {
      const d = state.days[k]; if (!d) return;
      usedIdsOf(d).forEach((id) => { pCount[id] = (pCount[id] || 0) + 1; });
      (d.muscle || []).forEach((m) => { mCount[m.muscleId] = (mCount[m.muscleId] || 0) + 1; });
      (d.face?.tools || []).forEach((f) => { mCount[f.toolId] = (mCount[f.toolId] || 0) + 1; });
    });
    const topProducts = Object.entries(pCount).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, n]) => ({ name: nameOf(id), n }));
    const topMuscles = Object.entries(mCount).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, n]) => ({ name: nameOf(id), n }));
    const neglected = [...state.muscles, ...state.faceTools, ...state.devices].filter((x) => !mCount[x.id] && !pCount[x.id]).map((x) => x.name);
    let slots = 0, kept = 0;
    [...state.cycles, ...state.muscles, ...state.faceTools, ...state.devices].forEach((x) => {
      const cd = x.cycleDays || 7;
      const expect = Math.max(1, Math.floor(days / cd));
      const actual = keys.filter((k) => {
        const d = state.days[k]; if (!d) return false;
        return usedIdsOf(d).includes(x.id) || (d.muscle || []).some((m) => m.muscleId === x.id) || (d.face?.tools || []).some((f) => f.toolId === x.id);
      }).length;
      slots += expect; kept += Math.min(actual, expect);
    });
    return { days, recordedDays, cycleKeep: slots ? kept / slots : 0, troubleDays, gutDays, skinLogged, gutLogged, missing, topProducts, topMuscles, neglected };
  };

  const testInfo = (p) => {
    if (p.stage !== "테스트중" || !p.testStart) return null;
    const dayN = diffDays(p.testStart, dkey()) + 1;
    const rate = (from, to) => {
      let n = 0, hit = 0;
      Object.keys(state.days).forEach((k) => {
        if (k < from || k > to) return;
        if (!recorded(state.days[k], "피부 트러블")) return;
        n++; if (hasTrouble(state.days[k])) hit++;
      });
      return { n, hit, rate: n ? hit / n : 0 };
    };
    const during = rate(p.testStart, addDays(p.testStart, TEST_DAYS - 1));
    const before = rate(addDays(p.testStart, -TEST_DAYS), addDays(p.testStart, -1));
    return { dayN, done: dayN >= TEST_DAYS, during, before };
  };
  const testingOther = (id) => state.products.find((x) => x.stage === "테스트중" && x.id !== id);
  const startTest = (p) => {
    setState((s) => ({ ...s, products: s.products.map((x) => x.id === p.id ? { ...x, stage: "테스트중", testStart: today } : x) }));
    flash("테스트 시작 🧪");
  };
  const alerts = useMemo(() => {
    if (!state) return { testing: [] };
    return { testing: state.products.filter((p) => p.stage === "테스트중") };
  }, [state]);

  const [wxBusy, setWxBusy] = useState(false);
  const [wxErr, setWxErr] = useState(null);
  const fetchWeather = () => {
    setWxErr(null);
    if (!navigator.geolocation) { setWxErr("이 브라우저는 위치를 지원하지 않아요."); return; }
    setWxBusy(true);
    navigator.geolocation.getCurrentPosition(async (pos) => {
      try {
        const { latitude, longitude } = pos.coords;
        const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m`);
        const j = await r.json();
        const c = j.current || {};
        setDay({ common: { ...(day.common || {}), weather: { temp: c.temperature_2m, hum: c.relative_humidity_2m, t: nowHM() } } });
        flash("날씨 기록됨 🌤️");
      } catch { setWxErr("날씨를 가져오지 못했어요. 아래에서 직접 입력해도 돼요."); }
      setWxBusy(false);
    }, () => { setWxErr("위치 권한이 필요해요."); setWxBusy(false); }, { timeout: 8000 });
  };

  const download = (name, text, type) => {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const exportJSON = () => download(`body-signal-${today}.json`, JSON.stringify({ ...state, photos: state.photos }, null, 2), "application/json");
  const exportCSV = () => {
    const head = ["날짜", "위상", "수면", "스트레스", "물", "기온", "습도", "쓴제품", "피부트러블", "속불편", "케어부위", "괄사", "식사수", "식사요약"];
    const rows = Object.keys(state.days).sort().map((k) => {
      const d = state.days[k], c = d.common || {};
      const prods = [...new Set(usedIdsOf(d))].map(nameOf).join(" | ");
      const meals = mealsOf(d);
      return [k, phaseOf(k, state.cycleInfo) || "", c.sleep || "", c.stress || "", c.water || 0,
        c.weather?.temp ?? "", c.weather?.hum ?? "", prods,
        recorded(d, "피부 트러블") ? (hasTrouble(d) ? "있음" : "없음") : "미기록",
        recorded(d, "속 불편") ? (hasGut(d) ? "있음" : "없음") : "미기록",
        (d.muscle || []).map((m) => nameOf(m.muscleId)).join(" | "),
        (d.face?.tools || []).map((f) => nameOf(f.toolId)).join(" | "),
        meals.length, mealSummary(meals) || ""].map((x) => `"${String(x).replace(/"/g, '""')}"`).join(",");
    });
    download(`body-signal-${today}.csv`, "﻿" + [head.join(","), ...rows].join("\n"), "text/csv;charset=utf-8");
  };

  const causeOptions = useMemo(() => {
    if (!state) return [];
    return [
      ...state.products.map((p) => ({ v: `product:${p.id}`, l: `${p.type === "cleanser" ? "클렌징" : p.type === "gel" ? "디바이스용 젤" : "화장품"} · ${p.brand ? p.brand + " " : ""}${p.name}` })),
      ...state.devices.map((dv) => ({ v: `device:${dv.id}`, l: `디바이스 · ${dv.name}` })),
      ...state.faceTools.map((f) => ({ v: `face:${f.id}`, l: `괄사 · ${f.name}` })),
      { v: "tag:dairy", l: "음식 · 유제품" }, { v: "tag:flour", l: "음식 · 밀가루" },
      { v: "tag:oily", l: "음식 · 기름진 음식" }, { v: "tag:spicy", l: "음식 · 매운 음식" },
      { v: "tag:caffeine", l: "음식 · 카페인" }, { v: "tag:sugar", l: "음식 · 당류" },
      { v: "common:sleepLow", l: "컨디션 · 수면 부족" }, { v: "common:stressHigh", l: "컨디션 · 스트레스 높음" },
      { v: "wash:rough", l: "세안 · 대충 세안한 날" },
      { v: "common:dryAir", l: "날씨 · 건조한 날 (습도 40% 이하)" },
      { v: "common:coldDay", l: "날씨 · 추운 날 (10℃ 이하)" },
    ];
  }, [state]);
  const causeLabel = (cause) => (causeOptions.find((o) => o.v === cause) || {}).l || cause;

  const autoFindings = useMemo(() => {
    if (!state) return { ready: false, dayCount: 0, list: [] };
    const dayCount = Object.keys(state.days).length;
    if (dayCount < 10) return { ready: false, dayCount, list: [] };
    const minN = Math.max(4, state.settings.tierLow - 1);
    const out = [];
    causeOptions.forEach((c) => {
      EFFECTS.forEach((e) => {
        LAGS.forEach((l) => {
          const st = hypoStats({ cause: c.v, effect: e, lag: l });
          if (st.n < minN || st.without < 3) return;
          const gap = st.withRate - st.withoutRate;
          if (Math.abs(gap) < 0.25) return;
          out.push({ cause: c.v, label: c.l, effect: e, lag: l, ...st, gap });
        });
      });
    });
    out.sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));
    const seen = new Set(), list = [];
    out.forEach((o) => {
      const k = o.cause + "|" + o.effect;
      if (seen.has(k)) return;
      seen.add(k); list.push(o);
    });
    return { ready: true, dayCount, list: list.slice(0, 6) };
  }, [state, causeOptions]);

  const bestPattern = useMemo(() => {
    if (!state) return null;
    const manual = state.hypotheses.map((h) => ({ h, ...hypoStats(h) }))
      .filter((x) => x.n > state.settings.tierLow && x.withRate - x.withoutRate > 0.15)
      .sort((a, b) => (b.withRate - b.withoutRate) - (a.withRate - a.withoutRate))[0];
    if (manual) return manual;
    const auto = autoFindings.list[0];
    if (!auto) return null;
    return { h: { cause: auto.cause, effect: auto.effect, lag: auto.lag }, ...auto, auto: true };
  }, [state, autoFindings]);

  const todayPhase = state ? phaseOf(date, state.cycleInfo) : null;

  if (!state) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: C.bg, ...font }}>
      <div className="text-sm" style={{ color: C.sub }}>기록을 불러오는 중…</div>
    </div>
  );

  const TABS = [["home", "홈", "🏠"], ["skin", "피부", "✨"], ["muscle", "바디", "💪"], ["gut", "이너", "🍽️"], ["report", "리포트", "📋"], ["settings", "설정", "⚙️"]];
  const dueCount = board.filter((b) => b.due).length;

  return (
    <div className="min-h-screen" style={{ background: C.bg, ...font }}>
      <div className="max-w-md mx-auto px-4"
        style={{ paddingTop: "calc(1.5rem + env(safe-area-inset-top))", paddingBottom: "calc(7rem + env(safe-area-inset-bottom))" }}>
        <div className="flex items-baseline justify-between mb-3 px-1">
          <div>
            <div className="text-2xl font-extrabold tracking-tight" style={{ color: C.ink }}>Body Signal</div>
            <div className="text-xs mt-0.5" style={{ color: C.sub }}>할 일 {dueCount}건</div>
          </div>
          <span className="px-2.5 h-9 rounded-2xl flex items-center text-sm font-extrabold"
            style={{ background: dueCount ? C.redSoft : C.greenSoft, color: dueCount ? C.red : C.green }}>{dueCount ? `⭐️ ${dueCount}` : "✓"}</span>
        </div>

        {tab !== "settings" && <DateBar date={date} setDate={setDate} isToday={isToday} />}

        {tab === "home" && <HomeTab {...{ state, setState, day, setDay, board, bestPattern, causeLabel, tierOf, tierMsg, setTab, todayPhase, alerts, testInfo, fetchWeather, wxBusy, wxErr, isToday }} />}
        {tab === "skin" && <SkinTab {...{ state, setState, day, setDay, flash, date }} />}
        {tab === "muscle" && <MuscleTab {...{ state, setState, day, setDay, today: date, flash, photos, addPhoto }} />}
        {tab === "gut" && <GutTab {...{ state, setState, day, setDay, flash }} />}
        {tab === "report" && <ReportTab {...{ state, setState, today, date, dailyReport, rangeReport, hypoStats, causeLabel, tierOf, tierMsg, phaseStats, setTab, autoFindings, uid, itemOptions, itemUsageDates }} />}
        {tab === "settings" && <SettingsTab {...{ state, setState, causeOptions, flash, testInfo, testingOther, startTest, markCycleDone, exportJSON, exportCSV, resetAll }} />}
      </div>

      {toast && (
        <div className="fixed left-1/2 bottom-24 -translate-x-1/2 px-4 py-2.5 rounded-2xl text-sm font-bold z-50"
          style={{ background: C.ink, color: "#fff" }}>{toast}</div>
      )}

      <div className="fixed bottom-0 left-0 right-0"
        style={{ background: "rgba(255,255,255,0.94)", borderTop: `1px solid ${C.line}`, backdropFilter: "blur(8px)", paddingBottom: "env(safe-area-inset-bottom)" }}>
        <div className="max-w-md mx-auto flex">
          {TABS.map(([id, label, icon]) => (
            <button key={id} onClick={() => setTab(id)} className="flex-1 py-3 flex flex-col items-center gap-0.5" style={{ border: "none", background: "none" }}>
              <span className="text-base" style={{ opacity: tab === id ? 1 : 0.45 }}>{icon}</span>
              <span className="text-xs font-bold" style={{ color: tab === id ? C.accent : C.gray }}>{label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
