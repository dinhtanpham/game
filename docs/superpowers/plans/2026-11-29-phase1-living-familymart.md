# Giai đoạn 1: FamilyMart Furukawachō sống động — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Vào FamilyMart Kadoma Furukawachō thấy một cửa hàng giống thật, có khách liên tục vào, xem hàng, xếp hàng, trả tiền, ra về; một đồng nghiệp đứng quầy và một quản lý đi tuần.

**Architecture:** Mỗi cửa hàng là một bản mô tả dữ liệu `StoreLayout`. Từ đó sinh ra hình khối phòng (`storeFixtures`), biển chữ (`storeSigns`), lưới tìm đường (`StoreNav`) và mô phỏng người (`StoreCrowd`, `StoreStaff`). `StoreLife` ghép các phần đó với mô hình người sẵn có (`Person`, `PeopleMeshes`) và do `InteriorScene` sở hữu, nên mọi đường rời cửa hàng đều dọn sạch. Nơi chưa có bản mô tả vẫn dùng căn phòng cũ.

**Tech Stack:** TypeScript strict, Vite 6, three.js 0.170, `node --test` qua `tsx`.

**Spec:** `docs/superpowers/specs/2026-11-29-familymart-shift-life-design.md` (mục 5; mục 2, 3, 9 áp dụng cho mọi task)

## Global Constraints

- Không thêm thư viện. Mọi mô hình dựng bằng code.
- Chế độ xe đạp (`src/main.ts`, `src/gameplay`, `src/ui`) không đổi.
- Chỉ `familymart-work` dùng bản mô tả mới; nhà, 7-Eleven, Kansai Super, FamilyMart Ōwada, Sugi giữ căn phòng cũ.
- File mới đặt phẳng trong `src/explore/` (lệnh test `src/**/*.test.ts` chạy qua `sh` chỉ khớp sâu đúng hai cấp).
- Test chạy trong Node, không có `document`: code dùng canvas phải tự bỏ qua khi `typeof document === 'undefined'`.
- Hệ tọa độ trong phòng: gốc ở giữa phòng, `+z` hướng ra cửa. Hướng `heading` h nhìn về `(sin h, -cos h)`: 0 nhìn `-z`, `π/2` nhìn `+x`.
- Bán kính người 0.34 m. Tối đa 8 khách trong FamilyMart; chế độ `software` giảm một nửa.
- Khách né cô ấy; cô ấy không bị khách chặn. Không ai đi xuyên kệ hay kẹt.
- Biển hiệu là hình vẽ phỏng theo, không sao chép logo nguyên bản.
- Sau mỗi task: `npm test` qua hết (56 bài cũ + bài mới) và `npm run build` sạch.
- Commit theo kiểu câu của repo (ví dụ "Add …", "Keep …"), kèm hai dòng chân trang Devin.

## Review Focus

1. **Cô ấy đứng chắn** ngay cửa, trong ô xếp hàng hoặc trước quầy: khách vẫn phải hoàn tất lượt mua, không đứng hình. (Task 4)
2. **Bước thời gian lớn** (tab ẩn rồi quay lại, `dt` vài giây): không ai nhảy xuyên kệ, không vượt số khách tối đa. (Task 4)
3. **Đồng nghiệp rời quầy đi xếp hàng** đúng lúc có khách tới: hàng chờ không bị bỏ đói. (Task 5)
4. **Vào rồi ra nhiều lần**, kể cả ra bằng bản đồ hoặc phím R: không còn sót mesh, biển hay bong bóng thoại. (Task 7)
5. **Các nơi khác**: nhà và bốn cửa hàng còn lại vẫn vào được, đi lại và mua đồ như cũ. (Task 6)

---

## Cấu trúc file

| File | Trách nhiệm |
|---|---|
| `src/explore/storeLayout.ts` (mới) | Kiểu `StoreLayout`, hình học va chạm, `validateLayout` |
| `src/explore/storeNav.ts` (mới) | Tìm đường trên lưới trong một `StoreLayout` |
| `src/explore/familyMartLayout.ts` (mới) | Dữ liệu `FAMILYMART_FURUKAWA` |
| `src/explore/storeCrowd.ts` (mới) | Mô phỏng khách (thuần logic) |
| `src/explore/storeStaff.ts` (mới) | Mô phỏng đồng nghiệp và quản lý (thuần logic) |
| `src/explore/storeFixtures.ts` (mới) | `StoreLayout` → một `BufferGeometry` |
| `src/explore/storeSigns.ts` (mới) | Biển chữ bằng canvas texture |
| `src/explore/storeLife.ts` (mới) | Ghép khách + nhân viên với `Person`, bong bóng thoại, chuông |
| `src/explore/people.ts` (sửa) | `PeopleMeshes` gắn vào `Object3D` bất kỳ, có `dispose`; `Person` có dáng rộng và phụ kiện |
| `src/explore/interiors.ts` (sửa) | `InteriorScene` dựng phòng từ bản mô tả và sở hữu `StoreLife` |
| `src/explore/main.ts` (sửa) | Gọi `interior.update`, chuông cửa, tham số DEV `?enter=` |
| `AGENTS.md` (mới), `README.md` (sửa) | Lệnh kiểm tra, chụp màn hình; mô tả tính năng |

---

### Task 1: Kiểu `StoreLayout` và kiểm tra hợp lệ

**Files:**
- Create: `src/explore/storeLayout.ts`
- Test: `src/explore/storeLayout.test.ts`

**Interfaces:**
- Consumes: `Point` từ `../engine/worldCoords`.
- Produces:

