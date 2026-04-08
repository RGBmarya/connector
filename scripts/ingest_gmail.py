#!/usr/bin/env python3
"""Gmail ingestion script for Connector.

Fetches emails via Gmail API and outputs structured JSON for the Node.js sync engine.
All state (tokens, watermarks) is passed in via environment variables / CLI args.

Usage:
  python3 ingest_gmail.py --auth-url          # Print OAuth URL
  python3 ingest_gmail.py --exchange-code CODE # Exchange auth code for token
  python3 ingest_gmail.py --test              # Test connection
  python3 ingest_gmail.py --sync [--watermark HISTORY_ID]  # Run sync
"""

import argparse
import json
import os
import sys
from email.utils import parseaddr, getaddresses
from datetime import datetime, timezone

SCOPES = ["https://www.googleapis.com/auth/gmail.readonly"]


def get_credentials():
    """Load credentials from GMAIL_CREDENTIALS env var."""
    creds_json = os.environ.get("GMAIL_CREDENTIALS")
    if not creds_json:
        raise RuntimeError("GMAIL_CREDENTIALS environment variable not set")
    return json.loads(creds_json)


def get_token():
    """Load token from GMAIL_TOKEN env var."""
    token_json = os.environ.get("GMAIL_TOKEN")
    if not token_json:
        raise RuntimeError("GMAIL_TOKEN environment variable not set")
    return json.loads(token_json)


def cmd_auth_url():
    """Generate OAuth2 authorization URL."""
    from google_auth_oauthlib.flow import InstalledAppFlow

    creds = get_credentials()
    flow = InstalledAppFlow.from_client_config(creds, SCOPES)
    flow.redirect_uri = "urn:ietf:wg:oauth:2.0:oob"
    auth_url, _ = flow.authorization_url(prompt="consent")
    print(auth_url)


def cmd_exchange_code(code: str):
    """Exchange authorization code for token."""
    from google_auth_oauthlib.flow import InstalledAppFlow

    creds = get_credentials()
    flow = InstalledAppFlow.from_client_config(creds, SCOPES)
    flow.redirect_uri = "urn:ietf:wg:oauth:2.0:oob"
    flow.fetch_token(code=code)
    token_data = {
        "token": flow.credentials.token,
        "refresh_token": flow.credentials.refresh_token,
        "token_uri": flow.credentials.token_uri,
        "client_id": flow.credentials.client_id,
        "client_secret": flow.credentials.client_secret,
        "scopes": list(flow.credentials.scopes or []),
    }
    print(json.dumps(token_data))


def cmd_test():
    """Test Gmail connection."""
    from google.oauth2.credentials import Credentials
    from googleapiclient.discovery import build

    token_data = get_token()
    creds = Credentials(
        token=token_data["token"],
        refresh_token=token_data.get("refresh_token"),
        token_uri=token_data.get("token_uri", "https://oauth2.googleapis.com/token"),
        client_id=token_data.get("client_id"),
        client_secret=token_data.get("client_secret"),
    )
    service = build("gmail", "v1", credentials=creds)
    profile = service.users().getProfile(userId="me").execute()
    print(json.dumps({"ok": True, "email": profile["emailAddress"]}))


def cmd_sync(watermark: str | None = None):
    """Sync emails and output contacts + interactions as JSON."""
    from google.oauth2.credentials import Credentials
    from googleapiclient.discovery import build

    token_data = get_token()
    creds = Credentials(
        token=token_data["token"],
        refresh_token=token_data.get("refresh_token"),
        token_uri=token_data.get("token_uri", "https://oauth2.googleapis.com/token"),
        client_id=token_data.get("client_id"),
        client_secret=token_data.get("client_secret"),
    )
    service = build("gmail", "v1", credentials=creds)

    # Get user's email for direction detection
    profile = service.users().getProfile(userId="me").execute()
    my_email = profile["emailAddress"].lower()

    contacts = {}  # email -> {name, email, identifier}
    interactions = []

    # Fetch messages
    page_token = None
    fetched = 0
    max_messages = 2000  # Limit for initial sync

    while fetched < max_messages:
        result = (
            service.users()
            .messages()
            .list(
                userId="me",
                maxResults=100,
                pageToken=page_token,
                q="in:sent OR in:inbox",
            )
            .execute()
        )

        messages = result.get("messages", [])
        if not messages:
            break

        for msg_stub in messages:
            try:
                msg = (
                    service.users()
                    .messages()
                    .get(
                        userId="me",
                        id=msg_stub["id"],
                        format="metadata",
                        metadataHeaders=["From", "To", "Cc", "Subject", "Date"],
                    )
                    .execute()
                )

                headers = {h["name"].lower(): h["value"] for h in msg.get("payload", {}).get("headers", [])}
                from_header = headers.get("from", "")
                to_header = headers.get("to", "")
                cc_header = headers.get("cc", "")
                subject = headers.get("subject", "")
                snippet = msg.get("snippet", "")
                internal_date = int(msg.get("internalDate", 0))
                timestamp = datetime.fromtimestamp(internal_date / 1000, tz=timezone.utc).isoformat()

                # Parse addresses
                from_name, from_email = parseaddr(from_header)
                from_email = from_email.lower()
                is_outbound = from_email == my_email

                # Collect all addresses in this message
                all_addresses = getaddresses([to_header, cc_header])
                if not is_outbound:
                    all_addresses = [(from_name, from_email)]

                for name, email in all_addresses:
                    email = email.lower().strip()
                    if not email or email == my_email or "@" not in email:
                        continue
                    if email not in contacts:
                        contacts[email] = {
                            "email": email,
                            "name": name or email.split("@")[0],
                            "identifier": email,
                        }
                    elif name and not contacts[email].get("name"):
                        contacts[email]["name"] = name

                    interactions.append({
                        "contactIdentifier": email,
                        "direction": "outbound" if is_outbound else "inbound",
                        "subject": subject,
                        "snippet": snippet[:200],
                        "timestamp": timestamp,
                        "sourceMessageId": msg_stub["id"],
                    })

                fetched += 1
            except Exception as e:
                sys.stderr.write(f"Error processing message {msg_stub['id']}: {e}\n")
                continue

        page_token = result.get("nextPageToken")
        if not page_token:
            break

    # Get new history ID for next watermark
    history_id = profile.get("historyId", "")

    output = {
        "contacts": list(contacts.values()),
        "interactions": interactions,
        "nextWatermark": str(history_id),
    }
    print(json.dumps(output))


def main():
    parser = argparse.ArgumentParser(description="Gmail ingestion for Connector")
    parser.add_argument("--auth-url", action="store_true", help="Print OAuth URL")
    parser.add_argument("--exchange-code", type=str, help="Exchange auth code for token")
    parser.add_argument("--test", action="store_true", help="Test connection")
    parser.add_argument("--sync", action="store_true", help="Run sync")
    parser.add_argument("--watermark", type=str, help="History ID watermark for incremental sync")
    args = parser.parse_args()

    if args.auth_url:
        cmd_auth_url()
    elif args.exchange_code:
        cmd_exchange_code(args.exchange_code)
    elif args.test:
        cmd_test()
    elif args.sync:
        cmd_sync(args.watermark)
    else:
        parser.print_help()


if __name__ == "__main__":
    main()
