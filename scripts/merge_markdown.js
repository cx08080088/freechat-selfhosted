#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'docs');
const OUT_FILE = path.join(OUT_DIR, 'ALL_MARKDOWN_COMBINED.md');
const EXCLUDE_DIRS = new Set(['.git', 'node_modules', 'dist', 'build', 'uploads', '.vscode']);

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

function getType(relPath) {
  const parts = relPath.split(path.sep);
  if (parts.length <= 1) return 'root';
  return parts[0] || 'root';
}

function formatDate(ms) {
  const d = new Date(ms);
  return d.toISOString().replace('T', ' ').replace(/\.\d+Z$/, '');
}

function ensureOut() {
  if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true });
}

function main() {
  console.log('Scanning repository for .md files...');
  const files = walk(ROOT).filter(f => path.resolve(f) !== path.resolve(__filename));
  console.log(`Found ${files.length} markdown files.`);

  const groups = Object.create(null);
  for (const file of files) {
    const rel = path.relative(ROOT, file);
    const stat = fs.statSync(file);
    const type = getType(rel);
    if (!groups[type]) groups[type] = [];
    groups[type].push({ path: rel, mtimeMs: stat.mtimeMs });
  }

  // sort types alphabetically, files by mtime descending (newest first)
  const types = Object.keys(groups).sort();

  let out = '';
  out += `# ALL MARKDOWN COMBINED\n\n`;
  out += `Generated: ${new Date().toISOString()}\n\n`;

  for (const type of types) {
    out += `## Type: ${type} (files: ${groups[type].length})\n\n`;
    groups[type].sort((a, b) => b.mtimeMs - a.mtimeMs);
    for (const f of groups[type]) {
      const p = path.join(ROOT, f.path);
      let content = '';
      try {
        content = fs.readFileSync(p, 'utf8');
      } catch (err) {
        content = `> Could not read file: ${err.message}`;
      }
      out += `### File: ${f.path}  \n`;
      out += `Last Modified: ${formatDate(f.mtimeMs)}\n\n`;
      out += '---\n\n';
      out += content.trim() + '\n\n';
      out += '---\n\n';
    }
  }

  ensureOut();
  fs.writeFileSync(OUT_FILE, out, 'utf8');
  console.log('Wrote combined markdown to', OUT_FILE);
}

if (require.main === module) {
  main();
}