```ts
export type Face = '+x' | '-x' | '+z' | '-z';
export type FixtureKind =
  | 'counter' | 'register' | 'tobacco' | 'hotCase' | 'steamer' | 'oden' | 'coffee' | 'atm' | 'copier'
  | 'bins' | 'magazines' | 'gondola' | 'openChiller' | 'drinkCooler' | 'beerCooler' | 'iceCream'
  | 'wall' | 'crates' | 'timeClock' | 'mat';
/** Tâm (x, z), bề ngang w theo x, bề sâu d theo z, cao h; y là cao độ đáy (mặc định 0); solid mặc định true. */
export type Fixture = { kind: FixtureKind; x: number; z: number; w: number; d: number; h: number; face?: Face; solid?: boolean; y?: number };
export type Pose = Point & { heading: number };
export type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };
export type Sign = { text: string; x: number; y: number; z: number; width: number; height: number; face: Face; background: string; ink: string };
export type StoreLayout = {
  id: string; brand: 'familymart' | 'seven' | 'kansai' | 'sugi';
  width: number; depth: number; height: number;
  palette: { floor: string; wall: string; ceiling: string; accent: string; secondary: string; counter: string };
  fixtures: Fixture[]; signs: Sign[];
  door: Pose;                                   // ngay trong cửa, nhìn vào phòng
  browse: Pose[];                               // chỗ khách đứng xem hàng, mặt quay vào kệ
  queue: Point[];                               // ô chờ; [0] là người kế tiếp được phục vụ
  registers: { customer: Pose; staff: Pose }[];
  staffDoor: Pose; timeClock: Pose; office: Pose;
  patrol: Pose[]; restock: Pose[];
  maxCustomers: number;
};
export const WALL_MARGIN = 0.18, BODY = 0.34;
export function fixtureRect(f: Fixture): Rect;
export function layoutBounds(layout: StoreLayout): Rect;            // phòng trừ WALL_MARGIN mỗi phía
export function layoutObstacles(layout: StoreLayout): Rect[];       // fixtureRect của mọi fixture có solid !== false
export function clearOf(bounds: Rect, obstacles: Rect[], p: Point, radius?: number): boolean;
export function canStandIn(layout: StoreLayout, p: Point, radius?: number): boolean;   // mặc định BODY
/** Danh sách lỗi bằng lời; rỗng nghĩa là hợp lệ. */
export function validateLayout(layout: StoreLayout, reachable: (a: Point, b: Point) => boolean): string[];
```

`validateLayout` báo lỗi khi: (1) một fixture lòi ra ngoài phòng; (2) hai fixture `solid` chồng nhau quá 0.01 m²; (3) một trong các điểm `door`, `browse`, `queue`, `registers[].customer`, `registers[].staff`, `staffDoor`, `timeClock`, `office`, `patrol`, `restock` không qua `canStandIn`; (4) hai chỗ đứng của khách (`browse`, `queue`, `registers[].customer`) cách nhau dưới 0.6 m; (5) `reachable(door, chỗ khách)` hoặc `reachable(staffDoor, chỗ nhân viên)` sai; (6) `browse.length < maxCustomers + 2`, `queue.length < 3` hoặc không có quầy.

- [ ] **Step 1: Viết test**

Dùng một bản mô tả nhỏ `tiny()` trong file test: phòng 6 × 6 × 3, một `gondola` ở (0, 0) rộng 1 sâu 2, cửa (0, 2.5, 0), 4 điểm `browse`, 3 ô `queue`, 1 quầy, `maxCustomers: 2`, mọi điểm đều đứng được.

```ts
test('a clean layout has no problems', () => assert.deepEqual(validateLayout(tiny(), () => true), []));
test('standing is refused inside fixtures and outside the walls', () => {
  assert.equal(canStandIn(tiny(), { x: 0, z: 0 }), false);
  assert.equal(canStandIn(tiny(), { x: 2.9, z: 0 }), false);
  assert.equal(canStandIn(tiny(), { x: 2, z: 2 }), true);
});
test('non-solid fixtures do not block', () => {
  const layout = tiny(); layout.fixtures[0].solid = false;
  assert.equal(canStandIn(layout, { x: 0, z: 0 }), true);
});
test('each kind of mistake is reported', () => {
  const cases: [string, (l: StoreLayout) => void][] = [
    ['outside', l => { l.fixtures[0].x = 5; }],
    ['overlap', l => { l.fixtures.push({ ...l.fixtures[0] }); }],
    ['stand', l => { l.browse[0] = { x: 0, z: 0, heading: 0 }; }],
    ['apart', l => { l.browse[1] = { ...l.browse[0], x: l.browse[0].x + 0.2 }; }],
    ['few', l => { l.browse.length = 2; }],
  ];
  for (const [name, spoil] of cases) { const l = tiny(); spoil(l); assert.ok(validateLayout(l, () => true).length > 0, name); }
  assert.ok(validateLayout(tiny(), () => false).length > 0, 'unreachable');
});
```

- [ ] **Step 2: Chạy, thấy lỗi.** `node --import tsx --test src/explore/storeLayout.test.ts` → FAIL (chưa có module).
- [ ] **Step 3: Viết `storeLayout.ts`** theo khối Interfaces.
- [ ] **Step 4: Chạy lại** → PASS 4 bài.
- [ ] **Step 5: Commit** `git add src/explore/storeLayout.ts src/explore/storeLayout.test.ts`, thông điệp "Describe a store interior as data that can be checked".

---

### Task 2: Tìm đường trong cửa hàng

**Files:**
- Create: `src/explore/storeNav.ts`
- Test: `src/explore/storeNav.test.ts`

**Interfaces:**
- Consumes: `StoreLayout`, `layoutBounds`, `layoutObstacles`, `clearOf` (Task 1).
- Produces:

```ts
export class StoreNav {
  constructor(layout: StoreLayout, radius?: number, cell?: number);   // mặc định 0.3 và 0.25
  /** Các điểm phải đi qua sau `from`, kết thúc đúng tại `to`; null nếu không tới được. */
  path(from: Point, to: Point): Point[] | null;
  reachable(from: Point, to: Point): boolean;
}
```

Cách làm: A* trên lưới ô `cell`, 8 hướng, không cắt góc; ô trống khi tâm ô qua `clearOf(..., radius)`. Điểm đầu và cuối lệch lưới thì bắt vào ô trống gần nhất trong 0.5 m. Bỏ bớt điểm thẳng hàng; mọi đoạn giữa hai điểm liên tiếp phải trống khi lấy mẫu mỗi 0.1 m.

