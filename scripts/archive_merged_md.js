#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const ARCHIVE_ROOT = path.join(ROOT, 'docs', 'merged_archived');
const EXCLUDE_DIRS = new Set(['.git', 'node_modules', 'dist', 'build', 'uploads', '.vscode', 'docs']);

function walk(dir) {
  const results = [];
  const list = fs.readdirSync(dir, { withFileTypes: true });
  for (const dirent of list) {
    const name = dirent.name;
    if (EXCLUDE_DIRS.has(name)) continue;
    const full = path.join(dir, name);
    if (dirent.isDirectory()) {
      results.push(...walk(full));
    } else if (dirent.isFile() && name.toLowerCase().endsWith('.md')) {
      results.push(full);
    }
  }
  return results;
}

function ensureDirExists(p) {
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
}

function archive() {
  console.log('Scanning for .md files to archive...');
  const files = walk(ROOT).filter(f => path.resolve(f) !== path.resolve(__filename));
  // exclude the combined file if present
  const combined = path.join(ROOT, 'docs', 'ALL_MARKDOWN_COMBINED.md');
  const toMove = files.filter(f => path.resolve(f) !== path.resolve(combined));
  console.log(`Found ${toMove.length} markdown files to archive.`);

  let moved = 0;
  for (const src of toMove) {
    const rel = path.relative(ROOT, src);
    const dest = path.join(ARCHIVE_ROOT, rel);
    const destDir = path.dirname(dest);
    ensureDirExists(destDir);
    try {
      fs.renameSync(src, dest);
      moved++;
      console.log('Moved:', rel);
    } catch (err) {
      console.error('Failed to move', rel, err.message);
    }
  }

  console.log(`Archived ${moved} files to ${ARCHIVE_ROOT}`);
}

if (require.main === module) archive();
