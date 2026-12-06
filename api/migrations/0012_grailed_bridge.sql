CREATE TABLE grailed_settings (
 id TEXT PRIMARY KEY CHECK(id='main'), token_hash TEXT NOT NULL DEFAULT '',
 enabled INTEGER NOT NULL DEFAULT 0, task_id TEXT NOT NULL DEFAULT '', dispatch_after INTEGER NOT NULL DEFAULT 0, last_contact INTEGER, created_at INTEGER NOT NULL
);
INSERT INTO grailed_settings(id,created_at) VALUES('main',0);
CREATE TABLE grailed_links (
 slug TEXT PRIMARY KEY, listing_url TEXT NOT NULL DEFAULT '', listing_id TEXT UNIQUE,
 usd_price REAL, state TEXT NOT NULL DEFAULT 'unverified', checked_at INTEGER,
 error TEXT NOT NULL DEFAULT '', updated_at INTEGER NOT NULL
);
CREATE TABLE grailed_jobs (
 id TEXT PRIMARY KEY, slug TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('check','delist','draft')),
 listing_url TEXT NOT NULL DEFAULT '', payload TEXT NOT NULL DEFAULT '{}',
 state TEXT NOT NULL DEFAULT 'queued', attempts INTEGER NOT NULL DEFAULT 0,
 lease TEXT, lease_until INTEGER, detail TEXT NOT NULL DEFAULT '',
 created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX grailed_jobs_queue ON grailed_jobs(state,created_at);
CREATE UNIQUE INDEX grailed_one_pending ON grailed_jobs(slug,kind,listing_url) WHERE state IN ('queued','running');

CREATE TRIGGER grailed_product_unavailable AFTER UPDATE OF data ON products
WHEN (COALESCE(json_extract(NEW.data,'$.sold'),0)=1 OR COALESCE(json_extract(NEW.data,'$.active'),1)=0)
AND EXISTS(SELECT 1 FROM grailed_links WHERE slug=NEW.slug AND listing_url!='')
BEGIN
 INSERT OR IGNORE INTO grailed_jobs(id,slug,kind,listing_url,created_at,updated_at)
 SELECT lower(hex(randomblob(16))),NEW.slug,'delist',listing_url,CAST(strftime('%s','now') AS INTEGER)*1000,CAST(strftime('%s','now') AS INTEGER)*1000
 FROM grailed_links WHERE slug=NEW.slug AND state NOT IN ('delisted','sold');
END;

CREATE TRIGGER grailed_product_deleted AFTER DELETE ON products BEGIN
 INSERT OR IGNORE INTO grailed_jobs(id,slug,kind,listing_url,created_at,updated_at)
 SELECT lower(hex(randomblob(16))),OLD.slug,'delist',listing_url,CAST(strftime('%s','now') AS INTEGER)*1000,CAST(strftime('%s','now') AS INTEGER)*1000
 FROM grailed_links WHERE slug=OLD.slug AND listing_url!='' AND state NOT IN ('delisted','sold');
END;

CREATE TRIGGER grailed_reactivation_guard BEFORE UPDATE OF data ON products
WHEN COALESCE(json_extract(NEW.data,'$.sold'),0)=0 AND COALESCE(json_extract(NEW.data,'$.active'),1)=1
AND EXISTS(SELECT 1 FROM grailed_jobs WHERE slug=NEW.slug AND kind='delist' AND state='running')
BEGIN SELECT RAISE(ABORT,'grailed_removal_running'); END;