- [ ] **Step 1: Viết test** (dùng lại `tiny()` — chép hàm vào file test này; thêm một `wall` chia đôi phòng để thử trường hợp không tới được).

```ts
test('a path goes round the shelf and every step is clear', () => {
  const layout = tiny(), nav = new StoreNav(layout);
  const from = { x: -2, z: 0 }, to = { x: 2, z: 0 };
  const path = nav.path(from, to)!;
  assert.deepEqual(path.at(-1), to);
  let last = from, length = 0;
  for (const p of path) {
    for (let t = 0; t <= 1; t += 0.05) assert.ok(canStandIn(layout, { x: last.x + (p.x - last.x) * t, z: last.z + (p.z - last.z) * t }, 0.28));
    length += Math.hypot(p.x - last.x, p.z - last.z); last = p;
  }
  assert.ok(length > 4 && length < 8, `detour length ${length}`);
});
test('a walled-off point is unreachable', () => {
  const layout = tiny();
  layout.fixtures.push({ kind: 'wall', x: 1.5, z: 0, w: 0.16, d: 6, h: 3 });
  const nav = new StoreNav(layout);
  assert.equal(nav.path({ x: -2, z: 0 }, { x: 2.5, z: 0 }), null);
  assert.equal(nav.reachable({ x: -2, z: 0 }, { x: -2, z: 2 }), true);
});
test('a point inside a shelf has no path', () => assert.equal(new StoreNav(tiny()).path({ x: -2, z: 0 }, { x: 0, z: 0 }), null));
```

- [ ] **Step 2: Chạy, thấy lỗi.** `node --import tsx --test src/explore/storeNav.test.ts` → FAIL.
- [ ] **Step 3: Viết `storeNav.ts`.**
- [ ] **Step 4: Chạy lại** → PASS 3 bài.
- [ ] **Step 5: Commit** "Find a way between the shelves of a store".

---

### Task 3: Mặt bằng FamilyMart Furukawachō

**Files:**
- Create: `src/explore/familyMartLayout.ts`
- Test: `src/explore/familyMartLayout.test.ts`

**Interfaces:**
- Consumes: `StoreLayout`, `validateLayout` (Task 1); `StoreNav` (Task 2).
- Produces: `export const FAMILYMART_FURUKAWA: StoreLayout`.

Phòng 18 × 11 × 3.2 (x từ −9 tới 9, z từ −5.5 tới 5.5), `id: 'familymart-furukawa'`, `maxCustomers: 8`. Bảng màu: sàn `#eceeea`, tường `#f5f6f3`, trần `#f7f8f6`, `accent` `#16a34a`, `secondary` `#1a88cf`, quầy `#e9ece8`. Kho là dải x > 6.28. Được xê dịch từng món tối đa 0.5 m nếu `validateLayout` hoặc ảnh chụp đòi hỏi, nhưng giữ đúng vị trí tương đối.

Fixtures (tâm x, z; w × d × h; `face`):

| kind | x | z | w | d | h | ghi chú |
|---|---|---|---|---|---|---|
| counter | −7.2 | 1.25 | 0.8 | 5.5 | 0.96 | `+x` |
| counter | −7.8 | 4.25 | 2.0 | 0.5 | 0.96 | đoạn bẻ góc đóng đầu quầy |
| register ×2 | −7.2 | 0.2 và 2.4 | 0.45 | 0.4 | 0.35 | `y: 0.96`, `solid: false`, `+x` |
| oden | −7.2 | 1.3 | 0.5 | 0.6 | 0.3 | `y: 0.96`, `solid: false` |
| hotCase | −7.2 | 3.4 | 0.6 | 0.8 | 0.7 | `y: 0.96`, `solid: false` |
| steamer | −7.2 | −0.9 | 0.5 | 0.5 | 0.6 | `y: 0.96`, `solid: false` |
| tobacco | −8.9 | 1.25 | 0.2 | 4.0 | 1.0 | `y: 1.2`, `solid: false`, `+x` |
| coffee | −8.35 | −4.1 | 0.9 | 1.2 | 1.5 | `+x` |
| drinkCooler ×7 | −6.8, −5.2, −3.6, −2.0, −0.4, 1.2, 2.8 | −5.15 | 1.6 | 0.7 | 2.15 | `+z` |
| beerCooler | 4.85 | −5.15 | 2.5 | 0.7 | 2.15 | `+z` |
| gondola ×3 | −2.6, 0.2, 3.0 | −1.3 | 0.9 | 4.6 | 1.5 | hai mặt |
| openChiller ×4 | 5.75 | −3.9, −2.5, −1.1, 0.3 | 0.7 | 1.4 | 1.9 | `-x` |
| iceCream | 5.6 | 4.0 | 0.9 | 1.6 | 0.9 | `-x` |
| bins | −5.2 | 5.1 | 1.5 | 0.6 | 0.9 | `-z` |
| copier | −0.9 | 5.05 | 0.9 | 0.7 | 1.1 | `-z` |
| atm | 0.2 | 5.05 | 0.8 | 0.7 | 1.6 | `-z` |
| magazines | 2.7 | 5.15 | 3.6 | 0.5 | 1.5 | `-z` |
| wall | 6.2 | −2.05 | 0.16 | 6.9 | 3.2 | vách kho, phía sau |
| wall | 6.2 | 4.05 | 0.16 | 2.9 | 3.2 | vách kho, phía trước; cửa kho là khe z 1.4–2.6 |
| crates | 8.4 | −3.5 | 1.0 | 3.0 | 1.2 | trong kho |
| crates | 8.4 | 4.4 | 1.0 | 1.6 | 0.9 | trong kho |
| crates | 7.0 | −4.9 | 1.2 | 0.8 | 1.8 | kệ kho |
| timeClock | 8.9 | 2.0 | 0.1 | 0.4 | 0.4 | `y: 1.3`, `solid: false`, `-x` |
| mat | −2.9 | 4.8 | 2.2 | 1.1 | 0.01 | `solid: false` |

