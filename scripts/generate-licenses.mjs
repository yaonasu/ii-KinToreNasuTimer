import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const lockfilePath = path.join(rootDir, 'package-lock.json');
const rootPkgPath = path.join(rootDir, 'package.json');
const outputPath = path.join(rootDir, 'THIRD_PARTY_LICENSES.txt');

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function formatAuthor(authorField) {
  if (!authorField) return '';
  if (typeof authorField === 'string') return authorField.trim();
  if (typeof authorField === 'object' && authorField.name) {
    return authorField.email
      ? `${authorField.name} <${authorField.email}>`
      : String(authorField.name);
  }
  return '';
}

function extractLicenseType(pkgJson, lockEntry) {
  const raw = pkgJson?.license ?? lockEntry?.license;
  if (!raw) return 'UNKNOWN';
  if (typeof raw === 'string') return raw;
  if (typeof raw === 'object' && raw.type) return String(raw.type);
  return JSON.stringify(raw);
}

function findLicenseText(pkgDir) {
  if (!fs.existsSync(pkgDir)) return null;
  const entries = fs.readdirSync(pkgDir);
  const matchedFiles = [];

  for (const entry of entries) {
    if (/^(licen[cs]e|copying|notice)([._-].*)?$/i.test(entry)) {
      const fullPath = path.join(pkgDir, entry);
      if (fs.statSync(fullPath).isFile()) {
        matchedFiles.push(fs.readFileSync(fullPath, 'utf8').trim());
      }
    }
  }

  if (matchedFiles.length > 0) {
    return matchedFiles.join('\n\n---\n\n');
  }

  // Fallback: check README for license snippet if no dedicated license file exists
  const readmeName = entries.find((e) => /^readme(\.md|\.txt)?$/i.test(e));
  if (readmeName) {
    const readmePath = path.join(pkgDir, readmeName);
    if (fs.statSync(readmePath).isFile()) {
      const content = fs.readFileSync(readmePath, 'utf8');
      const match = content.match(/(^|\n)#{1,3}\s*Licen[cs]e[^\n]*\n([\s\S]{1,1200})/i);
      if (match) {
        return `[Extracted from ${readmeName}]\n${match[2].trim()}`;
      }
    }
  }

  return null;
}

// Version-specific metadata recovered from the previous license report (R09).
const licenseFallbacks = {
  "esbuild@0.28.2": {
    "license": "MIT",
    "author": "",
    "repository": "git+https://github.com/evanw/esbuild.git",
    "licenseText": "MIT License\n\nCopyright (c) 2020 Evan Wallace\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the \"Software\"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\nSOFTWARE."
  },
  "tsx@4.23.15": {
    "license": "MIT",
    "author": "Hiroki Osame <hiroki.osame@gmail.com>",
    "repository": "privatenumber/tsx",
    "licenseText": "MIT License\n\nCopyright (c) Hiroki Osame <hiroki.osame@gmail.com>\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the \"Software\"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\nSOFTWARE."
  },
  "@esbuild/linux-x64@0.28.2": {
    "license": "MIT",
    "author": "",
    "repository": "git+https://github.com/evanw/esbuild.git",
    "licenseText": null
  }
};

function main() {
  if (!fs.existsSync(lockfilePath)) {
    console.error('package-lock.json not found. Run npm install first.');
    process.exit(1);
  }

  const rootPkg = readJson(rootPkgPath);
  const lockfile = readJson(lockfilePath);
  const packages = lockfile.packages ?? {};

  const directRuntime = new Set(Object.keys(rootPkg.dependencies ?? {}));
  const directDev = new Set(Object.keys(rootPkg.devDependencies ?? {}));

  const runtimeEntries = [];
  const devEntries = [];
  const missingInfo = [];

  for (const [pkgKey, lockEntry] of Object.entries(packages)) {
    if (pkgKey === '') continue; // root project
    const pkgDir = path.join(rootDir, pkgKey);
    const pkgJsonPath = path.join(pkgDir, 'package.json');
    const pkgJson = fs.existsSync(pkgJsonPath) ? readJson(pkgJsonPath) : null;

    const inferredName = pkgKey.replace(/^.*node_modules\//, '');
    const name = pkgJson?.name ?? lockEntry.name ?? inferredName;
    const version = pkgJson?.version ?? lockEntry.version ?? 'unknown';
    const license = extractLicenseType(pkgJson, lockEntry);
    const fallback = licenseFallbacks[`${name}@${version}`];
    const author = formatAuthor(pkgJson?.author) || fallback?.author || '';
    const repository = (
      typeof pkgJson?.repository === 'string'
        ? pkgJson.repository
        : pkgJson?.repository?.url ?? pkgJson?.homepage ?? '') || fallback?.repository || '';
    const licenseText = findLicenseText(pkgDir) || fallback?.licenseText || null;

    const isDev = Boolean(lockEntry.dev);
    const isDirect = isDev ? directDev.has(name) : directRuntime.has(name);

    const record = {
      pkgKey,
      name,
      version,
      license,
      author,
      repository,
      licenseText,
      isDev,
      isDirect,
    };

    if (license === 'UNKNOWN' || !licenseText) {
      missingInfo.push(record);
    }

    if (isDev) {
      devEntries.push(record);
    } else {
      runtimeEntries.push(record);
    }
  }

  const sortByNameVersion = (a, b) =>
    a.name.localeCompare(b.name) || a.version.localeCompare(b.version);
  runtimeEntries.sort(sortByNameVersion);
  devEntries.sort(sortByNameVersion);

  const lines = [];
  lines.push('================================================================================');
  lines.push('ii-KinToreNasuTimer - Third-Party Licenses');
  lines.push('================================================================================');
  lines.push('');
  lines.push(`App Version: ${rootPkg.version}`);
  lines.push(`App License: ${rootPkg.license} (Copyright (c) 2026 八百茄子)`);
  lines.push(`Total Packages Audited: ${runtimeEntries.length + devEntries.length}`);
  lines.push(`  - Runtime Dependencies (direct + transitive): ${runtimeEntries.length}`);
  lines.push(`  - Build / Dev Dependencies (direct + transitive): ${devEntries.length}`);
  lines.push('');
  lines.push('Note on Font Assets:');
  lines.push('- Google Fonts: Outfit (SIL Open Font License 1.1)');
  lines.push('- Google Fonts: Zen Kaku Gothic New (SIL Open Font License 1.1)');
  lines.push('  Loaded via https://fonts.googleapis.com/ when online, with system font');
  lines.push('  fallbacks when offline.');
  lines.push('');

  const writeSection = (title, items) => {
    lines.push('================================================================================');
    lines.push(title);
    lines.push('================================================================================');
    lines.push('');
    for (const item of items) {
      lines.push(`Package: ${item.name}@${item.version}`);
      lines.push(`Dependency Type: ${item.isDirect ? 'Direct' : 'Transitive'} (${item.isDev ? 'dev' : 'runtime'})`);
      lines.push(`License: ${item.license}`);
      if (item.author) lines.push(`Author/Copyright: ${item.author}`);
      if (item.repository) lines.push(`Source: ${item.repository}`);
      lines.push('');
      if (item.licenseText) {
        lines.push(item.licenseText);
      } else {
        lines.push('[No dedicated LICENSE file found in package directory; license declared in package.json]');
      }
      lines.push('');
      lines.push('--------------------------------------------------------------------------------');
      lines.push('');
    }
  };

  writeSection('1. RUNTIME DEPENDENCIES (BUNDLED IN BROWSER APP)', runtimeEntries);
  writeSection('2. BUILD & DEVELOPMENT DEPENDENCIES (USED AT BUILD TIME / WORKBOX)', devEntries);

  fs.writeFileSync(outputPath, lines.join('\n'), 'utf8');

  console.log(`Generated ${path.relative(rootDir, outputPath)}`);
  console.log(`Runtime packages: ${runtimeEntries.length}, Dev packages: ${devEntries.length}`);
  if (missingInfo.length > 0) {
    console.log(`Packages with missing LICENSE file or UNKNOWN license (${missingInfo.length}):`);
    for (const m of missingInfo) {
      console.log(`  - ${m.name}@${m.version} (license=${m.license}, hasText=${Boolean(m.licenseText)}, path=${m.pkgKey})`);
    }
  } else {
    console.log('All packages have both declared license and license text.');
  }
}

main();
