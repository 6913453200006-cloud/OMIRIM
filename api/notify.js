export default async function handler(req, res) {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

    const { to, userId, message, flex } = req.body || {};
    const targetId = to || userId;
    const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;

    if (!targetId || !token) {
        return res.status(400).json({ error: 'Missing target userId or token' });
    }

    const messages = flex
        ? [{ type: 'flex', altText: message || 'ใบเสร็จรับเงิน OMIRIM', contents: flex }]
        : [{ type: 'text', text: String(message || '') }];

    try {
        const lineRes = await fetch('https://api.line.me/v2/bot/message/push', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ to: targetId, messages })
        });
        const data = await lineRes.json();
        return res.status(lineRes.status).json(data);
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
}