Các điểm (x, z, heading; E = π/2, W = −π/2, N = 0, S = π):

- `door` (−2.9, 4.9, N). `staffDoor` (5.6, 2.0, E). `timeClock` (8.2, 2.0, E). `office` (7.4, −0.5, N).
- `registers`: khách (−6.3, 0.2, W) + nhân viên (−8.2, 0.2, E); khách (−6.3, 2.4, W) + nhân viên (−8.2, 2.4, E).
- `queue`: x = −5.3; z = −1.4, −2.15, −2.9, −3.65.
- `browse` (28 điểm): kệ 1 phía tây x −3.6 (E) z −2.8, −1.3, 0.2; phía đông x −1.6 (W) z −2.0, −0.5. Kệ 2 tây x −0.8 (E) z −2.8, 0.2; đông x 1.2 (W) z −1.3. Kệ 3 tây x 2.0 (E) z −2.0, −0.5; đông x 3.95 (W) z −2.8, 0.2. Tủ mát x 4.9 (E) z −3.9, −2.5, −1.1, 0.3. Tủ đồ uống z −4.25 (N) x −3.6, −2.0, −0.4, 1.2, 2.8. Tủ bia (4.2, −4.25, N). Tạp chí (1.8, 4.4, S), (3.4, 4.4, S). ATM (0.2, 4.2, S). Photocopy (−0.9, 4.2, S). Tủ kem (4.7, 4.0, E). Cà phê (−7.4, −4.1, W).
- `patrol`: (−4.4, 2.6, W), (−1.2, 2.0, N), (1.9, 2.2, N), (4.4, 2.0, E), (−1.2, −4.25, N).
- `restock`: (−1.6, 0.6, W), (2.0, 0.6, E), (−0.8, −1.3, E).

`signs` (đặt cách mặt fixture 0.05 m về phía `face`, sát mép trên; chữ trắng trên nền màu trừ khi ghi khác): dải "FamilyMart" chữ `#1479c9` nền trắng trên tường sau quầy; "たばこ 1–120" trên tủ thuốc lá; "ファミチキ" trên tủ nóng; "おでん" ở nồi oden; "20歳以上ですか？ ［はい］" trên mỗi máy tính tiền, quay về phía khách; "ATM"; "コピー"; "Staff only" cạnh cửa kho; "お酒 · 20歳未満の方には販売しません" trên tủ bia; "ドリンク" trên dãy tủ đồ uống; "おにぎり・お弁当" trên tủ mát; "アイス" ở tủ kem; "お菓子", "カップ麺", "日用品" treo trên ba kệ ở độ cao 2.3.

- [ ] **Step 1: Viết test**

```ts
const nav = new StoreNav(FAMILYMART_FURUKAWA);
test('the FamilyMart layout is valid and everything can be walked to', () =>
  assert.deepEqual(validateLayout(FAMILYMART_FURUKAWA, (a, b) => nav.reachable(a, b)), []));
test('it has what a FamilyMart has', () => {
  const count = (kind: string) => FAMILYMART_FURUKAWA.fixtures.filter(f => f.kind === kind).length;
  for (const kind of ['hotCase', 'steamer', 'oden', 'coffee', 'atm', 'copier', 'bins', 'magazines', 'tobacco', 'beerCooler', 'iceCream', 'timeClock'])
    assert.equal(count(kind) >= 1, true, kind);
  assert.equal(count('register'), 2); assert.equal(count('gondola'), 3);
  assert.equal(count('drinkCooler'), 7); assert.equal(count('openChiller'), 4);
  assert.equal(FAMILYMART_FURUKAWA.maxCustomers, 8);
  assert.ok(FAMILYMART_FURUKAWA.signs.some(s => s.text.includes('20歳以上')));
});
test('customers cannot be sent into the back room', () => {
  const { browse, queue } = FAMILYMART_FURUKAWA;
  assert.ok([...browse, ...queue].every(p => p.x < 6.1));
});
```

- [ ] **Step 2: Chạy, thấy lỗi.** `node --import tsx --test src/explore/familyMartLayout.test.ts` → FAIL.
- [ ] **Step 3: Viết `familyMartLayout.ts`** từ các bảng trên.
- [ ] **Step 4: Chạy lại** → PASS 3 bài. Nếu `validateLayout` báo lỗi, xê dịch theo quy tắc ở đầu task chứ không nới test.
- [ ] **Step 5: Commit** "Lay out the Furukawachō FamilyMart as it is inside".

---

### Task 4: Khách

**Files:**
- Create: `src/explore/storeCrowd.ts`
- Test: `src/explore/storeCrowd.test.ts`

**Interfaces:**
- Consumes: `StoreLayout`, `canStandIn` (Task 1); `StoreNav` (Task 2); `turn` từ `./people`; `seededRandom` từ `./surfaces`.
- Produces:

```ts
export type CustomerKind = 'office' | 'student' | 'granny' | 'worker' | 'parent' | 'tipsy';
export type CustomerState = 'entering' | 'browsing' | 'queueing' | 'paying' | 'leaving';
export type Customer = {
  id: number; kind: CustomerKind; seed: number;      // seed: số nguyên 0–129 để chọn dáng người
  x: number; z: number; heading: number; speed: number;   // speed: m/s đang đi, 0 khi đứng
  state: CustomerState; shown: Point;                // shown: vị trí vẽ sau khi né người
};
export type CrowdEvent = { type: 'entered' | 'paid' | 'left'; customer: Customer };
export const WALK_SPEED: Record<CustomerKind, number>;   // office 1.5, student 1.6, granny 0.8, worker 1.4, parent 1.2, tipsy 0.9
export function arrivalsPerMinute(hour: number): number;  // giờ 8, 12, 17, 18 → 6; giờ khác trong 7–21 → 3; còn lại → 1
export class StoreCrowd {
  hour: number;                                       // mặc định 10; giai đoạn 2 nối với đồng hồ
  readonly customers: Customer[];
  constructor(layout: StoreLayout, nav: StoreNav, random: () => number, max?: number);   // max mặc định layout.maxCustomers
  seed(count: number): void;                          // đặt sẵn `count` khách đang xem hàng
  update(dt: number, player: Point | null, staffed: (register: number) => boolean): CrowdEvent[];
}
```

