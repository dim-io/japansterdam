const eu = new Set('AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE'.split(' '));
const nl = 10000, other = 25000;
export function freeFrom(country) {
  return country==='NL' ? nl : eu.has(country) ? other : null;
}
export function shippingFee(rate, subtotal) {
  const minimum = freeFrom(rate.country);
  return minimum !== null && subtotal >= minimum ? 0 : rate.cents;
}
export const shippingStrip = 'Free shipping · NL €'+nl/100+'+ · EU €'+other/100+'+';
export function shippingNote(cents) {
  const amount = n => '€'+Number((n/100).toFixed(2));
  if (cents >= other) return 'Free shipping to supported EU destinations';
  if (cents >= nl) return 'Free shipping in NL · '+amount(other-cents)+' to go for other EU destinations';
  return amount(nl-cents)+' to go for free shipping in NL · '+amount(other-cents)+' for other EU destinations';
}
export function shippingTerms(rates = []) {
  if (!Array.isArray(rates)) rates = [];
  const names = new Intl.DisplayNames(['en'],{type:'region'});
  const countries = rates.filter(r=>r.country!=='NL' && freeFrom(r.country)).map(r=>names.of(r.country)).sort();
  return 'Free shipping within the Netherlands on orders of €'+nl/100+' or more. Free shipping from €'+other/100+' to '+(countries.join(', ') || 'other supported EU destinations')+'. Below these amounts, standard rates apply.';
}
