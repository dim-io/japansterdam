export const archived = p => p.active !== false && p.sold === true;
export const archiveCount = products => products.filter(archived).length;
export const archiveMenuMinimum = 12;
export const missed = `<aside class="missed"><h2>Missed this one?</h2>
<p>Get first word of new arrivals and the stories behind them.</p>
<a class="u" href="#newsletter">Join the mailing list ↗</a></aside>`;