Quy tắc:
- `update` tự chia `dt` thành các bước không quá 0.1 s.
- Khách tới: cộng dồn `arrivalsPerMinute(hour) / 60 * dt`; đủ 1 thì sinh một khách tại `door` nếu chưa đủ `max` và không có khách nào cách cửa dưới 0.8 m. Tỉ lệ kiểu: office 30, student 20, granny 15, worker 15, parent 15, tipsy 5.
- Mỗi khách xem 1–3 kệ, mỗi kệ đứng 3–7 s, quay mặt theo `heading` của điểm. Mỗi điểm `browse` chỉ một khách giữ.
- Xem xong thì giữ ô `queue` trống có chỉ số nhỏ nhất; hết ô thì xem thêm một kệ. Hàng dồn lên khi ô phía trước trống.
- Khách ở ô 0 đi tới `registers[i].customer` của quầy có `staffed(i)` đúng, chưa ai dùng, chỉ số nhỏ nhất; trả tiền 3–5 s → sự kiện `paid` → đi ra `door` → sự kiện `left` và bị gỡ.
- Di chuyển theo `nav.path` với `WALK_SPEED`; `heading` xoay theo hướng đi bằng `turn(…, 10, dt)`.
- `shown`: khi cô ấy hoặc một khách khác ở trong 0.9 m, lệch sang trái hướng đi tối đa 0.28 m, chỉ khi điểm lệch qua `canStandIn`; nếu không thì bằng (x, z).

- [ ] **Step 1: Viết test.** Dùng `FAMILYMART_FURUKAWA`, `seededRandom(7)` và một hàm trợ giúp `run(crowd, seconds, dt, player, staffed)` gom mọi sự kiện, sau mỗi bước khẳng định `customers.length <= max` và mọi `shown` qua `canStandIn(layout, shown, 0.25)`.

```ts
test('customers come in, pay and leave, never through a shelf', () => {
  const events = run(crowd(), 300, 0.05, null, () => true);
  const count = (t: string) => events.filter(e => e.type === t).length;
  assert.ok(count('entered') >= 12, `entered ${count('entered')}`);
  assert.ok(count('paid') >= 8 && count('left') >= 8);
});
test('each customer goes through the states in order', () => { /* ghi lại chuỗi state của từng id trong 300 s; mỗi chuỗi đã rời đi khớp /^(entering)?(browsing)+(queueing)+(paying)(leaving)$/ sau khi gộp các state lặp */ });
test('nobody pays while no register is staffed, and the shop does not overfill', () => {
  const c = crowd(); const events = run(c, 180, 0.05, null, () => false);
  assert.equal(events.filter(e => e.type === 'paid').length, 0);
  assert.ok(c.customers.length <= 8);
});
test('seeding fills the shop with people already browsing', () => {
  const c = crowd(); c.seed(5);
  assert.equal(c.customers.length, 5);
  assert.ok(c.customers.every(p => p.state === 'browsing'));
});
// Review Focus 1
for (const [name, spot] of [['the door', L.door], ['the head of the queue', L.queue[0]], ['the till', L.registers[0].customer]] as const)
  test(`customers still get served while she stands on ${name}`, () => {
    const events = run(crowd(), 300, 0.05, spot, () => true);
    assert.ok(events.filter(e => e.type === 'left').length >= 8);
  });
// Review Focus 2
test('a five-second step neither overfills the shop nor moves anyone through a shelf', () => {
  const events = run(crowd(), 600, 5, null, () => true);
  assert.ok(events.filter(e => e.type === 'left').length >= 16);
});
test('the rush hours bring twice the customers of a quiet hour', () => {
  assert.equal(arrivalsPerMinute(12), 6); assert.equal(arrivalsPerMinute(10), 3); assert.equal(arrivalsPerMinute(3), 1);
});
```

- [ ] **Step 2: Chạy, thấy lỗi.** `node --import tsx --test src/explore/storeCrowd.test.ts` → FAIL.
- [ ] **Step 3: Viết `storeCrowd.ts`** theo Interfaces và Quy tắc.
- [ ] **Step 4: Chạy lại** → PASS 9 bài.
- [ ] **Step 5: Commit** "Send customers in to browse, queue, pay and leave".

---

### Task 5: Đồng nghiệp và quản lý

**Files:**
- Create: `src/explore/storeStaff.ts`
- Test: `src/explore/storeStaff.test.ts`

**Interfaces:**
- Consumes: `StoreLayout`, `canStandIn` (Task 1); `StoreNav` (Task 2); `turn` từ `./people`.
- Produces:

```ts
export type StaffState = 'post' | 'walking' | 'working' | 'backroom';
export type StaffMember = { role: 'clerk' | 'manager'; x: number; z: number; heading: number; speed: number; state: StaffState };
export class StoreStaff {
  readonly clerk: StaffMember; readonly manager: StaffMember;
  constructor(layout: StoreLayout, nav: StoreNav, random: () => number);
  staffed(register: number): boolean;            // chỉ đúng với quầy 0 khi đồng nghiệp đang ở state 'post'
  update(dt: number, waiting: number): void;     // waiting: số khách đang xếp hàng hoặc trả tiền
}
```

Quy tắc:
- Đồng nghiệp bắt đầu ở `registers[0].staff`, state `post`. Chỉ khi `waiting === 0` suốt 12 s mới đi tới một điểm `restock` (1.6 m/s), `working` 6 s, rồi về quầy. Đang đi hoặc đang xếp hàng mà `waiting > 0` thì quay về quầy ngay.
- Quản lý bắt đầu ở `office`, state `backroom`. Lặp: đi (1.2 m/s) tới điểm `patrol` kế tiếp, `working` 4–7 s quay mặt theo điểm; sau mỗi 3 điểm thì về `office` 10 s.
- `update` tự chia `dt` thành các bước không quá 0.1 s.

