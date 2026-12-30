// Compact catalogue snapshots carry the result instead of the condition notes.
export function isDeadstock(p) {
  return !p.sold && deadstockFlag(p);
}
export function deadstockFlag(p) {
  if (p.condition !== 'New / unworn') return false;
  if (typeof p.deadstock === 'boolean') return p.deadstock;
  // Legacy products only, until first saved in the editor.
  return /^(?:deadstock\s*\/\s*)?(?:new|unworn)[,.]?\s+(?:comes\s+)?with\s+(?:all\s+)?(?:the\s+)?original\s+tags(?:\s+attached)?[.!]?$/i.test((p.conditionNotes || '').trim());
}
export function deadstockBadge(p) {
  return isDeadstock(p) ? '<span class="tag-deadstock">Deadstock</span>' : '';
}
