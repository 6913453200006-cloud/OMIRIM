export default async function handler(req, res) {
    if (req.method !== 'POST') {
        return res.status(405).json({ ok: false, error: 'Method not allowed' });
    }

    const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
    if (!token) {
        return res.status(500).json({ ok: false, error: 'Missing LINE_CHANNEL_ACCESS_TOKEN' });
    }

    const { to, userId, caseId, model, title, status, message, flex } = req.body || {};
    const targetId = to || userId;

    if (!targetId) {
        return res.status(200).json({ ok: true, sent: false, reason: 'no_user_id' });
    }

    const liffUrl = caseId
        ? `https://liff.line.me/2012959784-GlKCBqRU?case=${encodeURIComponent(caseId)}`
        : 'https://liff.line.me/2012959784-GlKCBqRU';

    let bubble = flex;

    if (!bubble) {
        const headerColor = status === 'เสร็จสิ้น' ? '#059669' : (status === 'ยกเลิก' ? '#dc2626' : '#1f6fe5');
        const bodyContents = [];

        if (caseId) {
            bodyContents.push({
                type: 'box',
                layout: 'horizontal',
                contents: [
                    { type: 'text', text: 'รหัสเคส', size: 'xs', color: '#6b7280', flex: 2 },
                    { type: 'text', text: String(caseId), size: 'xs', weight: 'bold', color: '#111827', flex: 3 }
                ]
            });
        }
        if (model) {
            bodyContents.push({
                type: 'box',
                layout: 'horizontal',
                contents: [
                    { type: 'text', text: 'รุ่นเครื่อง', size: 'xs', color: '#6b7280', flex: 2 },
                    { type: 'text', text: String(model), size: 'xs', weight: 'bold', color: '#111827', flex: 3, wrap: true }
                ]
            });
        }
        if (status) {
            bodyContents.push({
                type: 'box',
                layout: 'horizontal',
                contents: [
                    { type: 'text', text: 'สถานะ', size: 'xs', color: '#6b7280', flex: 2 },
                    { type: 'text', text: String(status), size: 'xs', weight: 'bold', color: headerColor, flex: 3, wrap: true }
                ]
            });
        }
        if (message) {
            if (bodyContents.length) bodyContents.push({ type: 'separator', margin: 'md' });
            bodyContents.push({
                type: 'text',
                text: String(message),
                size: 'xs',
                color: '#374151',
                wrap: true,
                margin: bodyContents.length ? 'md' : 'none'
            });
        }

        bubble = {
            type: 'bubble',
            header: {
                type: 'box',
                layout: 'vertical',
                backgroundColor: headerColor,
                paddingAll: '16px',
                contents: [
                    { type: 'text', text: 'OMIRIM SERVICE', color: '#dbeafe', size: 'xxs', weight: 'bold' },
                    { type: 'text', text: String(title || 'อัปเดตสถานะงานซ่อม'), color: '#ffffff', size: 'md', weight: 'bold', margin: 'xs', wrap: true }
                ]
            },
            body: {
                type: 'box',
                layout: 'vertical',
                paddingAll: '16px',
                spacing: 'sm',
                contents: bodyContents.length ? bodyContents : [{ type: 'text', text: 'อัปเดตข้อมูลจากร้าน OMIRIM', size: 'xs', wrap: true }]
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
                        action: {
                            type: 'uri',
                            label: 'เปิดดูรายละเอียดเคส',
                            uri: liffUrl
                        }
                    }
                ]
            }
        };
    }

    try {
        const lineRes = await fetch('https://api.line.me/v2/bot/message/push', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({
                to: targetId,
                messages: [
                    {
                        type: 'flex',
                        altText: `${title || 'แจ้งเตือน OMIRIM'}${caseId ? ' (' + caseId + ')' : ''}`,
                        contents: bubble
                    }
                ]
            })
        });

        const data = await lineRes.json();
        if (!lineRes.ok) {
            return res.status(200).json({ ok: false, sent: false, reason: 'line_api_error', detail: data });
        }

        return res.status(200).json({ ok: true, sent: true });
    } catch (err) {
        return res.status(500).json({ ok: false, sent: false, error: err.message });
    }
}