- [ ] **Step 1: Viết test**

```ts
test('the clerk stays at the till while anyone is waiting', () => {
  const s = staff(); for (let t = 0; t < 120; t += 0.05) { s.update(0.05, 2); assert.equal(s.staffed(0), true); }
  assert.equal(s.staffed(1), false);
});
test('with nobody waiting the clerk goes to restock a shelf', () => {
  const s = staff(); const seen = new Set<string>();
  for (let t = 0; t < 60; t += 0.05) { s.update(0.05, 0); seen.add(s.clerk.state); }
  assert.ok(seen.has('working'));
});
// Review Focus 3
test('a customer arriving while the clerk restocks is served within 15 seconds', () => {
  const s = staff(); let t = 0;
  while (s.clerk.state !== 'working' && t < 60) { s.update(0.05, 0); t += 0.05; }
  assert.equal(s.clerk.state, 'working');
  let waited = 0; while (!s.staffed(0) && waited < 30) { s.update(0.05, 1); waited += 0.05; }
  assert.ok(waited < 15, `waited ${waited}`);
});
test('the manager inspects every stop, returns to the office, and never walks through anything', () => {
  const s = staff(); const visited = new Set<number>(); let office = false;
  for (let t = 0; t < 240; t += 0.05) {
    s.update(0.05, 1);
    for (const m of [s.clerk, s.manager]) assert.ok(canStandIn(L, m, 0.25));
    if (s.manager.state === 'working') L.patrol.forEach((p, i) => { if (Math.hypot(p.x - s.manager.x, p.z - s.manager.z) < 0.2) visited.add(i); });
    office ||= t > 30 && s.manager.state === 'backroom';
  }
  assert.equal(visited.size, L.patrol.length); assert.equal(office, true);
});
```

- [ ] **Step 2: Chạy, thấy lỗi.** `node --import tsx --test src/explore/storeStaff.test.ts` → FAIL.
- [ ] **Step 3: Viết `storeStaff.ts`.**
- [ ] **Step 4: Chạy lại** → PASS 4 bài.
- [ ] **Step 5: Commit** "Put a clerk on the till and a manager on his rounds".

---

### Task 6: Dựng phòng từ bản mô tả

**Files:**
- Create: `src/explore/storeFixtures.ts`, `src/explore/storeSigns.ts`, `AGENTS.md`
- Modify: `src/explore/interiors.ts` (kiểu `BuildingEntrance`, `ActiveInterior`, `buildEntrances`, `canStandInside`, `InteriorScene.enter` và `clearMesh`), `src/explore/main.ts` (khối `import.meta.env.DEV`)
- Test: `src/explore/storeRoom.test.ts`

**Interfaces:**
- Consumes: Task 1 và 3; `Solid` từ `./solid`.
- Produces:

```ts
// storeFixtures.ts — không dùng canvas
export function buildRoom(layout: StoreLayout): THREE.BufferGeometry;   // sàn, trần, tường có dải accent + secondary, cửa kính, mọi fixture, hàng hóa là các hộp màu
// storeSigns.ts
export function makeSigns(layout: StoreLayout): THREE.Group | null;     // null khi không có `document`
export function disposeSigns(group: THREE.Group): void;                 // gỡ texture, material, geometry
// interiors.ts
export type BuildingEntrance = { /* như cũ */ layout?: StoreLayout };
export type ActiveInterior = { /* như cũ */ layout?: StoreLayout };
```

Thay đổi trong `interiors.ts`:
- `buildEntrances()`: entrance `familymart-work` có `layout: FAMILYMART_FURUKAWA`.
- `InteriorScene.enter`: khi `entrance.layout` có mặt, dựng `buildRoom` + `makeSigns` thay cho nhánh `else` cũ; `bounds = layoutBounds`, `obstacles = layoutObstacles`, `spawn` và `facing` lấy từ `layout.door`; `spots`: `exit` tại cửa (bán kính 1.35, nhãn "Ra ngoài phố"), `shop` tại `registers[0].customer` (bán kính 1.6, nhãn `Mua sắm tại ${entrance.name}`); hai vòng đánh dấu `addMarker` ở hai điểm đó; đèn đặt ở giữa phòng, tầm phủ đủ cả phòng.
- `canStandInside` gọi `clearOf` (bỏ phần lặp).
- `clearMesh` gọi `disposeSigns` cho nhóm biển.

Mỗi `FixtureKind` phải nhìn ra được là món gì từ camera cách 3 m: quầy có mặt quầy màu `accent`; tủ đồ uống và tủ bia có cửa kính, các tầng chai màu; tủ mát mở có 4 tầng hàng; kệ có 4 tầng hàng hai mặt; tủ nóng có kính và đèn vàng; máy cà phê, ATM, máy photocopy có màn hình; tủ thuốc lá là lưới ô nhỏ; kệ tạp chí nghiêng; thùng rác 3 ngăn; vách kho có khung cửa; trần có các dải đèn tuýp sáng.

Trong `main.ts`, khối `import.meta.env.DEV`: đọc `?enter=<id>&at=<x>,<z>,<heading>`; sau khung hình đầu tiên gọi `enterInterior` cho entrance đó rồi đặt `point` và `player.heading`, `input.yaw` theo `at` nếu có.

`AGENTS.md` ghi: `npm ci`; `npm test`; `npm run build`; chạy một file test bằng `node --import tsx --test <file>`; test mới phải nằm đúng `src/<thư mục>/*.test.ts`; cách chụp màn hình bên dưới.

- [ ] **Step 1: Viết test** `src/explore/storeRoom.test.ts`

