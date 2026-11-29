import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { getSessionUser } from '@/lib/auth';
import { readState, writeState } from '@/lib/store';

export async function POST(req: NextRequest) {
  try {
    // 1. Verifica se o usuário está autenticado
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
    }

    // 2. Lê os dados do frontend
    const body = await req.json();
    const { amountCents, payerDocument } = body;
    const cents = Number(amountCents);

    // 3. Valida o valor
    if (!Number.isInteger(cents) || cents < 4500 || cents > 100000000) {
      return NextResponse.json(
        { error: `Valor inválido. O valor deve ser entre R$ 45,00 e R$ 1.000.000,00.` },
        { status: 400 }
      );
    }

    const clientId = process.env.MISTICPAY_CLIENT_ID;
    const clientSecret = process.env.MISTICPAY_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      return NextResponse.json(
        { error: 'MisticPay não configurada. Adicione MISTICPAY_CLIENT_ID e MISTICPAY_CLIENT_SECRET nas variáveis da Vercel.' },
        { status: 503 }
      );
    }

    const idem = `nexus-${randomUUID()}`;
    const payerName = user.username || 'Cliente Nexus';
    
    // Usa o CPF enviado. Se não vier, usa um CPF válido de teste para não quebrar a API.
    const finalDocument = payerDocument && payerDocument.replace(/\D/g, '').length >= 11 
      ? payerDocument.replace(/\D/g, '') 
      : '12345678909';

    // 4. Chamada DIRETA para criar a cobrança (Sem endpoint de token)
    // Usando Basic Auth (client_id:client_secret)
    const authString = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

    const response = await fetch('https://api.misticpay.com/v1/pix/cash-in', {
      method: 'POST',
      headers: {
        'Authorization': `Basic ${authString}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'X-Idempotency-Key': idem,
      },
      body: JSON.stringify({
        amount: cents / 100, // MisticPay espera o valor em reais (ex: 45.00)
        description: `Crédito de carteira NEXUS - ${user.username}`,
        payerName: payerName,
        payerDocument: finalDocument,
        transactionId: idem,
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(30000),
    });

    const payload = await response.json().catch(() => null);

    if (!response.ok || !payload) {
      // Log para você ver o erro exato nos logs da Vercel
      console.error('Erro MisticPay (Status ' + response.status + '):', payload);
      
      const errorMsg = payload?.message || payload?.error || payload?.details || `Erro na API da MisticPay (HTTP ${response.status})`;
      return NextResponse.json({ error: String(errorMsg) }, { status: 502 });
    }

    // 5. Extrai os dados da resposta
    const data = payload.data || payload;
    const chargeId = String(data.id || data.charge_id || data.transactionId || '');
    const qr = String(data.qrCode || data.qr_code || data.copyPaste || data.pixCopiaECola || '');

    if (!chargeId) {
      console.error('MisticPay não retornou ID. Payload:', payload);
      return NextResponse.json({ error: 'MisticPay não retornou o ID da cobrança. Verifique o log.' }, { status: 502 });
    }

    // 6. Salva a transação pendente no banco de dados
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

    // 7. Retorna o QR Code para o frontend
    return NextResponse.json({
      success: true,
      chargeId,
      qrCode: qr,
      amountCents: cents,
      expiresAt: data.expires_at || data.expiresAt || null,
    });

  } catch (error) {
    console.error('Erro no Depósito:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Erro ao criar cobrança PIX.' },
      { status: 500 }
    );
  }
}
