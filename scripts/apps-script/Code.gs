/**
 * WeddingPlanner - Google Apps Script Email Sender (100% Gratis, Gmail Sender)
 *
 * Cara pemasangan singkat:
 * 1. Masuk ke https://script.google.com menggunakan akun Gmail khusus pengirim (sender).
 * 2. Buat proyek baru dan tempel seluruh kode ini ke file Code.gs.
 * 3. Buka Project Settings (ikon gerigi) -> Script Properties -> tambahkan:
 *    - SECRET_TOKEN : string acak panjang (harus sama persis dengan APPS_SCRIPT_SECRET_TOKEN di Cloudflare Secrets)
 *    - SENDER_NAME  : (opsional) nama pengirim email, default "Wedding Planner Reminder"
 * 4. Klik Deploy -> New deployment -> Type: Web app:
 *    - Execute as: Me (akun Gmail sender)
 *    - Who has access: Anyone
 * 5. Salin URL Web App (https://script.google.com/macros/s/.../exec) lalu simpan ke Cloudflare Secret APPS_SCRIPT_URL.
 */

var DEFAULT_SENDER_NAME = 'Wedding Planner Reminder';
var MAX_RECIPIENTS_PER_CALL = 20;

function doGet() {
  return buildJsonOutput({
    success: true,
    service: 'WeddingPlanner Email Relay',
    status: 'ready',
  });
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return buildJsonOutput({ success: false, error: 'Body permintaan POST kosong.' });
    }

    var payload;
    try {
      payload = JSON.parse(e.postData.contents);
    } catch (parseErr) {
      return buildJsonOutput({ success: false, error: 'Format JSON tidak valid.' });
    }

    var props = PropertiesService.getScriptProperties();
    var expectedToken = (props.getProperty('SECRET_TOKEN') || '').trim();
    if (!expectedToken) {
      return buildJsonOutput({
        success: false,
        error: 'SECRET_TOKEN belum diatur di Script Properties Google Apps Script.',
      });
    }

    var incomingToken = typeof payload.secretToken === 'string' ? payload.secretToken.trim() : '';
    if (!constantTimeEquals(incomingToken, expectedToken)) {
      return buildJsonOutput({ success: false, error: 'Unauthorized: Secret Token tidak cocok.' });
    }

    var recipients = sanitizeRecipients(payload.recipients);
    if (recipients.length === 0) {
      return buildJsonOutput({ success: false, error: 'Daftar email penerima kosong atau tidak valid.' });
    }

    var remainingQuota = MailApp.getRemainingDailyQuota();
    if (remainingQuota < recipients.length) {
      return buildJsonOutput({
        success: false,
        error:
          'Kuota harian Gmail tidak mencukupi (tersisa ' +
          remainingQuota +
          ', dibutuhkan ' +
          recipients.length +
          ').',
        remainingQuota: remainingQuota,
      });
    }

    var senderName = (props.getProperty('SENDER_NAME') || DEFAULT_SENDER_NAME).trim() || DEFAULT_SENDER_NAME;
    var mode = payload.mode === 'test' ? 'test' : 'daily-digest';
    var coupleName = safeText(payload.coupleName) || 'WeddingPlanner';
    var todayWib = safeText(payload.todayWib);
    var items = Array.isArray(payload.items) ? payload.items : [];

    var subject =
      mode === 'test'
        ? '[Tes Notifikasi] ' + coupleName + ' - Koneksi Pengingat Aktif'
        : '[Pengingat Nikah] ' +
          items.length +
          ' Agenda & Jatuh Tempo - ' +
          coupleName +
          (todayWib ? ' (' + formatDateId(todayWib) + ')' : '');

    var htmlBody = buildHtmlEmail(payload, mode, coupleName, items);
    var plainBody = buildPlainTextEmail(payload, mode, coupleName, items);

    MailApp.sendEmail({
      to: recipients.join(','),
      subject: subject,
      body: plainBody,
      htmlBody: htmlBody,
      name: senderName,
    });

    return buildJsonOutput({
      success: true,
      mode: mode,
      sentCount: recipients.length,
      remainingQuota: MailApp.getRemainingDailyQuota(),
    });
  } catch (err) {
    return buildJsonOutput({
      success: false,
      error: err && err.message ? String(err.message) : 'Terjadi kesalahan saat mengirim email.',
    });
  }
}

