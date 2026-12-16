// Đặt mật khẩu cho màn hình khóa của trang web.
//
// Cách dùng (chạy trong thư mục dự án):
//   node tools/set-password.js         -> nhập mật khẩu mới (gõ không hiện ra màn hình)
//   node tools/set-password.js --off   -> bỏ màn hình khóa
//
// Kết quả được ghi vào js/lock-config.js. File này chỉ chứa bản băm của mật khẩu
// (PBKDF2-SHA256 + salt ngẫu nhiên), không chứa mật khẩu gốc.
//
// Lưu ý: đây là web tĩnh nên khóa chỉ chặn người xem bình thường. Người rành kỹ thuật
// vẫn có thể mở thẳng các file trong data/ hoặc xem repo nếu repo để công khai.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const readline = require('readline');

const ITERATIONS = 200000;
const outPath = path.join(__dirname, '..', 'js', 'lock-config.js');

function write(config) {
  const body = config
    ? `window.TOEIC_LOCK = ${JSON.stringify(config)};\n`
    : 'window.TOEIC_LOCK = null;\n';
  fs.writeFileSync(outPath, '// Tạo bởi tools/set-password.js — không sửa tay.\n' + body, 'utf8');
}

function askHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => { if (s.includes(question)) rl.output.write(s); };
    rl.question(question, (answer) => {
      rl.output.write('\n');
      rl.close();
      resolve(answer);
    });
  });
}

async function main() {
  if (process.argv.includes('--off')) {
    write(null);
    console.log('✓ Đã bỏ màn hình khóa (js/lock-config.js).');
    return;
  }
  if (!process.stdin.isTTY) {
    console.error('✗ Hãy chạy lệnh này trực tiếp trong terminal để nhập mật khẩu.');
    process.exitCode = 1;
    return;
  }

  const pw = await askHidden('Mật khẩu mới: ');
  if (pw.length < 4) {
    console.error('✗ Mật khẩu cần ít nhất 4 ký tự.');
    process.exitCode = 1;
    return;
  }
  const again = await askHidden('Nhập lại mật khẩu: ');
  if (pw !== again) {
    console.error('✗ Hai lần nhập không khớp, chưa đổi gì.');
    process.exitCode = 1;
    return;
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(pw.normalize('NFC'), salt, ITERATIONS, 32, 'sha256').toString('hex');
  write({ salt, iterations: ITERATIONS, hash });
  console.log('✓ Đã đặt mật khẩu (js/lock-config.js). Commit và push để áp dụng lên trang web.');
}

main();
