// Exemplo de função no frontend
async function validarCartao(card: string) {
  const res = await fetch('/api/checker', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ card }),
  });

  const data = await res.json();

  if (!res.ok) {
    throw new Error(data.error);
  }

  return data; // Retorna { status, bin, message }
}