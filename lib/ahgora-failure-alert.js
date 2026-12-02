function stripAccents(value) {
  return String(value).normalize('NFD').replace(/\p{M}/gu, '');
}

async function sendFailureAlert(slot, reason, { confirmed = false } = {}) {
  try {
    const topic = process.env.NTFY_TOPIC?.trim();
    const server = (process.env.NTFY_SERVER || 'https://ntfy.sh').replace(/\/$/, '');
    if (!topic) {
      console.error('Ahgora: NTFY_TOPIC missing; alert not sent.');
      return false;
    }
    const title = confirmed
      ? 'ALARM TRIGGER - Ahgora: falha durante batida confirmada'
      : 'ALARM TRIGGER - Ahgora: batida nao confirmada';
    const instruction = confirmed
      ? ' Batida confirmada. Nao registre novamente sem conferir o espelho de ponto.'
      : ' Confira o espelho de ponto e registre manualmente se necessario.';
    const body = stripAccents('Batida das ' + slot + ': ' + reason + instruction);
    // Retry notification delivery only. Never retry a punch.
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const response = await fetch(server + '/' + encodeURIComponent(topic), {
          method: 'POST',
          redirect: 'error',
          headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            Title: title,
            Priority: '5',
            Tags: 'warning,rotating_light',
            Click: 'https://johnvitor.com/ahgora'
          },
          body,
          signal: AbortSignal.timeout(3000)
        });
        if (response.ok) {
          console.log('Ahgora ' + slot + ': alarm delivered (attempt ' + attempt + ').');
          return true;
        }
        console.error('Ahgora: alarm attempt ' + attempt + ' failed: HTTP ' + response.status);
      } catch (error) {
        console.error('Ahgora: alarm attempt ' + attempt + ' failed:', error?.name || String(error));
      }
    }
  } catch (error) {
    console.error('Ahgora: alarm preparation failed:', error?.name || String(error));
  }
  console.error('Ahgora: CRITICAL alarm delivery failed after all attempts.');
  return false;
}
module.exports = { sendFailureAlert, stripAccents };
