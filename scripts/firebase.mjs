// Chạy Firebase CLI (emulator) với vài chỉnh cho Windows:
// - Firestore Emulator (Java) lỗi "Unable to establish loopback connection" khi thư mục tạm
//   có dấu cách (ví dụ C:\Users\Ten May\...): cho Java dùng thư mục .java-tmp trong dự án.
// - Cửa sổ mở trước khi cài Java chưa thấy Java trong PATH: thêm thư mục Java của Eclipse Adoptium.
// Dùng: node scripts/firebase.mjs emulators:start --only auth
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const env = { ...process.env };

if (process.platform === 'win32') {
  const tmp = resolve('.java-tmp');
  mkdirSync(tmp, { recursive: true });
  env.JAVA_TOOL_OPTIONS = [env.JAVA_TOOL_OPTIONS, `-Djdk.net.unixdomain.tmpdir=${tmp}`].filter(Boolean).join(' ');

  const adoptium = 'C:\\Program Files\\Eclipse Adoptium';
  if (existsSync(adoptium)) {
    const bins = readdirSync(adoptium)
      .sort()
      .reverse()
      .map((d) => join(adoptium, d, 'bin'))
      .filter((d) => existsSync(join(d, 'java.exe')));
    if (bins.length) env.PATH = `${bins[0]};${env.PATH ?? env.Path ?? ''}`;
    delete env.Path;
  }
}

// Gọi thẳng Firebase CLI bằng node (không qua shell) để giữ nguyên các tham số có dấu cách
const cli = resolve('node_modules/firebase-tools/lib/bin/firebase.js');
const child = spawn(process.execPath, [cli, ...process.argv.slice(2)], { stdio: 'inherit', env });
child.on('exit', (code) => process.exit(code ?? 1));
