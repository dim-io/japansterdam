-- Deduplication crosses pilot boundaries, unlike the original (pilot_id, item_id) key.
CREATE INDEX IF NOT EXISTS radar_seen_by_item ON radar_seen(item_id);
