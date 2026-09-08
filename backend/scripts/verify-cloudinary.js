// Cloudinary Verification Script
// Run: node scripts/verify-cloudinary.js
//
// Checks the SAME env vars the app actually uses (src/services/cloudinary.js):
// CLOUDINARY_NAME / CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET.

import { v2 as cloudinary } from 'cloudinary';
import dotenv from 'dotenv';

dotenv.config();

const CLOUDINARY_NAME = process.env.CLOUDINARY_NAME;
const CLOUDINARY_API_KEY = process.env.CLOUDINARY_API_KEY;
const CLOUDINARY_API_SECRET = process.env.CLOUDINARY_API_SECRET;

console.log('=== Cloudinary Verification ===\n');

if (!CLOUDINARY_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
  console.log('❌ MISSING CREDENTIALS:');
  console.log('   CLOUDINARY_NAME:', CLOUDINARY_NAME || 'NOT SET');
  console.log('   CLOUDINARY_API_KEY:', CLOUDINARY_API_KEY ? 'SET' : 'NOT SET');
  console.log('   CLOUDINARY_API_SECRET:', CLOUDINARY_API_SECRET ? 'SET' : 'NOT SET');
  console.log('\n💡 Add these to your .env / Render environment:');
  console.log('   CLOUDINARY_NAME=your_cloud_name');
  console.log('   CLOUDINARY_API_KEY=your_cloudinary_key');
  console.log('   CLOUDINARY_API_SECRET=your_cloudinary_secret');
  process.exit(1);
}

console.log('✅ Credentials found');
console.log('   CLOUDINARY_NAME:', CLOUDINARY_NAME);
console.log('   CLOUDINARY_API_KEY:', CLOUDINARY_API_KEY.substring(0, 4) + '...');
console.log('   CLOUDINARY_API_SECRET:', CLOUDINARY_API_SECRET.substring(0, 4) + '...\n');

cloudinary.config({
  cloud_name: CLOUDINARY_NAME,
  api_key: CLOUDINARY_API_KEY,
  api_secret: CLOUDINARY_API_SECRET
});

cloudinary.api
  .ping()
  .then((res) => {
    console.log('✅ Cloudinary API connection successful —', res.status || 'ok');
    console.log('\n=== VERIFICATION COMPLETE ===');
  })
  .catch((error) => {
    console.log('❌ Cloudinary connection failed:');
    console.log('   Error:', error.message || error);
    console.log('\n💡 Check CLOUDINARY_NAME / CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET.');
    process.exit(1);
  });
