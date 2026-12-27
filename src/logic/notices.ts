/** Notifications that share a group are merged into one while the first is still on screen or in line. */
export type NoticeGroup = 'levelUp' | 'upgrade' | 'accessory' | 'award' | 'fish' | 'diamond';
/** What one event adds: who it is about, and how much it paid. */
export type NoticeItem = { name: string; amount?: number };

/** Lists up to two names, then counts: "A", "A and B", "3 upgrades". The same name again adds a tally: "A x2". */
function subject(items: NoticeItem[], plural: string) {
  const names = [...new Set(items.map((item) => item.name))];
  if (names.length === 1) return { text: names[0], tally: items.length > 1 ? ` ×${items.length}` : '' };
  return { text: names.length === 2 ? names.join(' and ') : `${names.length} ${plural}`, tally: '' };
}

/** One line summing up every event merged so far. */
export function noticeText(group: NoticeGroup, items: NoticeItem[]) {
  const total = items.reduce((sum, item) => sum + (item.amount ?? 0), 0);
  const say = (plural: string, verb: string) => {
    const { text, tally } = subject(items, plural);
    return `${text} ${verb}${tally}!`;
  };
  switch (group) {
    case 'levelUp': return say('businesses', 'leveled up');
    case 'upgrade': return say('upgrades', 'purchased');
    case 'accessory': return say('accessories', 'unlocked');
    case 'award': return `${subject(items, 'awards').text}  +${total} Fish`;
    case 'fish': return `+${total} Golden Fish · ${items.length === 1 ? items[0].name : `${items.length} rewards`}`;
    case 'diamond': return `+${total} Diamond${total === 1 ? '' : 's'}${items.length === 1 ? ` · ${items[0].name}` : ''}!`;
  }
}
