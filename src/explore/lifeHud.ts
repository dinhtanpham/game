import type { Line, Speaker } from './pokeBank';
import type { PaySlip } from './shift';

const PHONE_TIME = 8000, LIGHT_TIME = 2600, STARS = 5;
const NAMES: Record<Speaker, string> = { her: 'Cô ấy', customer: 'Khách', manager: 'Quản lý (店長)', clerk: 'Đồng nghiệp', passerby: 'Người qua đường', police: 'Cảnh sát' };
const yen = (amount: number) => `¥${amount.toLocaleString('en-US')}`;

/** Text set on `element` only when it changes, so that the setters can run every frame. */
function put(element: HTMLElement, text: string) {
  if (element.textContent !== text) element.textContent = text;
}

/**
 * Her day on screen, built inside `app`: the clock and the shift, the "Uất ức" meter with its "Xả hết!" button, the
 * stars, the phone, the choice card and the payslip. Nothing runs at import.
 */
export function makeLifeHud(app: HTMLElement) {
  const panel = document.createElement('section');
  panel.className = 'life-panel';
  panel.setAttribute('aria-label', 'Ngày làm việc');
  panel.innerHTML = `
    <p class="life-clock"><b></b><button type="button" class="life-mute" aria-pressed="false" title="Tắt / bật tiếng">♪</button></p>
    <p class="life-shift" hidden></p>
    <div class="life-mood" role="meter" aria-label="Uất ức" aria-valuemin="0" aria-valuemax="100">
      <span>Uất ức</span><i><em></em></i><small></small>
    </div>
    <p class="life-stars" aria-label="Sao truy nã" hidden></p>
    <button type="button" class="life-burst" hidden>Xả hết!</button>`;
  const phoneCard = document.createElement('div');
  phoneCard.className = 'life-phone';
  phoneCard.setAttribute('role', 'status');
  phoneCard.hidden = true;
  phoneCard.innerHTML = '<b>Điện thoại</b><p></p><button type="button" hidden></button>';
  const lightEl = document.createElement('div');
  lightEl.className = 'life-light';
  lightEl.hidden = true;
  lightEl.innerHTML = '<strong>Nhẹ cả người!</strong><span>Uất ức về 0</span>';
  const choice = document.createElement('dialog');
  choice.className = 'life-card';
  choice.setAttribute('aria-labelledby', 'life-card-title');
  choice.innerHTML = '<h2 id="life-card-title"></h2><p class="life-card-ja" lang="ja"></p><p class="life-card-line"></p><div class="life-card-choices"></div>';
  const subtitle = document.createElement('div');
  subtitle.className = 'life-subtitle';
  subtitle.setAttribute('role', 'status');
  subtitle.hidden = true;
  subtitle.innerHTML = '<b></b><p lang="ja"></p><small></small>';
  const slipDialog = document.createElement('dialog');
  slipDialog.className = 'life-card life-slip';
  slipDialog.setAttribute('aria-labelledby', 'life-slip-title');
  slipDialog.innerHTML = `
    <form method="dialog">
      <h2 id="life-slip-title">Phiếu lương · 給与明細</h2>
      <dl></dl>
      <button type="submit" class="life-ok">Nhận lương</button>
    </form>`;
  const stack = document.createElement('div');
  stack.className = 'life-stack';
  stack.append(panel, phoneCard);
  app.append(stack, lightEl, subtitle, choice, slipDialog);

  const restart = document.createElement('button');
  restart.type = 'button';
  restart.className = 'life-restart';
  restart.textContent = 'Chơi lại từ đầu';
  const listen = document.createElement('button');
  listen.type = 'button';
  listen.className = 'life-restart life-listen';
  listen.textContent = 'Nghe thử giọng tiếng Nhật';
  app.querySelector('.walk-dialog form')?.append(listen, restart);

  const clockEl = panel.querySelector<HTMLElement>('.life-clock b')!;
  const shiftEl = panel.querySelector<HTMLElement>('.life-shift')!;
  const moodEl = panel.querySelector<HTMLElement>('.life-mood')!;
  const moodBar = moodEl.querySelector<HTMLElement>('em')!;
  const moodValue = moodEl.querySelector<HTMLElement>('small')!;
  const starsEl = panel.querySelector<HTMLElement>('.life-stars')!;
  const burst = panel.querySelector<HTMLButtonElement>('.life-burst')!;
  const mute = panel.querySelector<HTMLButtonElement>('.life-mute')!;
  const phoneText = phoneCard.querySelector('p')!;
  const phoneAction = phoneCard.querySelector('button')!;
  let phoneTimer: number | undefined, lightTimer: number | undefined, phoneRun: (() => void) | null = null;
  let shownMood = -1, shownStars = -1;

  const hidePhone = () => {
    phoneCard.hidden = true;
    phoneRun = null;
    clearTimeout(phoneTimer);
  };
  phoneCard.addEventListener('click', hidePhone);
  phoneAction.addEventListener('click', event => {
    event.stopPropagation();
    const run = phoneRun;
    hidePhone();
    run?.();
  });
  choice.addEventListener('cancel', event => event.preventDefault());

  return {
    dialogs: [choice, slipDialog],
    burst, mute, restart, listen,
    setClock(day: number, label: string) {
      put(clockEl, `Ngày ${day} · ${label}`);
    },
    setShift(text: string | null) {
      shiftEl.hidden = !text;
      if (text) put(shiftEl, text);
    },
    setMood(value: number, canBurst: boolean) {
      burst.hidden = !canBurst;
      const rounded = Math.round(value);
      if (rounded === shownMood) return;
      shownMood = rounded;
      moodBar.style.width = `${rounded}%`;
      moodEl.dataset.level = rounded >= 80 ? 'high' : rounded <= 20 ? 'low' : 'mid';
      moodEl.setAttribute('aria-valuenow', String(rounded));
      put(moodValue, String(rounded));
    },
    setStars(stars: number) {
      if (stars === shownStars) return;
      shownStars = stars;
      starsEl.hidden = stars <= 0;
      starsEl.textContent = '★'.repeat(stars) + '☆'.repeat(Math.max(0, STARS - stars));
    },
    /** A card that slides in, and leaves after 8 s or when tapped; `action` adds a button to it. */
    phone(text: string, action?: { label: string; run(): void }) {
      phoneText.textContent = text;
      phoneAction.hidden = !action;
      phoneAction.textContent = action?.label ?? '';
      phoneRun = action?.run ?? null;
      phoneCard.hidden = false;
      clearTimeout(phoneTimer);
      phoneTimer = window.setTimeout(hidePhone, PHONE_TIME);
    },
    /** A modal card: it closes only when one of `labels` is picked, and tells `pick` which; `ja` is the line in Japanese. */
    choose(title: string, line: string, labels: string[], pick: (index: number) => void, ja = '') {
      choice.querySelector('h2')!.textContent = title;
      const jaEl = choice.querySelector<HTMLElement>('.life-card-ja')!;
      jaEl.textContent = ja;
      jaEl.hidden = !ja;
      choice.querySelector('.life-card-line')!.textContent = line;
      const list = choice.querySelector<HTMLElement>('.life-card-choices')!;
      list.replaceChildren(...labels.map((label, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = index === 0 ? 'life-right' : 'life-wrong';
        button.innerHTML = `<small>${index === 0 ? 'Làm đúng, nhịn' : 'Làm bậy, xả'}</small>`;
        button.append(label);
        button.addEventListener('click', () => {
          choice.close();
          pick(index);
        }, { once: true });
        return button;
      }));
      if (!choice.open) choice.showModal();
    },
    slip(slip: PaySlip, lightDays: number) {
      const hours = Math.floor(slip.minutes / 60), minutes = slip.minutes % 60;
      const rows: [string, string][] = [
        ['Ngày', String(slip.day)],
        ['Giờ làm', `${hours}h${String(minutes).padStart(2, '0')}${slip.late ? ' (đi trễ)' : ''}${slip.leftEarly ? ' (về sớm)' : ''}`],
        ['Lương', yen(slip.pay)],
        ['Trừ lương', '¥0 (quản lý dọa vậy thôi)'],
        ['Số ngày nhẹ lòng', String(lightDays)],
      ];
      slipDialog.querySelector('dl')!.replaceChildren(...rows.map(([term, value]) => {
        const row = document.createElement('div');
        const dt = document.createElement('dt'), dd = document.createElement('dd');
        dt.textContent = term;
        dd.textContent = value;
        row.append(dt, dd);
        return row;
      }));
      if (!slipDialog.open) slipDialog.showModal();
    },
    /** The line being said, with who says it and its Vietnamese; null hides it. */
    subtitle(line: Line | null) {
      subtitle.hidden = !line || (!line.ja && !line.vi);
      if (!line) return;
      subtitle.dataset.speaker = line.speaker;
      subtitle.querySelector('b')!.textContent = line.kind === 'neighbour' || line.kind === 'obachan' || line.kind === 'gossip' ? 'Bà hàng xóm' : NAMES[line.speaker];
      const ja = subtitle.querySelector<HTMLElement>('p')!;
      ja.textContent = line.ja;
      ja.hidden = !line.ja;
      subtitle.querySelector('small')!.textContent = line.vi;
    },
    light() {
      lightEl.hidden = false;
      clearTimeout(lightTimer);
      lightTimer = window.setTimeout(() => { lightEl.hidden = true; }, LIGHT_TIME);
    },
  };
}

export type LifeHud = ReturnType<typeof makeLifeHud>;
