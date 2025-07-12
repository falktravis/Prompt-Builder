#!/usr/bin/env node

import fs from 'fs';
import path from 'path';

const dataDir = path.resolve(process.cwd(), 'data');
const backupDir = path.resolve(process.cwd(), 'data-backup');

/**
 * Simple restore script that:
 * 1. Removes all files from data folder
 * 2. Restores all files from data-backup folder
 */

console.log('🔄 Restoring data from backup...');

try {
  // Step 1: Check if backup directory exists
  if (!fs.existsSync(backupDir)) {
    console.log('❌ No backup directory found. Nothing to restore.');
    process.exit(1);
  }

  // Step 2: Create data directory if it doesn't exist
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
    console.log('📁 Created data directory');
  }

  // Step 3: Remove all files from data directory
  if (fs.existsSync(dataDir)) {
    const files = fs.readdirSync(dataDir);
    
    if (files.length > 0) {
      console.log('🗑️  Clearing current data directory...');
      for (const file of files) {
        const filePath = path.join(dataDir, file);
        if (fs.statSync(filePath).isFile()) {
          fs.unlinkSync(filePath);
          console.log(`   ✓ Removed ${file}`);
        }
      }
    }
  }

  // Step 4: Restore all files from backup directory
  const backupFiles = fs.readdirSync(backupDir);
  
  if (backupFiles.length > 0) {
    console.log('📦 Restoring backup files...');
    
    for (const file of backupFiles) {
      const srcPath = path.join(backupDir, file);
      const destPath = path.join(dataDir, file);
      
      // Only restore files, not directories
      if (fs.statSync(srcPath).isFile()) {
        fs.copyFileSync(srcPath, destPath);
        console.log(`   ✓ Restored ${file}`);
      }
    }
  } else {
    console.log('📭 No backup files found to restore.');
  }

  console.log('✅ Data restoration complete!');

} catch (error) {
  console.error('❌ Restore failed:', error.message);
  process.exit(1);
} 