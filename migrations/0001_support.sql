CREATE TABLE shipsite_contact_messages(id TEXT PRIMARY KEY,path TEXT,payload TEXT,created_at TEXT);
CREATE TABLE shipsite_events(id TEXT PRIMARY KEY,name TEXT,path TEXT,sid TEXT,props TEXT,created_at TEXT);
CREATE TABLE throttle(visitor TEXT PRIMARY KEY,n INTEGER,expires INTEGER);
