import { district } from './district';
import type { ShopItem, WalletState } from './interiors';

const help = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.3 9a2.7 2.7 0 0 1 5.4 0c0 2-2.7 2.5-2.7 4.5M12 17h.01" stroke-linecap="round"/></svg>';
const reset = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4.5 7v5h5M4.7 12A7.3 7.3 0 1 1 7 17.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const cycle = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="5.5" cy="16" r="3.7"/><circle cx="18.5" cy="16" r="3.7"/><path d="M5.5 16 9 8.5h6.2l3.3 7.5M8 8.5h2.6M12.3 16 15.2 8.5M14 6h3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const chart = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="m3.5 6.5 5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2Zm5.5-2v13m6-11v13" stroke-linejoin="round"/></svg>';
const pin = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M19 10c0 5-7 10-7 10S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.3"/></svg>';

export function makeHud(app: HTMLElement) {
  app.innerHTML = `
    <div class="walk-vignette" aria-hidden="true"></div>
    <header class="walk-header">
      <div class="walk-title">
        <p class="walk-kicker"><span></span>${district.city.toUpperCase()} / JAPAN</p>
        <h1>${district.name}</h1>
        <p class="walk-jp" lang="ja">${district.japanese}</p>
      </div>
      <div class="walk-actions">
        <span class="walk-wallet" id="walk-wallet" title="Tiền mặt và túi đồ">¥5,000 · 0 món</span>
        <span class="walk-bike-state" id="walk-bike-state"></span>
        <button id="walk-bike" type="button" title="Lấy xe đạp ra đi (E)" aria-label="Lấy xe đạp ra đi hoặc cất xe" aria-pressed="false">${cycle}</button>
        <button id="walk-map-open" type="button" title="Bản đồ và chỉ đường (M)" aria-label="Mở bản đồ và chỉ đường">${chart}</button>
        <button id="walk-reset" type="button" title="Về điểm xuất phát (R)" aria-label="Về điểm xuất phát">${reset}</button>
        <button id="walk-help" type="button" title="Cách điều khiển" aria-label="Cách điều khiển">${help}</button>
      </div>
    </header>
    <div class="walk-location">
      <button class="walk-map" id="walk-map-mini" type="button" title="Mở bản đồ (M)"><canvas id="walk-minimap" width="336" height="336" aria-label="Bản đồ khu vực, hướng bắc phía trên"></canvas><b aria-hidden="true">N</b></button>
      <div class="walk-place">
        <p>${pin}<span>Vị trí hiện tại</span></p>
        <div id="walk-coordinates"></div>
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap</a>
      </div>
    </div>
    <div class="walk-guide" id="walk-guide" role="status" hidden><b></b><p><strong></strong><span></span></p></div>
    <button class="walk-prompt" id="walk-prompt" type="button" hidden><kbd>F</kbd><span></span></button>
    <div class="walk-toast" id="walk-toast" role="status" hidden></div>
    <div class="walk-keys" aria-hidden="true">
      <span><kbd>W A S D</kbd> Đi / Lái xe</span><span><kbd>Space</kbd> Nhảy / Phanh</span><span><kbd>F</kbd> Vào nhà · Mua sắm · Lấy xe · Trả lời "!"</span><span><kbd>E</kbd> Xe đạp</span><span><kbd>M</kbd> Bản đồ</span>
    </div>
    <div class="walk-joystick" id="walk-joystick" aria-label="Cần điều khiển di chuyển" hidden><span></span></div>
    <button class="walk-jump" type="button" id="walk-jump" hidden>Nhảy</button>
    <button class="walk-sprint" type="button" id="walk-sprint" hidden>Chạy</button>
    <div class="walk-loading" id="walk-loading" role="status">Đang dựng đường phố…</div>
    <dialog class="walk-dialog" aria-labelledby="walk-dialog-title">
      <form method="dialog">
        <button class="walk-close" aria-label="Đóng" value="close">×</button>
        <h2 id="walk-dialog-title">Cách điều khiển</h2>
        <dl class="walk-desktop-help">
          <div><dt>Đi bộ / Lái xe</dt><dd>W A S D hoặc phím mũi tên</dd></div>
          <div><dt>Chạy / đạp nhanh</dt><dd>Giữ Shift</dd></div>
          <div><dt>Nhảy / Phanh tay (ô tô)</dt><dd>Space</dd></div>
          <div><dt>Vào nhà, cửa hàng, mua sắm, lấy/xuống xe trên đường</dt><dd>F</dd></div>
          <div><dt>Lấy xe đạp riêng ra đi / cất xe</dt><dd>E</dd></div>
          <div><dt>Bản đồ, chọn điểm đến</dt><dd>M, rồi bấm vào nơi muốn đến</dd></div>
          <div><dt>Xoay camera</dt><dd>Kéo chuột trên màn hình</dd></div>
          <div><dt>Về điểm xuất phát</dt><dd>R</dd></div>
          <div><dt>Ca làm ở FamilyMart</dt><dd>09:00–15:00; 08:30 điện thoại báo, bấm thẻ ở máy chấm công trong kho</dd></div>
          <div><dt>Ai đó hiện dấu "!"</dt><dd>Tới gần rồi bấm F: chọn làm đúng hay làm bậy</dd></div>
          <div><dt>Thanh Uất ức</dt><dd>Làm bậy cho nhẹ người; tới 100 thì bấm "Xả hết!"</dd></div>
          <div><dt>Sao truy nã</dt><dd>Quản lý mắng rồi đuổi; khuất mắt 20 giây thì mất một sao</dd></div>
          <div><dt>Ngủ sang ngày mới</dt><dd>Tới giường ở Nhà mình</dd></div>
        </dl>
        <dl class="walk-touch-help">
          <div><dt>Đi bộ / Lái xe</dt><dd>Kéo cần ở góc trái</dd></div>
          <div><dt>Chạy / đạp nhanh</dt><dd>Giữ nút Chạy</dd></div>
          <div><dt>Vào nhà / Lấy xe / Mua sắm</dt><dd>Chạm thanh gợi ý phía dưới</dd></div>
          <div><dt>Lấy xe đạp ra đi / cất xe</dt><dd>Nút xe đạp ở góc trên</dd></div>
          <div><dt>Bản đồ, chọn điểm đến</dt><dd>Chạm bản đồ nhỏ, rồi chạm nơi muốn đến</dd></div>
          <div><dt>Xoay camera</dt><dd>Vuốt trên màn hình</dd></div>
          <div><dt>Ca làm ở FamilyMart</dt><dd>09:00–15:00; 08:30 điện thoại báo, bấm thẻ ở máy chấm công trong kho</dd></div>
          <div><dt>Ai đó hiện dấu "!"</dt><dd>Tới gần rồi chạm thanh gợi ý: chọn làm đúng hay làm bậy</dd></div>
          <div><dt>Thanh Uất ức</dt><dd>Làm bậy cho nhẹ người; tới 100 thì bấm "Xả hết!"</dd></div>
          <div><dt>Sao truy nã</dt><dd>Quản lý mắng rồi đuổi; khuất mắt 20 giây thì mất một sao</dd></div>
          <div><dt>Ngủ sang ngày mới</dt><dd>Tới giường ở Nhà mình</dd></div>
        </dl>
        <a href="?mode=bike">Chơi chế độ xe đạp</a>
      </form>
    </dialog>
    <dialog class="walk-shop" aria-labelledby="walk-shop-title">
      <div class="walk-shop-box">
        <div class="walk-shop-head">
          <div>
            <h2 id="walk-shop-title">Cửa hàng</h2>
            <p id="walk-shop-balance">Số dư: ¥5,000</p>
          </div>
          <button class="walk-close" id="walk-shop-close" type="button" aria-label="Đóng cửa hàng">×</button>
        </div>
        <div class="walk-shop-list" id="walk-shop-list"></div>
        <p class="walk-shop-note" id="walk-shop-note" role="status"></p>
      </div>
    </dialog>
    <dialog class="walk-worldmap" aria-label="Bản đồ và chỉ đường">
      <canvas id="walk-worldmap"></canvas>
      <div class="walk-map-tools">
        <div class="walk-map-modes" role="group" aria-label="Thao tác khi chọn điểm">
          <button type="button" data-map="route" aria-pressed="true">Chỉ đường</button>
          <button type="button" data-map="visit" aria-pressed="false">Đi dạo tại đây</button>
        </div>
        <select aria-label="Chọn hàng quán" data-shops><option value="">Chọn hàng quán…</option></select>
      </div>
      <div class="walk-worldmap-bar">
        <p data-map-hint role="status">Bấm vào bản đồ để chỉ đường.</p>
        <button type="button" data-map="0">Về nhà</button>
        <button type="button" data-map="1">Đến FamilyMart</button>
        <button type="button" data-map="me">Vị trí của tôi</button>
        <button type="button" data-map="clear">Xoá chỉ đường</button>
        <button type="button" data-map="close" aria-label="Đóng bản đồ">Đóng (M)</button>
      </div>
    </dialog>`;
  const dialog = app.querySelector<HTMLDialogElement>('.walk-dialog')!;
  const shopDialog = app.querySelector<HTMLDialogElement>('.walk-shop')!;
  const shopTitle = app.querySelector<HTMLElement>('#walk-shop-title')!;
  const shopBalance = app.querySelector<HTMLElement>('#walk-shop-balance')!;
  const shopList = app.querySelector<HTMLElement>('#walk-shop-list')!;
  const shopNote = app.querySelector<HTMLElement>('#walk-shop-note')!;
  const guide = app.querySelector<HTMLElement>('#walk-guide')!;
  const promptEl = app.querySelector<HTMLButtonElement>('#walk-prompt')!;
  const toastEl = app.querySelector<HTMLElement>('#walk-toast')!;
  const walletEl = app.querySelector<HTMLElement>('#walk-wallet')!;
  let toastTimer: number | undefined;

  app.querySelector('#walk-help')!.addEventListener('click', () => dialog.showModal());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  app.querySelector('#walk-shop-close')!.addEventListener('click', () => shopDialog.close());
  shopDialog.addEventListener('click', event => { if (event.target === shopDialog) shopDialog.close(); });

  return {
    dialog,
    shopDialog,
    minimap: app.querySelector<HTMLCanvasElement>('#walk-minimap')!,
    coordinates: app.querySelector<HTMLElement>('#walk-coordinates')!,
    loading: app.querySelector<HTMLElement>('#walk-loading')!,
    joystick: app.querySelector<HTMLElement>('#walk-joystick')!,
    sprint: app.querySelector<HTMLButtonElement>('#walk-sprint')!,
    jump: app.querySelector<HTMLButtonElement>('#walk-jump')!,
    reset: app.querySelector<HTMLButtonElement>('#walk-reset')!,
    bike: app.querySelector<HTMLButtonElement>('#walk-bike')!,
    bikeState: app.querySelector<HTMLElement>('#walk-bike-state')!,
    promptButton: promptEl,
    map: app.querySelector<HTMLDialogElement>('.walk-worldmap')!,
    mapCanvas: app.querySelector<HTMLCanvasElement>('#walk-worldmap')!,
    mapButtons: [app.querySelector<HTMLButtonElement>('#walk-map-open')!, app.querySelector<HTMLButtonElement>('#walk-map-mini')!],
    setWallet(wallet: WalletState) {
      const count = Object.values(wallet.items).reduce((s, n) => s + n, 0);
      walletEl.textContent = `¥${wallet.yen.toLocaleString('en-US')} · ${count} món`;
    },
    setPrompt(label: string | null) {
      promptEl.hidden = !label;
      if (!label || promptEl.dataset.label === label) return;
      promptEl.dataset.label = label;
      promptEl.querySelector('span')!.textContent = label;
    },
    toast(message: string) {
      toastEl.textContent = message;
      toastEl.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => { toastEl.hidden = true; }, 2600);
    },
    openShop(storeName: string, items: ShopItem[], wallet: WalletState, onBuy: (item: ShopItem) => { ok: boolean; reason?: string }) {
      shopTitle.textContent = storeName;
      shopNote.textContent = 'Chọn món muốn mua — tiền yên sẽ trừ trực tiếp.';
      const render = () => {
        shopBalance.textContent = `Số dư hiện tại: ¥${wallet.yen.toLocaleString('en-US')}`;
        shopList.innerHTML = '';
        for (const item of items) {
          const owned = wallet.items[item.id] ?? 0;
          const row = document.createElement('div');
          row.className = 'walk-shop-item';
          row.innerHTML = `
            <div>
              <strong>${item.name}</strong>
              <small>${item.category} · ${item.note}${owned ? ` · Đã mua: ${owned}` : ''}</small>
            </div>
            <button type="button" ${wallet.yen < item.price ? 'disabled' : ''}>Mua ¥${item.price.toLocaleString('en-US')}</button>`;
          row.querySelector('button')!.addEventListener('click', () => {
            const res = onBuy(item);
            shopNote.textContent = res.ok ? `Đã mua ${item.name} (¥${item.price}).` : (res.reason ?? 'Không thể mua.');
            render();
          });
          shopList.append(row);
        }
      };
      render();
      if (!shopDialog.open) shopDialog.showModal();
    },
    /** Show a turn instruction, or hide the panel when there is none. */
    guide(instruction?: [string, string, string]) {
      guide.hidden = !instruction;
      if (!instruction) return;
      const [arrow, headline, detail] = instruction;
      if (guide.dataset.text === arrow + headline + detail) return;
      guide.dataset.text = arrow + headline + detail;
      guide.querySelector('b')!.textContent = arrow;
      guide.querySelector('strong')!.textContent = headline;
      guide.querySelector('span')!.textContent = detail;
    },
  };
}
