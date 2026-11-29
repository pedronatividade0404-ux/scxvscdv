import { NextRequest, NextResponse } from 'next/server';
import { readState, writeState } from '@/lib/store';
import { randomUUID } from 'node:crypto';

export async function POST(req: NextRequest) {
  try {
    // 1. Verifica a senha de admin
    const authHeader = req.headers.get('authorization');
    const adminSecret = process.env.ADMIN_SECRET;

    if (!adminSecret || authHeader !== `Bearer ${adminSecret}`) {
      return NextResponse.json({ error: 'Acesso negado. Senha de admin incorreta.' }, { status: 401 });
    }

    // 2. Lê os dados da requisição (usuário e valor em centavos)
    const body = await req.json();
    const { username, amountCents } = body;

    if (!username || typeof amountCents !== 'number' || !Number.isInteger(amountCents)) {
      return NextResponse.json({ error: 'Envie username e amountCents (inteiro).' }, { status: 400 });
    }

    // 3. Busca o estado atual (Vercel Blob)
    const state = await readState();
    const user = state.users.find(u => u.username.toLowerCase() === username.toLowerCase());

    if (!user) {
      return NextResponse.json({ error: 'Usuário não encontrado.' }, { status: 404 });
    }

    // 4. Adiciona o saldo
    user.balanceCents += amountCents;

    // 5. Registra a transação no histórico
    state.transactions.push({
      id: randomUUID(),
      userId: user.id,
      type: 'admin_credit', // Tipo especial para você saber que foi você que deu
      amountCents: amountCents,
      description: 'Crédito manual (Admin)',
      createdAt: new Date().toISOString(),
    });

    // 6. Salva de volta no Vercel Blob
    await writeState(state);

    return NextResponse.json({
      success: true,
      message: `R$ ${(amountCents / 100).toFixed(2)} adicionados à conta de ${user.username}.`,
      newBalance: user.balanceCents
    });

  } catch (error) {
    console.error('Erro ao adicionar saldo:', error);
    return NextResponse.json({ error: 'Falha interna no servidor.' }, { status: 500 });
  }
}