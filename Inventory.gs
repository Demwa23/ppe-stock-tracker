/**
 * Inventory logic: stock by condition, tagged-item tracking, transactions.
 * Stock is never typed in directly — it is always calculated from the
 * transaction log, so every number can be traced back to its movements.
 */

/** Builds current stock per item and condition, plus the status of every tag. */
function computeStock_(items, txs) {
  const stock = {};
  items.forEach(i => {
    stock[i.ItemID] = { New: 0, Good: 0, Worn: 0, Damaged: 0, Issued: 0 };
  });
  const tags = {};

  txs.forEach(t => {
    const s = stock[t.ItemID];
    if (!s) return;
    const qty = Number(t.Qty) || 0;
    const into = t.Type === 'RECEIVE' || t.Type === 'RETURN';
    s[t.Condition] = (s[t.Condition] || 0) + (into ? qty : -qty);
    if (t.Type === 'ISSUE') s.Issued += qty;
    if (t.Type === 'RETURN') s.Issued -= qty;

    const tag = String(t.TagNo || '');
    if (tag) {
      tags[tag] = {
        tag: tag,
        itemId: t.ItemID,
        status: t.Type === 'ISSUE' ? 'Issued' : t.Type === 'WRITE_OFF' ? 'Written off' : 'In store',
        condition: t.Condition,
        holder: t.Type === 'ISSUE' ? String(t.IssuedTo) : '',
        since: text_(t.Timestamp)
      };
    }
  });
  return { stock: stock, tags: tags };
}

/** Everything the dashboard needs in one call. */
function getDashboard(token) {
  return respond_(() => {
    const user = requireSession_(token);
    const items = rows_(SHEETS.ITEMS);
    const txs = rows_(SHEETS.TX);
    const calc = computeStock_(items, txs);

    const list = items.map(i => {
      const s = calc.stock[i.ItemID];
      const inStore = CONDITIONS.reduce((sum, c) => sum + s[c], 0);
      const usable = s.New + s.Good;
      return {
        id: i.ItemID,
        name: i.Name,
        category: i.Category,
        size: text_(i.Size),
        tagged: String(i.Tagged).toLowerCase() === 'yes',
        reorder: Number(i.ReorderLevel) || 0,
        New: s.New, Good: s.Good, Worn: s.Worn, Damaged: s.Damaged,
        issued: s.Issued,
        inStore: inStore,
        low: usable < (Number(i.ReorderLevel) || 0)
      };
    });

    const recent = txs.slice(-30).reverse().map(t => ({
      id: t.TxID, time: text_(t.Timestamp), type: t.Type, itemId: t.ItemID,
      qty: Number(t.Qty), condition: t.Condition, tag: text_(t.TagNo),
      to: text_(t.IssuedTo), user: t.User, notes: text_(t.Notes)
    }));

    return {
      user: user,
      conditions: CONDITIONS,
      items: list,
      tags: Object.values(calc.tags).filter(t => t.status !== 'Written off'),
      recent: recent
    };
  });
}

/**
 * Records one stock movement after checking it makes sense.
 * payload: { type, itemId, qty, condition, tagNo, issuedTo, notes }
 */
function recordTransaction(token, payload) {
  return respond_(() => {
    const p = payload || {};
    const type = String(p.type || '');
    if (!TX_TYPES.includes(type)) throw new Error('Choose a valid transaction type.');
    const user = requireSession_(token, type === 'WRITE_OFF' ? ['Admin'] : ['Admin', 'Storekeeper']);

    return withLock_(() => {
      const items = rows_(SHEETS.ITEMS);
      const item = items.find(i => i.ItemID === p.itemId);
      if (!item) throw new Error('Choose an item.');
      const tagged = String(item.Tagged).toLowerCase() === 'yes';
      const txs = rows_(SHEETS.TX);
      const calc = computeStock_(items, txs);
      const s = calc.stock[item.ItemID];

      let qty = Math.floor(Number(p.qty));
      let condition = String(p.condition || '');
      const tagNo = String(p.tagNo || '').trim().toUpperCase();
      const issuedTo = String(p.issuedTo || '').trim();
      const notes = String(p.notes || '').trim().slice(0, 300);

      if (type === 'ISSUE' && !issuedTo) throw new Error('Say who the item is issued to.');

      if (tagged) {
        qty = 1;
        if (!tagNo) throw new Error('This item is tagged. Enter its tag number.');
        const tag = calc.tags[tagNo];
        if (type === 'RECEIVE') {
          if (tag) throw new Error('Tag ' + tagNo + ' already exists.');
        } else {
          if (!tag || tag.itemId !== item.ItemID) throw new Error('Tag ' + tagNo + ' is not a ' + item.Name + '.');
          if (type === 'RETURN' && tag.status !== 'Issued') throw new Error('Tag ' + tagNo + ' is not issued out.');
          if ((type === 'ISSUE' || type === 'WRITE_OFF') && tag.status !== 'In store') {
            throw new Error('Tag ' + tagNo + ' is not in the store.');
          }
          if (type !== 'RETURN') condition = tag.condition; // tagged items keep their own condition
        }
      } else {
        if (!(qty > 0)) throw new Error('Enter a quantity of 1 or more.');
        if (tagNo) throw new Error('This item is not tagged. Leave the tag number empty.');
      }

      if (!CONDITIONS.includes(condition)) throw new Error('Choose a condition.');

      if (!tagged && (type === 'ISSUE' || type === 'WRITE_OFF') && s[condition] < qty) {
        throw new Error('Only ' + s[condition] + ' ' + condition.toLowerCase() + ' in store.');
      }
      if (!tagged && type === 'RETURN' && s.Issued < qty) {
        throw new Error('Only ' + s.Issued + ' are issued out.');
      }

      const sh = sheet_(SHEETS.TX);
      const txId = 'TX-' + String(sh.getLastRow()).padStart(5, '0');
      sh.appendRow([txId, now_(), type, item.ItemID, qty, condition, tagNo,
        type === 'ISSUE' || type === 'RETURN' ? issuedTo : '', user.username, notes]);
      return { txId: txId };
    });
  });
}

/** Stock summary as CSV text for download. */
function exportStockCsv(token) {
  return respond_(() => {
    requireSession_(token);
    const items = rows_(SHEETS.ITEMS);
    const calc = computeStock_(items, rows_(SHEETS.TX));
    const q = v => '"' + String(v).replace(/"/g, '""') + '"';
    const lines = [['Item ID', 'Item', 'Size', 'New', 'Good', 'Worn', 'Damaged', 'Issued out', 'Reorder level'].map(q).join(',')];
    items.forEach(i => {
      const s = calc.stock[i.ItemID];
      lines.push([i.ItemID, i.Name, text_(i.Size), s.New, s.Good, s.Worn, s.Damaged, s.Issued, i.ReorderLevel].map(q).join(','));
    });
    return lines.join('\n');
  });
}
