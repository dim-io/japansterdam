// Keep the item_id cursor on its ordered primary index instead of sorting every scored row per page.
// Unary + excludes the low-selectivity state index from SQLite's planner for these two queries.
export const selectPage = "SELECT rowid AS rid,item_id,input,result FROM radar_deal_ratings WHERE +state='scored' AND item_id>? AND COALESCE(json_extract(result,'$.weights'),0)<>5 ORDER BY item_id LIMIT 40";
// Probe at most 40 rowids. Check identity and original result to protect concurrent updates.
export const applyPage = `UPDATE radar_deal_ratings AS r SET result=json_extract(j.value,'$[2]') FROM json_each(?) AS j WHERE r.rowid=json_extract(j.value,'$[0]') AND r.item_id=json_extract(j.value,'$[3]') AND r.result=json_extract(j.value,'$[1]') AND +r.state='scored' RETURNING item_id`;