```ts
test('the room geometry is coloured, fits the room and is not wasteful', () => {
  const g = buildRoom(FAMILYMART_FURUKAWA); g.computeBoundingBox();
  assert.ok(g.getAttribute('color')); 
  assert.ok(g.boundingBox!.max.x <= 9.3 && g.boundingBox!.min.x >= -9.3 && g.boundingBox!.max.z <= 5.8 && g.boundingBox!.max.y <= 3.5);
  assert.ok(g.getAttribute('position').count / 3 < 60000);
});
test('signs are skipped where there is no canvas', () => assert.equal(makeSigns(FAMILYMART_FURUKAWA), null));
test('the work FamilyMart opens on its own layout with a till to shop at', () => {
  const interior = new InteriorScene(new THREE.Scene());
  const fm = buildEntrances().find(e => e.id === 'familymart-work')!;
  const room = interior.enter(fm);
  assert.equal(room.layout, FAMILYMART_FURUKAWA);
  assert.deepEqual(room.spawn, { x: -2.9, z: 4.9 });
  assert.equal(canStandInside(room, { x: -2.6, z: -1.3 }), false);   // giữa kệ 1
  assert.equal(nearestInteriorSpot(room, FAMILYMART_FURUKAWA.registers[0].customer)?.id, 'shop');
  assert.equal(nearestInteriorSpot(room, room.spawn)?.id, 'exit');
});
// Review Focus 5
test('the other places still open on the old room', () => {
  const interior = new InteriorScene(new THREE.Scene());
  for (const e of buildEntrances().filter(e => e.id !== 'familymart-work')) {
    const room = interior.enter(e);
    assert.equal(room.layout, undefined, e.id);
    assert.equal(canStandInside(room, room.spawn), true, e.id);
    assert.ok(room.spots.some(s => s.id === 'exit'), e.id);
    assert.equal(room.spots.some(s => s.id === 'shop'), e.kind !== 'home', e.id);
  }
});
```

Nếu `spawn` bị xê dịch ở Task 3, sửa giá trị mong đợi theo `FAMILYMART_FURUKAWA.door`.

- [ ] **Step 2: Chạy, thấy lỗi.** `node --import tsx --test src/explore/storeRoom.test.ts` → FAIL.
- [ ] **Step 3: Viết `storeFixtures.ts`, `storeSigns.ts`; sửa `interiors.ts`.**
- [ ] **Step 4: Chạy** `npm test` → mọi bài qua, kể cả `home and stores are enterable…` trong `gtaGameplay.test.ts`.
- [ ] **Step 5: Thêm tham số DEV `?enter=` và viết `AGENTS.md`.**
- [ ] **Step 6: Chụp và xem ảnh.**

```sh
npx vite --port 5199 --strictPort &
google-chrome --headless=new --no-sandbox --use-angle=swiftshader --enable-unsafe-swiftshader \
  --window-size=1280,720 --virtual-time-budget=15000 --screenshot=/tmp/fm-door.png \
  "http://localhost:5199/?quality=low&enter=familymart-work"
```

Chụp thêm ba góc bằng `&at=`: trước quầy `-5,1.5,-1.57`; giữa lối kệ nhìn về tủ đồ uống `-1,2.5,0`; trong kho `7.6,2,0`. Mở từng ảnh và đối chiếu danh sách "nhìn ra được là món gì"; sửa cho tới khi nhận ra đủ. Tắt vite khi xong.

- [ ] **Step 7:** `npm run build` → sạch. **Commit** "Build the work FamilyMart's interior from its layout".

---

### Task 7: Người trong cửa hàng

**Files:**
- Create: `src/explore/storeLife.ts`
- Modify: `src/explore/people.ts` (`Person` constructor, `PeopleMeshes`), `src/explore/interiors.ts` (`InteriorScene`), `src/explore/main.ts` (tạo `InteriorScene`, nhánh trong nhà của vòng lặp, `walkInfo`), `README.md`
- Test: `src/explore/storeLife.test.ts`

**Interfaces:**
- Consumes: Task 1–6; `Person`, `PeopleMeshes` từ `./people`; `caption` từ `./home`; `SoundManager` từ `../audio/soundManager`.
- Produces:

```ts
// people.ts
class Person {
  /** look[5] === 'broad' cho dáng vai rộng; thiếu thì như cũ. */
  constructor(index: number, player?: boolean, look?: string[]);
  /** Thêm một khối vào thân trên, tọa độ theo thân người. */
  accessory(color: string, at: [number, number, number], size: [number, number, number], shape?: 'box' | 'round'): void;
}
class PeopleMeshes {
  constructor(parent: THREE.Object3D, capacity: number);   // trước đây là THREE.Scene
  dispose(): void;                                          // gỡ khỏi parent, giải phóng geometry và material
}
// storeLife.ts
export type StoreLifeOptions = { software?: boolean; chime?: () => void; random?: () => number };
export class StoreLife {
  readonly crowd: StoreCrowd; readonly staff: StoreStaff;
  constructor(root: THREE.Object3D, layout: StoreLayout, options?: StoreLifeOptions);
  update(player: Point, elapsed: number, dt: number): void;
  dispose(): void;
}
// interiors.ts
class InteriorScene {
  life: StoreLife | null;
  constructor(scene: THREE.Scene, options?: StoreLifeOptions);
  update(player: Point, elapsed: number, dt: number): void;   // không làm gì khi phòng không có layout
}
```

