const FIREBASE_URL = 'https://omirim-d4467-default-rtdb.asia-southeast1.firebasedatabase.app';
const LIFF_URL = 'https://liff.line.me/2012959784-GlKCBqRU';

const userKey = u => String(u || '').trim().toLowerCase().replace(/[.#$\[\]\/]/g, '_');
const phoneDigits = s => String(s || '').replace(/\D/g, '');

async function fbGet(path) {
  const res = await fetch(`${FIREBASE_URL}/${path}.json`);
  if (!res.ok) return null;
  return await res.json();
}

async function fbPatch(path, data) {
  try {
    await fetch(`${FIREBASE_URL}/${path}.json`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
  } catch (e) {}
}

async function resolveLineUserId(directUserId, caseId) {
  if (directUserId && String(directUserId).startsWith('U')) {
    return String(directUserId).trim();
  }
  if (!caseId) return '';

  const c = await fbGet(`cases/${encodeURIComponent(caseId)}`);
  if (!c) return '';

  if (c.line_user_id && String(c.line_user_id).startsWith('U')) {
    return String(c.line_user_id).trim();
  }

  // ค้นหาจากบัญชีเจ้าของเคส (users/{owner})
  if (c.owner) {
    const u = await fbGet(`users/${userKey(c.owner)}`);
    if (u && u.line_user_id && String(u.line_user_id).startsWith('U')) {
      await fbPatch(`cases/${encodeURIComponent(caseId)}`, { line_user_id: u.line_user_id });
      return String(u.line_user_id).trim();
    }
  }

  // ค้นหาจากเบอร์โทรของสมาชิกที่ผูก LINE ไว้
  const targetPhone = phoneDigits(c.phone);
  if (targetPhone) {
    const allUsers = await fbGet('users');
    if (allUsers && typeof allUsers === 'object') {
      const matched = Object.values(allUsers).find(
        u => u && u.line_user_id && phoneDigits(u.phone) === targetPhone
      );
      if (matched && matched.line_user_id) {
        await fbPatch(`cases/${encodeURIComponent(caseId)}`, { line_user_id: matched.line_user_id });
        return String(matched.line_user_id).trim();
      }
    }
  }

  return '';
}

function buildFlexMessage({ caseId, title, status, model, message }) {
  const targetUrl = caseId ? `${LIFF_URL}?case=${encodeURIComponent(caseId)}` : LIFF_URL;
  const headerTitle = title || 'อัปเดตสถานะงานซ่อม';
  const bodyContents = [];

  if (caseId) {
    bodyContents.push({
      type: 'box',
      layout: 'baseline',
      spacing: 'sm',
      contents: [
        { type: 'text', text: 'รหัสเคส', color: '#82a0c8', size: 'xs', flex: 2 },
        { type: 'text', text: String(caseId), weight: 'bold', color: '#0d2142', size: 'sm', flex: 5 }
      ]
    });
  }

  if (model) {
    bodyContents.push({
      type: 'box',
      layout: 'baseline',
      spacing: 'sm',
      margin: 'xs',
      contents: [
        { type: 'text', text: 'รุ่นเครื่อง', color: '#82a0c8', size: 'xs', flex: 2 },
        { type: 'text', text: String(model), color: '#19325c', size: 'sm', flex: 5, wrap: true }
      ]
    });
  }

  if (status) {
    bodyContents.push({
      type: 'box',
      layout: 'baseline',
      spacing: 'sm',
      margin: 'xs',
      contents: [
        { type: 'text', text: 'สถานะ', color: '#82a0c8', size: 'xs', flex: 2 },
        { type: 'text', text: String(status), weight: 'bold', color: '#1f6fe5', size: 'sm', flex: 5, wrap: true }
      ]
    });
  }

  if (message) {
    bodyContents.push({ type: 'separator', margin: 'md', color: '#eaf1fb' });
    bodyContents.push({
      type: 'text',
      text: String(message),
      size: 'sm',
      color: '#2b4772',
      wrap: true,
      margin: 'md'
    });
  }

  return {
    type: 'flex',
    altText: `OMIRIM (${caseId || 'แจ้งเตือน'}): ${headerTitle}${status ? ' - ' + status : ''}`,
    contents: {
      type: 'bubble',
      size: 'kilo',
      header: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#1f6fe5',
        paddingAll: '14px',
        contents: [
          { type: 'text', text: 'OMIRIM SERVICE', color: '#dbeafe', size: 'xxs', weight: 'bold' },
          { type: 'text', text: headerTitle, color: '#ffffff', size: 'md', weight: 'bold', margin: 'xs', wrap: true }
        ]
      },
      body: {
        type: 'box',
        layout: 'vertical',
        paddingAll: '14px',
        contents: bodyContents
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        paddingAll: '12px',
        contents: [
          {
            type: 'button',
            style: 'primary',
            color: '#1f6fe5',
            height: 'sm',
            action: {
              type: 'uri',
              label: 'เปิดดูรายละเอียดเคส',
              uri: targetUrl
            }
          }
        ]
      }
    }
  };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  if (!token) {
    return res.status(500).json({ ok: false, error: 'Server missing LINE_CHANNEL_ACCESS_TOKEN' });
  }

  const { userId, caseId, title, status, message, model } = req.body || {};

  try {
    const resolvedUserId = await resolveLineUserId(userId, caseId);
    if (!resolvedUserId) {
      return res.status(200).json({ ok: false, reason: 'no_line_user' });
    }

    const flexMsg = buildFlexMessage({ caseId, title, status, model, message });

    const response = await fetch('https://api.line.me/v2/bot/message/push', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        to: resolvedUserId,
        messages: [flexMsg]
      })
    });

    const data = await response.json();

    if (!response.ok) {
      return res.status(200).json({ ok: false, reason: 'line_api_error', error: data });
    }

    return res.status(200).json({ ok: true, sent: true });
  } catch (error) {
    return res.status(500).json({ ok: false, error: error.message });
  }
}
