#!/usr/bin/env python3
"""Sync verified FSA Food Hygiene Rating records from P06 (UK Public Data Engine).

Reads P06's production SQLite snapshot (read-only) for exact fhrsId keys declared
in src/data/venues.json and writes src/data/p06-fsa-snapshot.json with full
provenance (record_id, source_url, fetched_at_utc, content_hash).
"""

import json
import os
import sqlite3
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VENUES_PATH = ROOT / "src" / "data" / "venues.json"
OUT_PATH = ROOT / "src" / "data" / "p06-fsa-snapshot.json"


def resolve_db() -> Path:
    env_db = os.environ.get("P06_DATABASE")
    if env_db:
        return Path(env_db)
    local_app_data = os.environ.get("LOCALAPPDATA", "")
    return Path(local_app_data) / "P06" / "p06.sqlite3"


def main() -> int:
    venues = json.loads(VENUES_PATH.read_text(encoding="utf-8"))
    fhrs_ids = sorted({str(v["fhrsId"]) for v in venues if v.get("fhrsId")})
    record_ids = [f"food_standards_agency:{fid}" for fid in fhrs_ids]

    db_path = resolve_db()
    if not db_path.exists():
        print(f"ERROR: P06 database not found at {db_path}", file=sys.stderr)
        return 1

    conn = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
    cur = conn.cursor()

    placeholders = ",".join("?" for _ in record_ids)
    rows = cur.execute(
        f"SELECT record_id, content_hash, payload FROM records "
        f"WHERE kind = 'food_establishment' AND record_id IN ({placeholders})",
        record_ids,
    ).fetchall()
    conn.close()

    by_fhrs: dict[str, dict] = {}
    for record_id, content_hash, payload_str in rows:
        envelope = json.loads(payload_str)
        data = envelope.get("data", {})
        fid = str(data.get("fhrs_id", ""))
        if not fid:
            continue
        by_fhrs[fid] = {
            "recordId": record_id,
            "fhrsId": fid,
            "businessName": data.get("business_name"),
            "businessType": data.get("business_type"),
            "postcode": data.get("postcode"),
            "schemeType": data.get("scheme_type"),
            "ratingValue": data.get("rating_value"),
            "ratingDate": data.get("rating_date"),
            "newRatingPending": bool(data.get("new_rating_pending")),
            "sourceUrl": envelope.get("source_url"),
            "fetchedAtUtc": envelope.get("fetched_at_utc"),
            "contentHash": content_hash,
        }

    missing = [fid for fid in fhrs_ids if fid not in by_fhrs]
    snapshot = {
        "syncedAtUtc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "sourceEngine": "P06 UK Public Data Engine (v1.0.0 food_establishment)",
        "attribution": "Contains public sector information licensed under the Open Government Licence v3.0 from the Food Standards Agency.",
        "matchedCount": len(by_fhrs),
        "records": dict(sorted(by_fhrs.items())),
    }
    OUT_PATH.write_text(json.dumps(snapshot, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print(f"Synced {len(by_fhrs)}/{len(fhrs_ids)} P06 FSA records -> {OUT_PATH}")
    if missing:
        print(f"WARNING: missing fhrs_ids in P06: {missing}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
