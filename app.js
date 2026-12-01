'use strict';
const get = id => document.getElementById(id);
const storageKey = 'samud-ngern:' + new URL('.', location.href).pathname;
const categories = {
  expense: ['อาหาร', 'เดินทาง', 'ของใช้', 'บิลและที่พัก', 'สุขภาพ', 'อื่น ๆ'],
  income: ['เงินเดือน', 'รายได้เสริม', 'เงินได้รับ', 'อื่น ๆ', 'Grab', 'Exchange']
};
const channels = { cash: 'เงินสด', grab: 'ในแอป Grab', bank: 'เข้าบัญชี' };
const banks = { kplus: 'K+', scb: 'SCB' };
const expenseSources = { ...banks, cash: 'Cash' };
let quickChannel = '';
const format = new Intl.NumberFormat('th-TH', { style: 'currency', currency: 'THB' });
const money = cents => format.format(cents / 100);
const thaiDate = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeZone: 'UTC' });
const maxCents = 99999999999;
const maxRows = 10000;
const today = () => new Date().toLocaleDateString('sv-SE');
const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  value >= '1900-01-01' && new Date(value + 'T00:00:00Z').toJSON()?.slice(0, 10) === value;

function validate(rows) {
  if (!Array.isArray(rows) || rows.length > maxRows) throw Error();
  const seen = new Set();
  for (const row of rows) {
    if (!row || typeof row.id !== 'string' || !row.id || row.id.length > 100 || seen.has(row.id) ||
        !Object.hasOwn(categories, row.type) || !categories[row.type].includes(row.category) ||
        !Number.isInteger(row.cents) || row.cents < 1 || row.cents > maxCents ||
        !validDate(row.date) || typeof row.note !== 'string' || row.note.length > 120) throw Error();
    if (row.channel !== undefined && (row.type !== 'income' || row.category !== 'Grab' || !Object.hasOwn(channels, row.channel))) throw Error();
    if (row.bank !== undefined && (row.channel !== 'bank' || !Object.hasOwn(banks, row.bank))) throw Error();
    if (row.expenseSource !== undefined && (row.type !== 'expense' || !Object.hasOwn(expenseSources, row.expenseSource))) throw Error();
    seen.add(row.id);
  }
  return rows;
}

function read() {
  return validate(JSON.parse(localStorage.getItem(storageKey) ?? '[]'));
}

let rows = [];
let editing = null;
let timer;
function announce(message) {
  get('notice').textContent = message;
  get('notice').hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => { get('notice').hidden = true; }, 3500);
}

function write(next) {
  validate(next);
  localStorage.setItem(storageKey, JSON.stringify(next));
  rows = next;
}

function render() {
  const month = get('month').value;
  const filter = get('filter').value;
  const monthly = rows.filter(row => row.date.slice(0, 7) === month);
  const totals = { income: 0, expense: 0 };
  for (const row of monthly) totals[row.type] += row.cents;
  for (const type of Object.keys(totals)) get(type).textContent = money(totals[type]);
  get('balance').textContent = money(totals.income - totals.expense);
  const byChannel = { cash: 0, grab: 0, bank: 0 };
  for (const row of monthly) if (row.channel) byChannel[row.channel] += row.cents;
  const summary = get('channelTotals');
  summary.replaceChildren();
  for (const [key, label] of Object.entries(channels)) {
    const cell = document.createElement('div');
    const amount = document.createElement('b');
    cell.textContent = label;
    amount.textContent = money(byChannel[key]);
    cell.append(amount);
    summary.append(cell);
  }
  const list = get('items');
  list.replaceChildren();
  const visible = monthly.filter(row => !filter || row.type === filter)
    .sort((a, b) => b.date.localeCompare(a.date));
  if (!visible.length) {
    const empty = document.createElement('li');
    empty.className = 'empty';
    empty.textContent = 'ยังไม่มีรายการในมุมมองนี้';
    list.append(empty);
  }
  for (const row of visible) {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.className = 'row';
    button.type = 'button';
    const incoming = row.type === 'income';
    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.setAttribute('aria-hidden', 'true');
    badge.textContent = incoming ? '↙' : '↗';
    const text = document.createElement('span');
    const title = document.createElement('strong');
    title.textContent = row.note || row.category;
    const details = document.createElement('small');
    details.textContent = (row.channel ? 'Grab · ' + channels[row.channel] + (row.bank ? ' · ' + banks[row.bank] : '') : row.category) + (row.expenseSource ? ' · ' + expenseSources[row.expenseSource] : '') + ' · ' + thaiDate.format(new Date(row.date));
    text.append(title, details);
    const value = document.createElement('span');
    value.className = 'value ' + (incoming ? 'positive' : 'negative');
    value.textContent = (incoming ? '+' : '−') + money(row.cents);
    button.append(badge, text, value);
    button.addEventListener('click', () => openEditor(row));
    item.append(button);
    list.append(item);
  }
}

