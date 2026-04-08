#!/usr/bin/env python3
"""iMessage ingestion script for Connector.

Reads the macOS iMessage SQLite database and outputs structured JSON
for the Node.js sync engine.

Usage:
  python3 ingest_imessage.py --test                    # Test database access
  python3 ingest_imessage.py --sync [--watermark ROWID] # Run sync
"""

import argparse
import json
import os
import sqlite3
import sys
from datetime import datetime, timezone
from pathlib import Path

# macOS iMessage database path
CHAT_DB_PATH = os.path.expanduser("~/Library/Messages/chat.db")

# Apple Core Data epoch offset (2001-01-01 -> Unix epoch)
APPLE_EPOCH_OFFSET = 978307200


def cmd_test():
    """Test if we can access the iMessage database."""
    db_path = Path(CHAT_DB_PATH)
    if not db_path.exists():
        print(json.dumps({"ok": False, "error": f"Database not found at {CHAT_DB_PATH}"}))
        return

    try:
        conn = sqlite3.connect(f"file:{CHAT_DB_PATH}?mode=ro", uri=True)
        cursor = conn.cursor()
        cursor.execute("SELECT COUNT(*) FROM message")
        count = cursor.fetchone()[0]
        conn.close()
        print(json.dumps({"ok": True, "messageCount": count}))
    except sqlite3.OperationalError as e:
        print(json.dumps({
            "ok": False,
            "error": f"Cannot access database: {e}. Grant Full Disk Access to Terminal in System Settings.",
        }))


def normalize_phone(phone: str) -> str:
    """Normalize phone number to E.164-ish format."""
    digits = "".join(c for c in phone if c.isdigit() or c == "+")
    if len(digits) == 10:
        return f"+1{digits}"
    if digits.startswith("+"):
        return digits
    return f"+{digits}"


def cmd_sync(watermark: str | None = None):
    """Sync iMessages and output contacts + interactions as JSON."""
    try:
        conn = sqlite3.connect(f"file:{CHAT_DB_PATH}?mode=ro", uri=True)
    except sqlite3.OperationalError as e:
        print(json.dumps({
            "contacts": [],
            "interactions": [],
            "nextWatermark": watermark or "0",
            "error": str(e),
        }))
        return

    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    # Build watermark condition
    min_rowid = int(watermark) if watermark else 0

    # Query messages with handle info
    query = """
        SELECT
            m.ROWID as message_rowid,
            m.text,
            m.date as core_data_date,
            m.is_from_me,
            h.id as handle_id,
            h.service
        FROM message m
        LEFT JOIN handle h ON m.handle_id = h.ROWID
        WHERE m.ROWID > ?
          AND m.text IS NOT NULL
          AND h.id IS NOT NULL
        ORDER BY m.ROWID ASC
        LIMIT 5000
    """

    cursor.execute(query, (min_rowid,))
    rows = cursor.fetchall()

    contacts = {}  # handle_id -> contact info
    interactions = []
    max_rowid = min_rowid

    for row in rows:
        handle_id = row["handle_id"]
        message_rowid = row["message_rowid"]
        text = row["text"] or ""
        is_from_me = bool(row["is_from_me"])
        core_data_date = row["core_data_date"]

        # Convert Apple Core Data timestamp to ISO 8601
        # Handle both nanosecond (modern) and second (older) formats
        if core_data_date and abs(core_data_date) > 1e15:
            # Nanoseconds
            unix_ts = core_data_date / 1_000_000_000 + APPLE_EPOCH_OFFSET
        elif core_data_date:
            # Seconds (older macOS versions)
            unix_ts = core_data_date + APPLE_EPOCH_OFFSET
        else:
            unix_ts = 0

        try:
            timestamp = datetime.fromtimestamp(unix_ts, tz=timezone.utc).isoformat()
        except (OSError, ValueError):
            continue

        # Determine if handle is email or phone
        is_email = "@" in handle_id
        contact_info = {
            "identifier": handle_id,
            "name": handle_id,  # Will be enriched later from Contacts.app
        }
        if is_email:
            contact_info["email"] = handle_id.lower()
        else:
            contact_info["phone"] = normalize_phone(handle_id)

        if handle_id not in contacts:
            contacts[handle_id] = contact_info

        interactions.append({
            "contactIdentifier": handle_id,
            "direction": "outbound" if is_from_me else "inbound",
            "snippet": text[:200],
            "timestamp": timestamp,
            "sourceMessageId": str(message_rowid),
        })

        max_rowid = max(max_rowid, message_rowid)

    conn.close()

    output = {
        "contacts": list(contacts.values()),
        "interactions": interactions,
        "nextWatermark": str(max_rowid),
    }
    print(json.dumps(output))


def main():
    parser = argparse.ArgumentParser(description="iMessage ingestion for Connector")
    parser.add_argument("--test", action="store_true", help="Test database access")
    parser.add_argument("--sync", action="store_true", help="Run sync")
    parser.add_argument("--watermark", type=str, help="ROWID watermark for incremental sync")
    args = parser.parse_args()

    if args.test:
        cmd_test()
    elif args.sync:
        cmd_sync(args.watermark)
    else:
        parser.print_help()


if __name__ == "__main__":
    main()
