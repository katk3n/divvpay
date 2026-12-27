const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const source = readFileSync(join(__dirname, '../src/javascript.html'), 'utf8');

function setup() {
  const entries = new Map();
  const element = id => {
    if (!entries.has(id)) entries.set(id, {
      value: '', textContent: '', style: {}, options: [], cards: [],
      addEventListener() {},
      appendChild(card) { this.cards.push(card.innerHTML); },
      replaceChildren(...options) { this.options = options; }
    });
    return entries.get(id);
  };
  const expenses = ['A & B', 123, 0, null, '最後の行'].map((description, id) => ({
    id: String(id), description, date: '2026-12-01', payer: 'm',
    amount: 100, status: 'unsettled', event_id: 'evt_test'
  }));
  const context = vm.createContext({
    document: { getElementById: element, createElement: () => ({ addEventListener() {} }) },
    state: { expenses, members: [{ id: 'm', name: 'A', color: '#112233' }],
      categories: [], events: [{ id: 'evt_test', name: 'イベント' }], settlements: [] },
    currentHistorySegment: 'unsettled',
    editFormPayer: '',
    Option: class { constructor(text, value) { Object.assign(this, { text, value }); } },
    formatDateStr: value => value, getMemberName: () => 'A', hexToRgb: () => '17,34,51',
    toggleModal() {}, renderEditPayerSelectorGrid() {}, renderEditCategorySelectorGrid() {}
  });

  for (const name of ['escapeHTML', 'renderExpenseHistory', 'openExpenseDetailDrawer', 'openExpenseEditModalFromDetail']) {
    const start = source.indexOf('function ' + name + '(');
    assert.notEqual(start, -1);
    const end = source.indexOf('\n}', start);
    assert.notEqual(end, -1);
    vm.runInContext(source.slice(start, end + 2), context);
  }
  return { context, element, expenses };
}

test('未精算一覧で数字のメモと後続行を表示する', () => {
  const { context, element } = setup();
  element('history-event-filter').value = 'event:evt_test';
  context.renderExpenseHistory();
  const cards = element('expense-list-container').cards;
  assert.deepEqual(cards.map(card => card.match(/class="expense-memo">([^<]*)</)[1]),
    ['A &amp; B', '123', '0', '立替費用', '最後の行']);
});

test('明細と編集欄では数値の0を空欄として扱わない', () => {
  const { context, element, expenses } = setup();
  context.openExpenseDetailDrawer(expenses[2]);
  context.openExpenseEditModalFromDetail();
  assert.equal(element('detail-description').textContent, '0');
  assert.equal(element('edit-input-description').value, '0');
  context.openExpenseDetailDrawer(expenses[3]);
  context.openExpenseEditModalFromDetail();
  assert.equal(element('detail-description').textContent, '記入なし');
  assert.equal(element('edit-input-description').value, '');
});

test('メモとカテゴリ・イベントタグを別行に配置する', () => {
  const { context, element } = setup();
  context.renderExpenseHistory();
  const card = element('expense-list-container').cards[0];
  assert.match(card, /class="expense-memo">[^<]+<\/span>\s*<div class="expense-tags">/);
  assert.match(card, /class="expense-tags">[\s\S]*class="expense-category-tag"[\s\S]*class="expense-event-tag"/);
});
