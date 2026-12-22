-- Change current copy only. Existing orders retain their original terms.
UPDATE content SET data=json_set(data,'$.shipping.sections',
  json('[{"heading":"Shipping & Dispatch","body":"Every piece is inspected, carefully packed, and shipped from Amsterdam."},{"heading":"Dispatch Schedule","body":"We ship twice a week, every Tuesday and Friday.\nOrders placed before 12:00 CET on a dispatch day are shipped the same day.\nOrders placed at or after 12:00 CET, or on any other day, will go out on the next scheduled dispatch day.\nOnce your parcel is on its way, you will receive an email with your tracking number."},{"heading":"Shipping Rates & Estimated Delivery","body":"Netherlands: Free shipping on orders of €100 or more (1–2 business days after dispatch).\nEuropean Union: Free shipping on orders of €250 or more to supported EU destinations (2–5 business days after dispatch).\nInternational (Outside EU): Shipping is calculated at checkout (5–10 business days after dispatch). Any local customs duties or import taxes are the responsibility of the buyer."}' || CASE WHEN json_array_length(data,'$.shipping.sections')>2
    THEN ',' || substr(json_remove(json_extract(data,'$.shipping.sections'),'$[0]','$[0]'),2) ELSE ']' END)),
  updated_at=unixepoch()*1000
WHERE id='main' AND json_extract(data,'$.shipping.sections[0].heading')='Shipping'
AND json_extract(data,'$.shipping.sections[1].heading')='Packing'
AND instr(lower(json_extract(data,'$.shipping.sections[0].body')),'dispatched within 2 business days')>0;

UPDATE content SET data=json_set(data,'$.shop.promises',json((SELECT json_group_array(CASE WHEN lower(trim(value,' .'))='dispatched within 2 business days' THEN 'DISPATCHED EVERY TUESDAY & FRIDAY.' ELSE value END) FROM json_each(content.data,'$.shop.promises')))),updated_at=unixepoch()*1000
WHERE id='main' AND json_type(data,'$.shop.promises')='array';

UPDATE content SET data=replace(data,'Orders ship from Amsterdam with tracking. Available delivery destinations','Orders ship from Amsterdam with tracking every Tuesday and Friday. Orders placed before 12:00 CET on a dispatch day ship the same day. Available delivery destinations')
WHERE id='main';

UPDATE commerce_settings SET data=json_set(data,'$.deliveryText','Shipping & Dispatch
Every piece is inspected, carefully packed, and shipped from Amsterdam.

Dispatch Schedule
We ship twice a week, every Tuesday and Friday.
Orders placed before 12:00 CET on a dispatch day are shipped the same day.
Orders placed at or after 12:00 CET, or on any other day, will go out on the next scheduled dispatch day.
Once your parcel is on its way, you will receive an email with your tracking number.

Shipping Rates & Estimated Delivery
Netherlands: Free shipping on orders of €100 or more (1–2 business days after dispatch).
European Union: Free shipping on orders of €250 or more to supported EU destinations (2–5 business days after dispatch).
International (Outside EU): Shipping is calculated at checkout (5–10 business days after dispatch). Any local customs duties or import taxes are the responsibility of the buyer.' || char(10) || char(10) ||
  ltrim(substr(json_extract(data,'$.deliveryText'),instr(json_extract(data,'$.deliveryText'),'after payment is confirmed.')+length('after payment is confirmed.')))),updated_at=unixepoch()*1000
WHERE id='main' AND instr(json_extract(data,'$.deliveryText'),'Orders are shipped from Amsterdam')=1 AND instr(json_extract(data,'$.deliveryText'),'dispatched within 2 business days')>0
AND instr(json_extract(data,'$.deliveryText'),'after payment is confirmed.')>0;
