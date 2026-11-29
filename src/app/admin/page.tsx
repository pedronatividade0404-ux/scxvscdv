'use client';
import { useState } from 'react';

export default function AdminPage() {
  const [username, setUsername] = useState('');
  const [amount, setAmount] = useState('');
  const [secret, setSecret] = useState('');
  const [msg, setMsg] = useState('');

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setMsg('Processando...');
    
    const cents = Math.round(Number(amount.replace(',', '.')) * 100);

    try {
      const res = await fetch('/api/admin/add-balance', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${secret}`
        },
        body: JSON.stringify({ username, amountCents: cents })
      });
      const data = await res.json();
      
      if (!res.ok) throw new Error(data.error);
      setMsg(`✅ ${data.message} (Novo saldo: R$ ${(data.newBalance/100).toFixed(2)})`);
    } catch (err: any) {
      setMsg(`❌ Erro: ${err.message}`);
    }
  }

  return (
    <div style={{ padding: 40, fontFamily: 'sans-serif', maxWidth: 400 }}>
      <h1>Painel Admin</h1>
      <p>Adicionar saldo manualmente.</p>
      <form onSubmit={handleAdd} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <input placeholder="Senha de Admin" type="password" value={secret} onChange={e => setSecret(e.target.value)} required />
        <input placeholder="Nome do Usuário" value={username} onChange={e => setUsername(e.target.value)} required />
        <input placeholder="Valor (Ex: 50,00)" value={amount} onChange={e => setAmount(e.target.value)} required />
        <button type="submit" style={{ padding: 10 }}>Adicionar Saldo</button>
      </form>
      {msg && <p style={{ marginTop: 20 }}>{msg}</p>}
    </div>
  );
}