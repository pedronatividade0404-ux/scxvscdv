import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { readState, writeState } from '@/lib/store';
import { randomUUID } from 'node:crypto';

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

    const { cards } = await req.json();
    if (!Array.isArray(cards) || cards.length === 0) {
      return NextResponse.json({ error: 'Nenhum cartão enviado.' }, { status: 400 });
    }

    if (!process.env.CHKR_API_KEY) {
      return NextResponse.json({ error: 'CHKR_API_KEY não configurada no Vercel.' }, { status: 503 });
    }

    const state = await readState();
    const freshUser = state.users.find(u => u.id === user.id)!;
    const results = [];
    let totalDeducted = 0;
    
    // Preços baseados no status (em centavos)
    const prices = { LIVE: 100, DEAD: 50, UNKNOWN: 50 };

    for (const card of cards) {
      // Chama a API da chkr.cc
      const response = await fetch('https://console.chkr.cc/card', {
        method: 'POST',
        headers: {
          'X-API-Key': process.env.CHKR_API_KEY,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ data: card })
      });

      const data = await response.json();
      
      let status = 'UNKNOWN';
      let bin = '';

      if (data.code === 1) {
        status = data.status.toUpperCase(); // Live, Dead, Unknown
        if (data.card) {
          bin = [data.card.bank, data.card.type, data.card.category].filter(Boolean).join(' - ');
        }
      }

      const price = prices[status as keyof typeof prices] || prices.UNKNOWN;

      // Se o saldo acabar no meio do lote
      if (freshUser.balanceCents < price) {
        results.push({ card: card.substring(0,6)+'****'+card.slice(-4), status: 'SKIPPED', bin: 'Saldo insuficiente' });
        continue;
      }

      freshUser.balanceCents -= price;
      totalDeducted += price;

      const maskedCard = card.substring(0,6) + '*'.repeat(Math.max(0, card.length - 10)) + card.slice(-4);
      
      results.push({ card: maskedCard, status, bin });

      // Salva no histórico de transações
      state.transactions.push({
        id: randomUUID(),
        userId: user.id,
        type: 'card_check',
        amountCents: -price,
        description: `Card Checker — ${status}`,
        externalId: maskedCard,
        createdAt: new Date().toISOString()
      });
    }

    await writeState(state);

    return NextResponse.json({
      success: true,
      results,
      newBalance: freshUser.balanceCents
    });

  } catch (error) {
    console.error('Erro no Checker:', error);
    return NextResponse.json({ error: 'Falha ao processar cartões.' }, { status: 500 });
  }
}