Quy tắc của `StoreLife`:
- Số khách tối đa: `layout.maxCustomers`, hoặc một nửa (làm tròn lên) khi `software`. Lúc tạo gọi `crowd.seed(nửa số tối đa)`.
- `PeopleMeshes(root, tối đa + 2)`; mỗi `Customer` một `Person(customer.seed, false, look)` tạo khi `entered` (và khi `seed`), bỏ khi `left`. Mỗi khung hình: `person.heading`, `person.pose(shown, speed, elapsed + id, dt)`.
- Bộ đồ `[áo, quần, giày, '', tóc, dáng?]` theo kiểu khách, mỗi kiểu hai bộ chọn theo `seed`: office com-lê sẫm (`broad` một bộ); student đồng phục xanh navy (`broad` một bộ); granny áo len tím hoặc hồng, tóc bạc; worker đồ bảo hộ be, mũ vàng bằng `accessory`, `broad`; parent áo sáng màu; tipsy com-lê xám, cà vạt đỏ lệch bằng `accessory`, `broad`.
- Đồng nghiệp: áo `#13535b`, quần `#1b1b1e`, giày `#e6dfd0`, huy hiệu ngực ba vạch xanh lá, trắng, xanh dương bằng `accessory`. Quản lý: sơ mi `#f1f0ea`, quần `#2b2d33`, `broad`, cà vạt `#27324a` và thẻ tên trắng bằng `accessory`.
- Khi có `entered`: gọi `chime` (không quá một lần mỗi 8 s) và hiện bong bóng "いらっしゃいませ！" trên đầu đồng nghiệp 2 s. Khi có `paid`: bong bóng "ありがとうございました！" 2 s. Bong bóng dùng `caption`, cao 2.1 m; bỏ qua khi không có `document`.
- `dispose` gỡ mọi thứ nó đã thêm vào `root`.

`InteriorScene`: `enter` tạo `StoreLife` khi phòng có layout; `leave` và `clearMesh` gọi `life.dispose()`.

`main.ts`: `new InteriorScene(scene, { software, chime: () => sound.chime() })` với `const sound = new SoundManager()`; trong nhánh trong nhà của vòng lặp gọi `interior.update(point, elapsed, dt)` trước `renderer.render`; `walkInfo()` thêm `customers: interior.life?.crowd.customers.length ?? 0`. `new PeopleMeshes(scene, …)` ngoài đường không đổi.

`README.md`: thêm một gạch đầu dòng trong "Explore on foot" mô tả FamilyMart Furukawachō có khách, đồng nghiệp và quản lý.

- [ ] **Step 1: Viết test**

```ts
test('a look can be broad-shouldered and carry accessories', () => {
  const slim = new Person(3, false, ['#111', '#222', '#333', '', '#444']);
  const broad = new Person(3, false, ['#111', '#222', '#333', '', '#444', 'broad']);
  const before = broad.parts.length;
  broad.accessory('#f00', [0, 1.2, -0.1], [0.03, 0.2, 0.01]);
  assert.equal(broad.parts.length, before + 1);
  const hips = (p: Person) => p.parts[0].object.scale.x;
  assert.ok(hips(broad) > hips(slim));
});
test('the shop fills with people who move, and stays within its limit', () => {
  const root = new THREE.Group();
  const life = new StoreLife(root, FAMILYMART_FURUKAWA, { random: seededRandom(3) });
  assert.equal(life.crowd.customers.length, 4);
  let rang = 0; const ringing = new StoreLife(new THREE.Group(), FAMILYMART_FURUKAWA, { random: seededRandom(3), chime: () => rang++ });
  for (let t = 0; t < 120; t += 0.05) { life.update(FAMILYMART_FURUKAWA.door, t, 0.05); ringing.update(FAMILYMART_FURUKAWA.door, t, 0.05); }
  assert.ok(life.crowd.customers.length <= 8);
  assert.ok(rang >= 3 && rang <= 16, `chimes ${rang}`);   // có chuông, nhưng không dày hơn 8 s một lần
});
test('a software renderer gets half the customers', () => {
  const life = new StoreLife(new THREE.Group(), FAMILYMART_FURUKAWA, { software: true, random: seededRandom(3) });
  for (let t = 0; t < 180; t += 0.05) { life.update(FAMILYMART_FURUKAWA.door, t, 0.05); assert.ok(life.crowd.customers.length <= 4); }
});
// Review Focus 4
test('going in and out leaves nothing behind', () => {
  const scene = new THREE.Scene(), interior = new InteriorScene(scene);
  const fm = buildEntrances().find(e => e.id === 'familymart-work')!;
  const baseline = interior.root.children.length;
  for (let i = 0; i < 5; i++) {
    interior.enter(fm);
    for (let t = 0; t < 20; t += 0.05) interior.update({ x: 0, z: 3 }, t, 0.05);
    assert.ok(interior.life);
    if (i % 2) interior.enter(buildEntrances()[0]); // vào thẳng nơi khác mà không leave
    interior.leave();
    assert.equal(interior.life, null);
    assert.equal(interior.root.children.length, baseline);
  }
});
```

- [ ] **Step 2: Chạy, thấy lỗi.** `node --import tsx --test src/explore/storeLife.test.ts` → FAIL.
- [ ] **Step 3: Sửa `people.ts`; viết `storeLife.ts`; nối vào `InteriorScene`.**
- [ ] **Step 4: Chạy** `npm test` → mọi bài qua (các bài về hàng xóm và người đi đường không đổi kết quả).
- [ ] **Step 5: Nối vào `main.ts`; sửa `README.md`.**
- [ ] **Step 6: Chụp và xem ảnh** bằng lệnh ở Task 6 với `--virtual-time-budget=40000`, ba góc: cửa, trước quầy, giữa lối kệ. Phải thấy: khách ở kệ và trong hàng chờ, đồng nghiệp sau quầy mặc áo xanh cổ vịt, quản lý sơ mi trắng cà vạt; không ai lún vào kệ. Chụp thêm ngoài đường (`?quality=low`) và trong 7-Eleven (`&enter=seven-eleven`) để chắc hai nơi đó không đổi.
- [ ] **Step 7:** `npm run build` → sạch. **Commit** "Fill the work FamilyMart with customers, a clerk and the manager".

---

## Xong giai đoạn 1 khi (spec mục 5.4)

- Vào FamilyMart Furukawachō thấy đủ các món ở spec 5.2, không còn là căn phòng chung.
- Khách liên tục vào, xem hàng, xếp hàng, trả tiền, ra; không ai đi xuyên kệ hay kẹt.
- Có đồng nghiệp đứng quầy và quản lý đi tuần.
- Mua đồ vẫn hoạt động. Các cửa hàng khác chưa đổi.
- `npm test` và `npm run build` sạch; tác giả đã chơi thử.
