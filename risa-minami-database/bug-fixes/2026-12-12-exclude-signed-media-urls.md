# Exclude signed media URLs from exports

- **Symptoms:** `all_videos.json` included temporary signed streaming URLs from raw extractor metadata.
- **Root cause:** The JSON export serialized every video database column.
- **Fix:** Omit `raw_metadata` from the JSON export while retaining it in the local database.
- **Verification:** Regenerate exports; confirm video records remain available and no `raw_metadata` field or signed streaming URL is present.
