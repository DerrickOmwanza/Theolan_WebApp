#!/usr/bin/env node

/**
 * Find (and optionally remove) Cloudinary assets that nothing in the database
 * points at — orphans. Audit #131.
 *
 * WHY THEY EXIST: before #131 an upload could succeed and the row save then fail;
 * deleting a gallery VIDEO never actually removed it; replacing a gallery photo's
 * URL, or pasting a new URL onto a product, left the old file behind. Nothing
 * pruned any of it, and Cloudinary's free tier is metered on storage and bandwidth.
 *
 * USAGE (run on the server, from backend/, where the credentials are):
 *
 *   node scripts/cloudinary-orphans.js                    # REPORT ONLY (the default)
 *   node scripts/cloudinary-orphans.js --json=orphans.json   # also write the list to a file
 *   node scripts/cloudinary-orphans.js --min-age-hours=24    # ignore anything newer (default 1)
 *   node scripts/cloudinary-orphans.js --prefix=theolan/     # only assets whose id starts with this
 *   node scripts/cloudinary-orphans.js --delete --yes        # actually delete the images/videos listed
 *   (combine them: --prefix=theolan/ --delete --yes deletes only that subset)
 *
 * On the production server prefix the command with
 *   NODE_OPTIONS=--no-network-family-autoselection
 * exactly as deploy/deploy.sh does, or the database connection times out.
 *
 * SAFETY:
 *  - Report-only unless BOTH --delete and --yes are given.
 *  - Never deletes `raw` assets (the emailed quotation/invoice PDFs are customer
 *    records); they are reported, not removable from here.
 *  - Skips anything younger than the minimum age: an upload lands in Cloudinary a
 *    moment BEFORE its row is saved, so a new asset with no row is a request in flight.
 *  - Re-checks the database for each asset immediately before deleting it.
 *  - Reads credentials from the environment only; prints none of them.
 */

import 'dotenv/config';
import fs from 'fs';
import cloudinary from '../src/services/cloudinary.js';
import { db } from '../src/config/database.js';
import ProductModel from '../src/models/productModel.js';
import { parseCloudinaryUrl, assetKey, referencedAssetKeys, findOrphans } from '../src/services/cloudinaryAssets.js';

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const value = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};

const DO_DELETE = flag('delete') && flag('yes');
const MIN_AGE_HOURS = Number(value('min-age-hours', '1'));
const JSON_OUT = value('json', null);
const PREFIX = value('prefix', '');

const mb = (bytes) => `${(bytes / 1048576).toFixed(2)} MB`;

/** Every asset in the account, one resource type at a time (the Admin API pages at 500). */
const listAll = async (resourceType) => {
  const all = [];
  let cursor;
  do {
    const page = await cloudinary.api.resources({
      resource_type: resourceType,
      type: 'upload',
      max_results: 500,
      ...(cursor ? { next_cursor: cursor } : {})
    });
    for (const r of page.resources) {
      all.push({ resource_type: resourceType, public_id: r.public_id, bytes: r.bytes || 0, created_at: r.created_at, format: r.format });
    }
    cursor = page.next_cursor;
  } while (cursor);
  return all;
};

