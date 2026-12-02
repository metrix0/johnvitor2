const { sendFailureAlert } = require('../../lib/ahgora-failure-alert');

exports.handler = async function() {
  let reason;
  try {
    const response = await fetch('https://johnvitor.com/.netlify/functions/ahgora-clock-background', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slot: '12:15' }),
      signal: AbortSignal.timeout(4000)
    });
    if (response.status === 202) return { statusCode: 202 };
    reason = 'Background dispatch not confirmed: HTTP ' + response.status;
  } catch (error) {
    reason = 'Background dispatch not confirmed: ' + error.name;
  }
  console.error('Ahgora 12:15: ' + reason);
  const alerted = await sendFailureAlert('12:15', reason);
  return { statusCode: 502, body: JSON.stringify({ ok: false, alerted, error: reason }) };
};
