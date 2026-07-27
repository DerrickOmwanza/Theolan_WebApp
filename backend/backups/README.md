# Data backups

Point-in-time snapshots of the tables that were rebuilt **by hand** after the
June 2026 Render → Neon migration. If the database is ever lost again, these
turn a multi-hour reconstruction into a few minutes of restoring.

| File | Table | Rows |
|---|---|---|
| `products_2026-07-27.sql` | `products` | 24 |
| `product_rates_2026-07-27.sql` | `product_rates` | 24 |
| `gallery_photos_2026-07-27.sql` | `gallery_photos` | 63 |
| `settings_2026-07-27.sql` | `settings` | 2 |

## Restore order — this matters

1. **Run all migrations first** (`npm run migrate:latest`). These files contain
   data only; they assume the schema already exists.
2. **`products`** — must come before rates.
3. **`product_rates`** — `product_id` is a foreign key to `products.id`, so this
   fails if products aren't loaded yet.
4. **`settings`** — independent, any time.
5. **`gallery_photos`** — independent of the above, BUT see the warning below.

## ⚠️ `gallery_photos.uploaded_by` will break a naive restore

That column is a NOT NULL foreign key to `users.id`. User accounts are **not**
backed up here (no source of truth exists for password hashes), so after a
rebuild those UUIDs won't exist and every insert will fail.

Before restoring the gallery, either:

- recreate the admin account and check whether its `id` matches the value in the
  file, or
- find-and-replace `uploaded_by` in the file with the new admin's UUID:

```sql
SELECT id, name, phone FROM users WHERE role = 'admin';
```

## Known gotcha with TablePlus exports

These files were originally exported from an **ad-hoc query result**, which made
TablePlus write `INSERT INTO "untitled_schema"."untitled_name"` — valid SQL that
targets a table which does not exist, so the restore would have failed at the
worst possible moment. The files were corrected by hand, and a UTF-8 BOM (which
makes `psql` throw a syntax error on the first statement) was stripped.

**When re-exporting, right-click the TABLE in the sidebar and export from there**
rather than exporting a query result — that produces the correct table name. And
always open the file afterwards to confirm the header and row count.

## Keeping these current

They are snapshots, not live backups. Re-export after any significant catalogue
change — new products, pricing updates, a batch of gallery uploads — or they
quietly drift out of date. Name new files with the export date and delete the
superseded ones.
