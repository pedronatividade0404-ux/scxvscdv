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

    const apiKey = process.env.CHKR_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: 'CHKR_API_KEY não configurada no Vercel.' }, { status: 503 });
    }

    const state = await readState();
    const freshUser = state.users.find(u => u.id === user.id);
    if (!freshUser) return NextResponse.json({ error: 'Usuário não encontrado.' }, { status: 404 });

    const results = [];
    let totalDeducted = 0;
    
    // Preços
    const prices = { LIVE: 100, DEAD: 50, UNKNOWN: 50 };

    for (const card of cards) {
      try {
        // Faz a chamada para a API do Checker
        const response = await fetch('https://console.chkr.cc/card', {
          method: 'POST',
          headers: {
            'X-API-Key': apiKey,
            'Content-Type': 'application/json',
            'Accept': 'application/json',
          },
          body: JSON.stringify({ data: card }),
        });

        const data = await response.json();
        
        let status = 'UNKNOWN';
        let bin = '';
        let message = 'Falha na comunicação.';

        // A API retorna { code: 1, status: "Live", message: "...", card: {...} }
        if (data.code === 1 && data.status) {
          status = data.status.toUpperCase();
          message = data.message || 'Aprovado';
          
          if (data.card) {
            bin = [data.card.bank, data.card.type, data.card.category].filter(Boolean).join(' - ');
          }
        } else if (data.message) {
          message = data.message; // Ex: "Saldo insuficiente na API" ou "Cartão inválido"
        }

        // Garante que o status seja um dos permitidos
        if (!['LIVE', 'DEAD', 'UNKNOWN'].includes(status)) {
          status = 'UNKNOWN';
        }

        const price = prices[status as keyof typeof prices] || prices.UNKNOWN;

        // Se o saldo do usuário acabar no meio do lote
        if (freshUser.balanceCents < price) {
          results.push({ 
            card: card.substring(0,6) + '****' + card.slice(-4), 
            status: 'SKIPPED', 
            bin: 'Saldo insuficiente' 
          });
          continue; 
        }

        // Debita o saldo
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
          description: `Card Checker — ${status} (${message})`,
          externalId: maskedCard,
          createdAt: new Date().toISOString()
        });

      } catch (err) {
        // Se der erro de rede, cai aqui e cobra 50 centavos
        const maskedCard = card.substring(0,6) + '*'.repeat(Math.max(0, card.length - 10)) + card.slice(-4);
        results.push({ card: maskedCard, status: 'UNKNOWN', bin: 'Erro de rede' });
        freshUser.balanceCents -= 50;
        totalDeducted += 50;
      }
    }

    // Salva as alterações no Vercel Blob (saldo e transações)
    if (totalDeducted > 0) {
      await writeState(state);
    }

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