function fillCategories() {
  get('category').replaceChildren(...categories[get('type').value].map(name => new Option(name, name)));
}

function updateChannelField() {
  const isExpense = get('type').value === 'expense';
  get('sourceField').hidden = !isExpense;
  get('expenseSource').required = isExpense && (!editing || editing.type !== 'expense' || Boolean(editing.expenseSource));
  get('channelField').hidden = Boolean(quickChannel) ||
    get('type').value !== 'income' || get('category').value !== 'Grab';
  get('bankField').hidden = get('type').value !== 'income' || get('category').value !== 'Grab' ||
    (quickChannel || get('channel').value) !== 'bank';
}

function openEditor(row, channel = '') {
  quickChannel = channel;
  get('typeField').hidden = Boolean(channel);
  get('categoryField').hidden = Boolean(channel);
  editing = row ?? null;
  get('formTitle').textContent = row ? 'แก้ไขรายการ' : channel ? 'รับ Grab · ' + channels[channel] : 'เพิ่มรายการ';
  get('type').value = row?.type ?? (channel ? 'income' : (get('filter').value || 'expense'));
  fillCategories();
  if (row || channel) get('category').value = row?.category ?? 'Grab';
  get('channel').value = row?.channel ?? channel;
  get('bank').value = row?.bank ?? '';
  get('expenseSource').value = row?.expenseSource ?? '';
  updateChannelField();
  get('date').value = row?.date ?? today();
  get('amount').value = row ? (row.cents / 100).toFixed(2) : '';
  get('note').value = row?.note ?? '';
  get('remove').hidden = !row;
  get('formError').textContent = '';
  get('editor').showModal();
  if (channel) get('amount').focus();
}

