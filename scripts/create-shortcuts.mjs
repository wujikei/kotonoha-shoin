import fs from 'node:fs';
import path from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';

/**
 * Generates a standards-compliant Unicode Windows Shortcut (.lnk) per [MS-SHLLINK]
 * so Chinese/Japanese folder paths (e.g. D:\日语与英语学习) are stored natively in UTF-16LE
 * without ANSI/CP932 codepage corruption.
 */

function makeUtf16StringData(str) {
  const utf16 = Buffer.from(str, 'utf16le');
  const lenBuf = Buffer.alloc(2);
  lenBuf.writeUInt16LE(str.length, 0);
  return Buffer.concat([lenBuf, utf16]);
}

function makeDriveItemId(driveRoot) {
  // Type 0x2F: Volume (e.g., "C:\")
  const strBuf = Buffer.from(driveRoot + '\0', 'ascii');
  const body = Buffer.concat([Buffer.from([0x2f]), strBuf, Buffer.alloc(Math.max(0, 22 - strBuf.length))]);
  const size = Buffer.alloc(2);
  size.writeUInt16LE(body.length + 2, 0);
  return Buffer.concat([size, body]);
}

function makeFileOrDirItemId(name, isDir) {
  // Type 0x31 = Directory, 0x32 = File; short ASCII name + Beef0004 Unicode extension block
  const ascii = Buffer.from(name + '\0', 'ascii');
  const pad = ascii.length % 2 === 1 ? Buffer.from([0x00]) : Buffer.alloc(0);
  const typeByte = isDir ? 0x31 : 0x32;
  const fixed = Buffer.alloc(12);
  fixed.writeUInt8(typeByte, 0);
  fixed.writeUInt16LE(isDir ? 0x0010 : 0x0020, 10); // file attributes
  const body = Buffer.concat([fixed, ascii, pad]);
  const size = Buffer.alloc(2);
  size.writeUInt16LE(body.length + 2, 0);
  return Buffer.concat([size, body]);
}

function makeMyComputerRootId() {
  // CLSID_MyComputer {20D04FE0-3AEA-1069-A2D8-08002B30309D}
  const clsid = Buffer.from([
    0x1f, 0x50,
    0xe0, 0x4f, 0xd0, 0x20, 0xea, 0x3a, 0x69, 0x10,
    0xa2, 0xd8, 0x08, 0x00, 0x2b, 0x30, 0x30, 0x9d,
  ]);
  const size = Buffer.alloc(2);
  size.writeUInt16LE(clsid.length + 2, 0);
  return Buffer.concat([size, clsid]);
}

function buildUnicodeLnk({ targetPath, argumentsStr, workingDir, iconPath, description }) {
  const parts = targetPath.split(/[\\/]+/).filter(Boolean);
  const drive = parts[0] + '\\';
  const segments = parts.slice(1);

  const idItems = [
    makeMyComputerRootId(),
    makeDriveItemId(drive),
    ...segments.map((seg, i) => makeFileOrDirItemId(seg, i < segments.length - 1)),
    Buffer.from([0x00, 0x00]), // TerminalID
  ];
  const idListPayload = Buffer.concat(idItems);
  const idListSize = Buffer.alloc(2);
  idListSize.writeUInt16LE(idListPayload.length, 0);
  const linkTargetIDList = Buffer.concat([idListSize, idListPayload]);

  // ShellLinkHeader (76 bytes)
  const header = Buffer.alloc(76);
  header.writeUInt32LE(0x0000004c, 0); // HeaderSize
  // LinkCLSID {00021401-0000-0000-C000-000000000046}
  Buffer.from([
    0x01, 0x14, 0x02, 0x00, 0x00, 0x00, 0x00, 0x00,
    0xc0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x46,
  ]).copy(header, 4);

  const FLAG_HAS_IDLIST = 0x00000001;
  const FLAG_HAS_NAME = 0x00000004;
  const FLAG_HAS_WORKDIR = 0x00000010;
  const FLAG_HAS_ARGS = 0x00000020;
  const FLAG_HAS_ICON = 0x00000040;
  const FLAG_IS_UNICODE = 0x00000080;

  header.writeUInt32LE(
    FLAG_HAS_IDLIST | FLAG_HAS_NAME | FLAG_HAS_WORKDIR | FLAG_HAS_ARGS | FLAG_HAS_ICON | FLAG_IS_UNICODE,
    20
  );
  header.writeUInt32LE(0x00000020, 24); // FileAttributes: Archive
  header.writeUInt32LE(7, 60); // ShowCommand: SW_SHOWMINNOACTIVE (minimized cleanly)

  const stringData = Buffer.concat([
    makeUtf16StringData(description),
    makeUtf16StringData(workingDir),
    makeUtf16StringData(argumentsStr),
    makeUtf16StringData(iconPath),
  ]);

  // Terminal extra-data block (0x00000000)
  const extraEnd = Buffer.alloc(4);

  return Buffer.concat([header, linkTargetIDList, stringData, extraEnd]);
}

const workDir = fileURLToPath(new URL('../', import.meta.url)).replace(/[\\/]$/,'');
const nodeExe = process.execPath; // e.g. C:\Program Files\nodejs\node.exe
const desktopDir = path.join(homedir(), 'Desktop');

const lnkBuffer = buildUnicodeLnk({
  targetPath: nodeExe,
  argumentsStr: `"${workDir}\\scripts\\launch-atelier.mjs"`,
  workingDir: workDir,
  iconPath: `${workDir}\\public\\atelier.ico`,
  description: '言の葉・書院 — 日语学习美术馆与书院（极速启动）',
});

const targets = [
  ...(fs.existsSync(desktopDir) ? [path.join(desktopDir, '言の葉・書院.lnk')] : []),
  path.join(workDir, '言の葉・書院.lnk'),
];

for (const dest of targets) {
  fs.writeFileSync(dest, lnkBuffer);
  console.log(`UNICODE_LNK_OK: ${dest} (${lnkBuffer.length} bytes)`);
}