function buildJsonOutput(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function constantTimeEquals(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  var maxLen = Math.max(a.length, b.length);
  var mismatch = a.length === b.length ? 0 : 1;
  for (var i = 0; i < maxLen; i += 1) {
    var ca = i < a.length ? a.charCodeAt(i) : 0;
    var cb = i < b.length ? b.charCodeAt(i) : 0;
    mismatch |= ca ^ cb;
  }
  return mismatch === 0;
}

function sanitizeRecipients(list) {
  if (!Array.isArray(list)) return [];
  var emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var seen = {};
  var result = [];
  for (var i = 0; i < list.length && result.length < MAX_RECIPIENTS_PER_CALL; i += 1) {
    var clean = String(list[i] || '').trim().toLowerCase();
    if (!clean || clean.length > 160 || !emailRe.test(clean) || seen[clean]) continue;
    seen[clean] = true;
    result.push(clean);
  }
  return result;
}

function safeText(val) {
  return val === null || val === undefined ? '' : String(val).trim();
}

function escapeHtml(str) {
  return safeText(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatIdr(amount) {
  var num = Number(amount);
  if (!isFinite(num) || num <= 0) return '';
  var rounded = Math.round(num);
  var formatted = String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return 'Rp' + formatted;
}

function formatDateId(iso) {
  var s = safeText(iso);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return s || '-';
  var months = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
  ];
  var parts = s.split('-');
  var year = parts[0];
  var monthIdx = parseInt(parts[1], 10) - 1;
  var day = parseInt(parts[2], 10);
  if (monthIdx < 0 || monthIdx > 11) return s;
  return day + ' ' + months[monthIdx] + ' ' + year;
}

function getUrgencyColors(urgency) {
  switch (urgency) {
    case 'overdue':
      return { bg: '#FEF2F2', text: '#991B1B', border: '#FECACA' };
    case 'h0':
      return { bg: '#FFF7ED', text: '#9A3412', border: '#FED7AA' };
    case 'h1':
      return { bg: '#FEFCE8', text: '#854D0E', border: '#FEF08A' };
    case 'h3':
      return { bg: '#F0FDF4', text: '#166534', border: '#BBF7D0' };
    default:
      return { bg: '#F4F4F5', text: '#3F3F46', border: '#E4E4E7' };
  }
}

function buildHtmlEmail(payload, mode, coupleName, items) {
  var generatedAtWib = safeText(payload.generatedAtWib);
  var weddingDate = safeText(payload.weddingDate);
  var summary = payload.summary || {};

  var rowsHtml = '';
  for (var i = 0; i < items.length; i += 1) {
    var item = items[i] || {};
    var colors = getUrgencyColors(item.urgency);
    var amountStr = item.amountRemaining ? formatIdr(item.amountRemaining) : '';
    var detailLine = safeText(item.detail);

    rowsHtml +=
      '<tr>' +
      '<td style="padding:12px 10px;border-bottom:1px solid #E7E5E4;vertical-align:top;width:110px;">' +
      '<span style="display:inline-block;padding:3px 8px;border-radius:4px;font-size:11px;font-weight:700;background:' +
      colors.bg +
      ';color:' +
      colors.text +
      ';border:1px solid ' +
      colors.border +
      ';white-space:nowrap;">' +
      escapeHtml(item.urgencyLabel || '-') +
      '</span>' +
      '<div style="font-size:11px;color:#78716C;margin-top:4px;font-family:\'Courier New\',monospace;">' +
      escapeHtml(formatDateId(item.dueDate)) +
      '</div>' +
      '</td>' +
      '<td style="padding:12px 10px;border-bottom:1px solid #E7E5E4;vertical-align:top;">' +
      '<div style="font-size:11px;text-transform:uppercase;letter-spacing:0.04em;color:#57534E;font-weight:600;">' +
      escapeHtml(item.categoryLabel || 'Pengingat') +
      ' · ' +
      escapeHtml(item.statusLabel || 'Belum') +
      '</div>' +
      '<div style="font-size:14px;font-weight:700;color:#1C1917;margin-top:2px;">' +
      escapeHtml(item.title || '-') +
      '</div>' +
      (detailLine
        ? '<div style="font-size:12px;color:#57534E;margin-top:3px;line-height:1.45;">' +
          escapeHtml(detailLine) +
          '</div>'
        : '') +
      (amountStr
        ? '<div style="font-size:12px;font-weight:700;color:#9A3412;margin-top:4px;font-family:\'Courier New\',monospace;">Sisa bayar: ' +
          escapeHtml(amountStr) +
          '</div>'
        : '') +
      '</td>' +
      '</tr>';
  }

  var summaryStrip =
    mode === 'test'
      ? '<p style="margin:0;font-size:13px;color:#44403C;line-height:1.55;">Ini adalah <strong>email uji coba</strong> dari Pengaturan Notifikasi. Pengingat otomatis harian sudah aktif dan siap digunakan.</p>'
      : '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">' +
        '<tr>' +
        '<td style="font-size:12px;color:#44403C;">Total pengingat hari ini: <strong style="font-family:\'Courier New\',monospace;color:#1C1917;">' +
        escapeHtml(String(summary.total || items.length)) +
        '</strong></td>' +
        '<td style="font-size:12px;color:#991B1B;text-align:right;">Lewat batas waktu: <strong style="font-family:\'Courier New\',monospace;">' +
        escapeHtml(String(summary.overdue || 0)) +
        '</strong> · Hari H: <strong style="font-family:\'Courier New\',monospace;color:#9A3412;">' +
        escapeHtml(String(summary.h0 || 0)) +
        '</strong></td>' +
        '</tr>' +
        '</table>';

  return (
    '<!DOCTYPE html>' +
    '<html lang="id">' +
    '<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>' +
    '<body style="margin:0;padding:0;background-color:#F5F5F4;font-family:Tahoma,Verdana,Arial,sans-serif;color:#1C1917;">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#F5F5F4;padding:24px 12px;">' +
    '<tr><td align="center">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;background-color:#FFFFFF;border:1px solid #E7E5E4;border-radius:10px;overflow:hidden;">' +
    '<tr><td style="padding:22px 24px;background-color:#2D4A3E;color:#FFFFFF;">' +
    '<div style="font-size:11px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.85;">WeddingPlanner · Pengingat Otomatis</div>' +
    '<h1 style="margin:6px 0 0;font-family:Georgia,serif;font-size:22px;font-weight:700;color:#FFFFFF;">' +
    escapeHtml(coupleName) +
    '</h1>' +
    (weddingDate
      ? '<div style="margin-top:4px;font-size:12px;opacity:0.9;">Tanggal Pernikahan: ' +
        escapeHtml(formatDateId(weddingDate)) +
        '</div>'
      : '') +
    '</td></tr>' +
    '<tr><td style="padding:16px 24px;background-color:#FAFAF9;border-bottom:1px solid #E7E5E4;">' +
    summaryStrip +
    '</td></tr>' +
    '<tr><td style="padding:8px 14px 16px;">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">' +
    rowsHtml +
    '</table>' +
    '</td></tr>' +
    '<tr><td style="padding:14px 24px;background-color:#FAFAF9;border-top:1px solid #E7E5E4;font-size:11px;color:#78716C;line-height:1.5;">' +
    'Dikirim otomatis pada ' +
    escapeHtml(generatedAtWib || '08.00 WIB') +
    '. Jadwal yang sudah ditandai selesai di aplikasi tidak akan dikirim ulang.' +
    '</td></tr>' +
    '</table>' +
    '</td></tr>' +
    '</table>' +
    '</body>' +
    '</html>'
  );
}

function buildPlainTextEmail(payload, mode, coupleName, items) {
  var lines = [];
  lines.push('WEDDINGPLANNER - PENGINGAT OTOMATIS');
  lines.push('Pasangan: ' + coupleName);
  if (payload.weddingDate) {
    lines.push('Tanggal Pernikahan: ' + formatDateId(payload.weddingDate));
  }
  lines.push('Waktu Kirim: ' + (safeText(payload.generatedAtWib) || '08.00 WIB'));
  lines.push('');

  if (mode === 'test') {
    lines.push('Ini adalah email uji coba dari Pengaturan Notifikasi.');
  } else {
    lines.push('Daftar agenda, tugas, dan jatuh tempo yang perlu diperhatikan:');
  }
  lines.push('--------------------------------------------------');

  for (var i = 0; i < items.length; i += 1) {
    var item = items[i] || {};
    var row =
      (i + 1) +
      '. [' +
      (item.urgencyLabel || '-') +
      '] ' +
      (item.title || '-') +
      ' (' +
      (item.categoryLabel || '') +
      ' - Batas waktu: ' +
      formatDateId(item.dueDate) +
      ')';
    lines.push(row);
    if (item.detail) lines.push('   Catatan: ' + item.detail);
    if (item.amountRemaining) lines.push('   Sisa bayar: ' + formatIdr(item.amountRemaining));
  }

  lines.push('--------------------------------------------------');
  lines.push('Tandai selesai atau lunas di aplikasi agar tidak diingatkan kembali.');
  return lines.join('\n');
}