get('entry').addEventListener('submit', event => {
  event.preventDefault();
  const parts = /^(\d{1,9})(?:[.,](\d{1,2}))?$/.exec(get('amount').value.trim());
  const cents = parts ? Number(parts[1]) * 100 + Number((parts[2] ?? '').padEnd(2, '0')) : 0;
  const date = get('date').value;
  if (!cents || !validDate(date)) {
    get('formError').textContent = 'ใส่จำนวนเงินมากกว่า 0 บาท ทศนิยมได้ 2 ตำแหน่ง และเลือกวันที่ให้ถูกต้อง';
    return;
  }
  try {
    const current = read();
    if (editing && !current.some(row => row.id === editing.id)) {
      get('formError').textContent = 'รายการถูกลบจากอีกแท็บ กรุณาปิดหน้าต่างนี้แล้วลองใหม่';
      return;
    }
    const row = {
      id: editing?.id ?? (crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')),
      cents, date, type: get('type').value, category: get('category').value, note: get('note').value.trim()
    };
    if (row.type === 'income' && row.category === 'Grab') {
      const channel = quickChannel || get('channel').value;
      if (!channel) {
        get('formError').textContent = 'เลือกช่องทางรับเงิน';
        return;
      }
      row.channel = channel;
      if (channel === 'bank') {
        const bank = get('bank').value;
        if (!bank && !(editing?.channel === 'bank' && !editing.bank)) {
          get('formError').textContent = 'เลือกบัญชี K+ หรือ SCB';
          get('bank').focus();
          return;
        }
        if (bank) row.bank = bank;
      }
    }
    if (row.type === 'expense' && get('expenseSource').value) row.expenseSource = get('expenseSource').value;
    write(editing ? current.map(old => old.id === row.id ? row : old) : [row, ...current]);
    get('month').value = date.slice(0, 7);
    get('filter').value = '';
    get('editor').close();
    render();
    announce('บันทึกแล้ว');
  } catch {
    get('formError').textContent = 'บันทึกไม่ได้ กรุณาตรวจสอบพื้นที่จัดเก็บหรือสำรองข้อมูลก่อน';
  }
});

get('remove').addEventListener('click', () => {
  if (!editing || !confirm('ลบรายการนี้หรือไม่?')) return;
  try {
    write(read().filter(row => row.id !== editing.id));
    get('editor').close();
    render();
    announce('ลบรายการแล้ว');
  } catch {
    get('formError').textContent = 'ลบรายการไม่ได้';
  }
});

get('download').addEventListener('click', () => {
  try {
    const blob = new Blob([JSON.stringify({ version: 1, rows: read() }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'samud-ngern-' + today() + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    get('dataStatus').textContent = '';
  } catch {
    get('dataStatus').textContent = 'อ่านข้อมูลเพื่อสำรองไม่ได้';
  }
});
get('restore').addEventListener('click', () => get('file').click());
get('file').addEventListener('change', async () => {
  const file = get('file').files[0];
  get('file').value = '';
  if (!file) return;
  const status = get('dataStatus');
  try {
    if (file.size > 20000000) throw Error();
    const backup = JSON.parse(await file.text());
    if (backup?.version !== 1) throw Error();
    const incoming = validate(backup.rows);
    const all = new Map(read().map(row => [row.id, row]));
    const before = all.size;
    for (const row of incoming) if (!all.has(row.id)) all.set(row.id, row);
    write([...all.values()]);
    render();
    status.textContent = 'เพิ่ม ' + (all.size - before) + ' รายการ ข้าม ' + (incoming.length - all.size + before) + ' รายการที่มีอยู่แล้ว';
  } catch {
    status.textContent = 'นำเข้าไม่ได้ กรุณาตรวจสอบว่าเป็นไฟล์สำรองจากสมุดเงินและพื้นที่จัดเก็บยังเพียงพอ';
  }
});

get('add').addEventListener('click', () => openEditor());
get('channel').replaceChildren(new Option('เลือกช่องทาง', ''),
  ...Object.entries(channels).map(([key, label]) => new Option(label, key)));
get('type').addEventListener('change', () => {
  fillCategories();
  get('channel').value = '';
  updateChannelField();
});
get('category').addEventListener('change', updateChannelField);
get('channel').addEventListener('change', updateChannelField);
for (const button of document.querySelectorAll('[data-channel]')) {
  button.addEventListener('click', () => openEditor(null, button.dataset.channel));
}
get('month').addEventListener('change', render);
get('filter').addEventListener('change', render);
get('backup').addEventListener('click', () => {
  get('dataStatus').textContent = '';
  get('dataDialog').showModal();
});
for (const button of document.querySelectorAll('[data-close]')) {
  button.addEventListener('click', () => get(button.dataset.close).close());
}
window.addEventListener('storage', event => {
  if (event.key !== storageKey && event.key !== null) return;
  try { rows = read(); render(); } catch { announce('อ่านรายการไม่ได้'); }
});
get('month').value = today().slice(0, 7);
try { rows = read(); } catch { announce('เปิดข้อมูลเดิมไม่ได้ กรุณาตรวจสอบเบราว์เซอร์'); }
render();
if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('./sw.js').catch(error => console.warn('Offline setup failed', error));
}
