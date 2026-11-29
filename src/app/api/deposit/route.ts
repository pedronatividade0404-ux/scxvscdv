import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { getSessionUser } from '@/lib/auth';
import { readState, writeState } from '@/lib/store';

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

    const body = await req.json();
    const { amountCents, payerDocument } = body;
    const cents = Number(amountCents);

    if (!Number.isInteger(cents) || cents < 4500 || cents > 100000000) {
      return NextResponse.json({ error: 'O valor deve ser entre R$ 45,00 e R$ 1.000.000,00.' }, { status: 400 });
    }

    const clientId = process.env.MISTICPAY_CLIENT_ID;
    const clientSecret = process.env.MISTICPAY_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      return NextResponse.json({ error: 'MisticPay não configurada.' }, { status: 503 });
    }

    const idem = `nexus-${randomUUID()}`;
    const payerName = user.username || 'Cliente Nexus';
    
    const finalDocument = payerDocument && payerDocument.replace(/\D/g, '').length >= 11 
      ? payerDocument.replace(/\D/g, '') 
      : '12345678909';

    // Chamada DIRETA para a URL da imagem que você mandou
    const authString = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

    const response = await fetch('https://api.misticpay.com/api/transactions/create', {
      method: 'POST',
      headers: {
        'Authorization': `Basic ${authString}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({
        amount: cents / 100,
        payerName: payerName,
        payerDocument: finalDocument,
        transactionId: idem,
        description: `Crédito de carteira NEXUS - ${user.username}`,
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(30000),
    });

    const payload = await response.json().catch(() => null);

    if (!response.ok || !payload) {
      console.error('Erro MisticPay (Status ' + response.status + '):', payload);
      const errorMsg = payload?.message || payload?.error || payload?.details || `Erro HTTP ${response.status}`;
      return NextResponse.json({ error: String(errorMsg) }, { status: 502 });
    }

    const data = payload.data;
    
    if (!data || !data.transactionId) {
      console.error('MisticPay não retornou ID. Payload:', payload);
      return NextResponse.json({ error: 'MisticPay não retornou o ID da transação.' }, { status: 502 });
    }

    const chargeId = String(data.transactionId);
    const qr = String(data.copyPaste || '');

    const s = await readState();
    s.transactions.push({
      id: randomUUID(),
      userId: user.id,
      type: 'deposit_pending',
      amountCents: cents,
      description: 'Depósito PIX pendente',
      externalId: chargeId,
      idempotencyKey: idem,
      qrCode: qr,
      createdAt: new Date().toISOString(),
    });
    await writeState(s);

    return NextResponse.json({
      success: true,
      chargeId,
      qrCode: qr,
      amountCents: cents,
    });

  } catch (error) {
    console.error('Erro no Depósito:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Erro ao criar cobrança PIX.' },
      { status: 500 }
    );
  }
}
