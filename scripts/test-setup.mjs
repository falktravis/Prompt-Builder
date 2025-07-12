#!/usr/bin/env node

import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

const dataDir = path.resolve(process.cwd(), 'data');
const backupDir = path.resolve(process.cwd(), 'data-backup');

/**
 * Simple test setup script that:
 * 1. Backs up all files in the data folder to data-backup
 * 2. Removes all files from data folder
 * 3. Runs npm run db:init to create fresh database
 */

console.log('🧪 Setting up test environment...');

try {
  // Step 1: Create backup directory if it doesn't exist
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
    console.log('📁 Created backup directory');
  }

  // Step 2: Backup all files from data directory
  if (fs.existsSync(dataDir)) {
    const files = fs.readdirSync(dataDir);
    
    if (files.length > 0) {
      console.log('💾 Backing up data files...');
      
      for (const file of files) {
        const srcPath = path.join(dataDir, file);
        const destPath = path.join(backupDir, file);
        
        // Only backup files, not directories
        if (fs.statSync(srcPath).isFile()) {
          fs.copyFileSync(srcPath, destPath);
          console.log(`   ✓ Backed up ${file}`);
        }
      }
    }
    
    // Step 3: Remove all files from data directory
    console.log('🗑️  Clearing data directory...');
    for (const file of files) {
      const filePath = path.join(dataDir, file);
      if (fs.statSync(filePath).isFile()) {
        fs.unlinkSync(filePath);
        console.log(`   ✓ Removed ${file}`);
      }
    }
  }

  // Step 4: Run npm run db:init to create fresh database
  console.log('🔄 Initializing fresh database...');
  execSync('npm run db:init', { stdio: 'inherit' });

  console.log('✅ Test environment setup complete!');
  console.log('📁 Original data backed up to data-backup/');
  console.log('🆕 Fresh database created in data/');

} catch (error) {
  console.error('❌ Test setup failed:', error.message);
  process.exit(1);
} 