const main = async () => {
  if (!process.env.CLOUDINARY_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
    console.error('Cloudinary credentials are not set in this environment.');
    process.exit(1);
  }

  console.log(DO_DELETE ? '*** DELETE MODE ***\n' : 'Report only — nothing will be changed.\n');

  // --- What the database refers to ---
  const [products, gallery, documents] = await Promise.all([
    db('products').select('image_url'),
    db('gallery_photos').select('image_url'),
    db('order_documents').select('pdf_url')
  ]);
  const urls = [...products.map((r) => r.image_url), ...gallery.map((r) => r.image_url), ...documents.map((r) => r.pdf_url)];
  const referenced = referencedAssetKeys(urls);
  console.log(`Database: ${products.length} products, ${gallery.length} gallery photos, ${documents.length} documents`);
  console.log(`          ${referenced.size} distinct Cloudinary assets referenced\n`);

  // --- What Cloudinary holds ---
  const listed = [];
  for (const type of ['image', 'video', 'raw']) {
    const items = await listAll(type);
    listed.push(...items);
    console.log(`Cloudinary ${type.padEnd(5)}: ${String(items.length).padStart(4)} assets, ${mb(items.reduce((s, r) => s + r.bytes, 0))}`);
  }
  const listedKeys = new Set(listed.map((r) => assetKey(r.resource_type, r.public_id)));
  console.log();

  // --- Orphans ---
  const orphans = findOrphans(listed, referenced, { minAgeMs: MIN_AGE_HOURS * 3600 * 1000 })
    .filter((o) => o.public_id.startsWith(PREFIX))
    .sort((a, b) => b.bytes - a.bytes);

  const byType = {};
  for (const o of orphans) {
    byType[o.resource_type] ??= { count: 0, bytes: 0 };
    byType[o.resource_type].count++;
    byType[o.resource_type].bytes += o.bytes;
  }

  console.log(`ORPHANS (nothing in the database points at them, older than ${MIN_AGE_HOURS}h${PREFIX ? `, id starts with "${PREFIX}"` : ''}):`);
  if (orphans.length === 0) {
    console.log('  none\n');
  } else {
    for (const [type, t] of Object.entries(byType)) {
      console.log(`  ${type.padEnd(5)}: ${String(t.count).padStart(4)} assets, ${mb(t.bytes)}`);
    }
    console.log('\n  largest first:');
    for (const o of orphans.slice(0, 20)) {
      console.log(`  ${o.resource_type.padEnd(5)} ${mb(o.bytes).padStart(10)}  ${String(o.created_at).slice(0, 10)}  ${o.public_id}`);
    }
    if (orphans.length > 20) console.log(`  … and ${orphans.length - 20} more (use --json=file to get the full list)`);
    console.log();
  }

  // --- The other direction: the database points at something Cloudinary does not have ---
  const dangling = [];
  for (const [table, rows, column] of [['products', products, 'image_url'], ['gallery_photos', gallery, 'image_url'], ['order_documents', documents, 'pdf_url']]) {
    for (const row of rows) {
      const parsed = parseCloudinaryUrl(row[column]);
      if (!parsed) continue;
      const bare = parsed.publicId.replace(/\.[a-z0-9]{2,5}$/i, '');
      const found = listedKeys.has(assetKey(parsed.resourceType, parsed.publicId)) ||
        (parsed.resourceType === 'raw' && (listedKeys.has(assetKey('raw', bare)) || listedKeys.has(assetKey('raw', `${bare}.pdf`))));
      if (!found) dangling.push({ table, publicId: parsed.publicId, resourceType: parsed.resourceType });
    }
  }
  console.log(`DANGLING (a row points at an asset Cloudinary does not have — would show as a broken image): ${dangling.length}`);
  for (const d of dangling.slice(0, 10)) console.log(`  ${d.table}: ${d.resourceType} ${d.publicId}`);
  console.log();

  if (JSON_OUT) {
    fs.writeFileSync(JSON_OUT, JSON.stringify({ generated_at: new Date().toISOString(), min_age_hours: MIN_AGE_HOURS, orphans, dangling }, null, 2));
    console.log(`Wrote ${JSON_OUT}\n`);
  }

  // --- Delete (only with --delete --yes) ---
  if (!DO_DELETE) {
    if (orphans.length) console.log('To remove the image/video orphans:  node scripts/cloudinary-orphans.js --delete --yes');
    return;
  }

  const removable = orphans.filter((o) => o.resource_type !== 'raw');
  const skippedRaw = orphans.length - removable.length;
  let deleted = 0;
  let kept = 0;
  let failed = 0;
  let freed = 0;

  for (const o of removable) {
    // The report may be minutes old: look again right before deleting.
    const stillUsed = await ProductModel.countImageReferences(o.public_id);
    if (stillUsed > 0) {
      kept++;
      console.log(`  kept    ${o.resource_type} ${o.public_id} (referenced since the report)`);
      continue;
    }
    const res = await cloudinary.uploader.destroy(o.public_id, { resource_type: o.resource_type, invalidate: true });
    if (res.result === 'ok') {
      deleted++;
      freed += o.bytes;
      console.log(`  deleted ${o.resource_type} ${o.public_id}`);
    } else {
      failed++;
      console.log(`  FAILED  ${o.resource_type} ${o.public_id} → ${res.result}`);
    }
  }

  console.log(`\nDeleted ${deleted} (${mb(freed)} freed), kept ${kept}, failed ${failed}${skippedRaw ? `, left ${skippedRaw} raw document(s) alone` : ''}.`);
};

main()
  .catch((error) => {
    console.error('Failed:', error.message);
    process.exitCode = 1;
  })
  .finally(() => db.destroy());
