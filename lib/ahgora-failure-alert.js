function stripAccents(value) {
  return String(value).normalize('NFD').replace(/\p{M}/gu, '');
}

async function sendFailureAlert(slot, reason) {
  const topic = process.env.NTFY_TOPIC;
  const server = (process.env.NTFY_SERVER || 'https://ntfy.sh').replace(/\/$/, '');
  if (!topic) {
    console.error('Ahgora: NTFY_TOPIC missing; alert not sent.');
    return false;
  }
  try {
    const response = await fetch(server + '/' + encodeURIComponent(topic), {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        Title: 'ALARM TRIGGER - Ahgora: batida nao confirmada',
        Priority: '5',
        Tags: 'warning,rotating_light',
        Click: 'https://johnvitor.com/ahgora'
      },
      body: stripAccents('Batida das ' + slot + ': ' + reason + ' Confira o espelho de ponto e registre manualmente se necessario.'),
      signal: AbortSignal.timeout(3000)
    });
    if (!response.ok) console.error('Ahgora: alert failed: HTTP ' + response.status);
    return response.ok;
  } catch (error) {
    console.error('Ahgora: alert delivery failed:', error.name);
    return false;
  }
}
module.exports = { sendFailureAlert, stripAccents };
