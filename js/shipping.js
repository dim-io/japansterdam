const eu = new Set('AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE'.split(' '));
const nl = 20000, other = 25000;
export function freeFrom(country) {
  return country==='NL' ? nl : eu.has(country) ? other : null;
}
export function shippingFee(rate, subtotal) {
  const minimum = freeFrom(rate.country);
  return minimum !== null && subtotal >= minimum ? 0 : rate.cents;
}
export const shippingStrip = 'Complimentary shipping · NL €'+nl/100+'+ · EU €'+other/100+'+';
export function shippingNote(cents) {
  const amount = n => '€'+Number((n/100).toFixed(2));
  if (cents >= other) return 'Complimentary shipping to supported EU destinations';
  if (cents >= nl) return 'Complimentary shipping in NL · '+amount(other-cents)+' to go for other EU destinations';
  return amount(nl-cents)+' to go for complimentary shipping in NL · '+amount(other-cents)+' for other EU destinations';
}
export function shippingTerms(rates = []) {
  if (!Array.isArray(rates)) rates = [];
  const names = new Intl.DisplayNames(['en'],{type:'region'});
  const countries = rates.filter(r=>r.country!=='NL' && freeFrom(r.country)).map(r=>names.of(r.country)).sort();
  return 'Complimentary shipping within the Netherlands on orders of €'+nl/100+' or more. Complimentary shipping from €'+other/100+' to '+(countries.join(', ') || 'other supported EU destinations')+'. Below these amounts, standard rates apply.';
}

export function shippingProgress(cents) {
  const progress = Math.max(0, Math.min(100, cents / nl * 100));
  return '<div style="height:4px;background:#deded8;margin:10px 0" role="progressbar" aria-label="Complimentary shipping within the Netherlands" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+Math.round(progress)+'"><div style="height:100%;background:#52634e;width:'+progress+'%"></div></div>';
}
