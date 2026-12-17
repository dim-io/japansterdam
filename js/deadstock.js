// Compact catalogue snapshots carry the result instead of the condition notes.
export function isDeadstock(p) {
  if (p.sold || p.condition !== 'New / unworn') return false;
  if (p.conditionNotes === undefined) return p.deadstock === true;
  return /^(?:deadstock\s*\/\s*)?(?:new|unworn)[,.]?\s+(?:comes\s+)?with\s+(?:all\s+)?(?:the\s+)?original\s+tags(?:\s+attached)?[.!]?$/i.test((p.conditionNotes || '').trim());
}
export function deadstockBadge(p) {
  return isDeadstock(p) ? '<span class="tag-deadstock">Deadstock</span>' : '';
}
