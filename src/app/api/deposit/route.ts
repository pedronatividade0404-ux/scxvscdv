import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const { amount, payerName, payerDocument } = await request.json();

    if (!amount || amount < 45) {
      return NextResponse.json({ error: 'Valor mínimo é R$ 45,00.' }, { status: 400 });
    }

    // 1. Autenticar na MisticPay (trocar client_id/secret por token)
    // Nota: A URL de autenticação pode variar. Verifique a documentação oficial.
    const authResponse = await fetch('https://api.misticpay.com/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: process.env.MISTICPAY_CLIENT_ID,
        client_secret: process.env.MISTICPAY_CLIENT_SECRET,
        grant_type: 'client_credentials',
      }),
    });

    const authData = await authResponse.json();
    const token = authData.access_token;

    // 2. Criar a cobrança PIX
    const chargeResponse = await fetch('https://api.misticpay.com/v1/pix/cash-in', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amount,
        description: 'Crédito de carteira NEXUS',
        payerName: payerName,
        payerDocument: payerDocument,
        transactionId: `nexus-${Date.now()}`, // Gerar um ID único
        // projectWebhook: 'https://seu-site.vercel.app/api/webhook/misticpay' // Opcional
      }),
    });

    const chargeData = await chargeResponse.json();

    if (!chargeResponse.ok) {
      throw new Error(chargeData.message || 'Erro ao criar cobrança.');
    }

    return NextResponse.json({
      success: true,
      qrCode: chargeData.qrCode, // Ajuste conforme a resposta real da API
      transactionId: chargeData.transactionId,
    });

  } catch (error) {
    console.error('Erro no Depósito:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Falha ao processar depósito.' },
      { status: 500 }
    );
  }
}