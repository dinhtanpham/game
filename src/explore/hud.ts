import { district } from './district';

const help = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.3 9a2.7 2.7 0 0 1 5.4 0c0 2-2.7 2.5-2.7 4.5M12 17h.01" stroke-linecap="round"/></svg>';
const reset = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4.5 7v5h5M4.7 12A7.3 7.3 0 1 1 7 17.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const cycle = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="5.5" cy="16" r="3.7"/><circle cx="18.5" cy="16" r="3.7"/><path d="M5.5 16 9 8.5h6.2l3.3 7.5M8 8.5h2.6M12.3 16 15.2 8.5M14 6h3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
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
        <button id="walk-bike" type="button" title="Lên xe đạp (E)" aria-label="Lên hoặc xuống xe đạp" aria-pressed="false">${cycle}</button>
        <button id="walk-reset" type="button" title="Về điểm xuất phát (R)" aria-label="Về điểm xuất phát">${reset}</button>
        <button id="walk-help" type="button" title="Cách điều khiển" aria-label="Cách điều khiển">${help}</button>
      </div>
    </header>
    <div class="walk-location">
      <div class="walk-map"><canvas id="walk-minimap" width="336" height="336" aria-label="Bản đồ khu vực, hướng bắc phía trên"></canvas><b aria-hidden="true">N</b></div>
      <div class="walk-place">
        <p>${pin}<span>Vị trí hiện tại</span></p>
        <div id="walk-coordinates"></div>
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap</a>
      </div>
    </div>
    <div class="walk-keys" aria-hidden="true">
      <span><kbd>W A S D</kbd> Đi bộ</span><span><kbd>Shift</kbd> Chạy</span><span><kbd>E</kbd> Lên / xuống xe</span><span><kbd>Kéo chuột</kbd> Xoay camera</span>
    </div>
    <div class="walk-joystick" id="walk-joystick" aria-label="Cần điều khiển di chuyển" hidden><span></span></div>
    <button class="walk-sprint" type="button" id="walk-sprint" hidden>Chạy</button>
    <div class="walk-loading" id="walk-loading" role="status">Đang dựng đường phố…</div>
    <dialog class="walk-dialog" aria-labelledby="walk-dialog-title">
      <form method="dialog">
        <button class="walk-close" aria-label="Đóng" value="close">×</button>
        <h2 id="walk-dialog-title">Cách điều khiển</h2>
        <dl class="walk-desktop-help">
          <div><dt>Đi bộ</dt><dd>W A S D hoặc phím mũi tên</dd></div>
          <div><dt>Chạy / đạp nhanh</dt><dd>Giữ Shift</dd></div>
          <div><dt>Lên / xuống xe đạp</dt><dd>E</dd></div>
          <div><dt>Xoay camera</dt><dd>Kéo chuột trên màn hình</dd></div>
          <div><dt>Về điểm xuất phát</dt><dd>R</dd></div>
        </dl>
        <dl class="walk-touch-help">
          <div><dt>Đi bộ</dt><dd>Kéo cần ở góc trái</dd></div>
          <div><dt>Chạy / đạp nhanh</dt><dd>Giữ nút Chạy</dd></div>
          <div><dt>Lên / xuống xe đạp</dt><dd>Nút xe đạp ở góc trên</dd></div>
          <div><dt>Xoay camera</dt><dd>Vuốt trên màn hình</dd></div>
        </dl>
        <a href="?mode=bike">Chơi chế độ xe đạp</a>
      </form>
    </dialog>`;
  const dialog = app.querySelector('dialog')!;
  app.querySelector('#walk-help')!.addEventListener('click', () => dialog.showModal());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  return {
    dialog,
    minimap: app.querySelector<HTMLCanvasElement>('#walk-minimap')!,
    coordinates: app.querySelector<HTMLElement>('#walk-coordinates')!,
    loading: app.querySelector<HTMLElement>('#walk-loading')!,
    joystick: app.querySelector<HTMLElement>('#walk-joystick')!,
    sprint: app.querySelector<HTMLButtonElement>('#walk-sprint')!,
    reset: app.querySelector<HTMLButtonElement>('#walk-reset')!,
    bike: app.querySelector<HTMLButtonElement>('#walk-bike')!,
  };
}
