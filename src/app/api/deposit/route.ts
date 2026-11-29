import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { getSessionUser } from '@/lib/auth';
import { readState, writeState } from '@/lib/store';
import { MisticPay } from 'misticpay';

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

    const body = await req.json();
    const { amountCents, payerDocument } = body;
    const cents = Number(amountCents);

    if (!Number.isInteger(cents) || cents < 4500 || cents > 100000000) {
      return NextResponse.json({ error: 'Valor inválido. O valor deve ser entre R$ 45,00 e R$ 1.000.000,00.' }, { status: 400 });
    }

    const clientId = process.env.MISTICPAY_CLIENT_ID;
    const clientSecret = process.env.MISTICPAY_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      return NextResponse.json({ error: 'MisticPay não configurada.' }, { status: 503 });
    }

    // Inicializa a biblioteca
    const misticpay = new MisticPay({
      client_id: clientId,
      client_secret: clientSecret
    });

    const idem = `nexus-${randomUUID()}`;
    const payerName = user.username || 'Cliente Nexus';
    
    // Garante um CPF válido
    const finalDocument = payerDocument && payerDocument.replace(/\D/g, '').length >= 11 
      ? payerDocument.replace(/\D/g, '') 
      : '12345678909';

    // Chama a biblioteca para criar o PIX
    const payload = await misticpay.pix.cashIn({
      amount: cents / 100,
      description: `Crédito de carteira NEXUS - ${user.username}`,
      payerName: payerName,
      payerDocument: finalDocument,
      transactionId: idem,
    });

    // A biblioteca retorna exatamente a estrutura da imagem que você enviou
    const data = payload.data; 
    
    if (!data || !data.transactionId) {
      console.error('MisticPay não retornou ID. Payload:', payload);
      return NextResponse.json({ error: 'MisticPay não retornou o ID da cobrança.' }, { status: 502 });
    }

    // Usa os campos corretos definidos pela biblioteca
    const chargeId = String(data.transactionId);
    const qr = String(data.copyPaste || data.qrCodeBase64 || '');

    // Salva no banco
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
      qrCode: qr, // Envia o "copia e cola" para o frontend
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
