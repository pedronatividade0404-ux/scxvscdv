'use client';
import {useEffect,useState,FormEvent} from 'react';
import {useRouter} from 'next/navigation';
import {Activity,ArrowDownToLine,ArrowLeftRight,Box,ChevronRight,Clock3,Database,LayoutDashboard,LogOut,PlusCircle,ShieldCheck,Wallet,CheckCircle} from 'lucide-react';

type Data = {
  user: { id:string; username:string; balanceCents:number };
  transactions: any[];
  sandboxRuns: any[];
  cardChecks?: any[]; // Adicionado para o Checker
};

const brl = (n: number) => new Intl.NumberFormat('pt-BR', {style:'currency', currency:'BRL'}).format(n / 100);

export function AuthForm({mode}:{mode:'login'|'register'}) {
  const [username,setUsername] = useState('');
  const [password,setPassword] = useState('');
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const router = useRouter();

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const r = await fetch(`/api/auth/${mode}`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({username, password})
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      router.push('/dashboard');
      router.refresh();
    } catch(x) {
      setError(x instanceof Error ? x.message : 'Falha inesperada');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <a className="brand" href="/"><span className="brand-mark">N</span><span>NEXUS<span className="muted">PANEL</span></span></a>
        <div className="eyebrow">{mode === 'login' ? 'SECURE AUTHENTICATION' : 'CREATE YOUR ACCESS'}</div>
        <h1>{mode === 'login' ? 'Bem-vindo' : 'Criar conta'}<span className="period">.</span></h1>
        <p className="muted-text">{mode === 'login' ? 'Entre para acessar seu painel.' : 'Crie seu acesso ao workspace NEXUS.'}</p>
        <form className="form" onSubmit={submit}>
          <label>Nome de usuário</label>
          <input value={username} onChange={e=>setUsername(e.target.value)} minLength={3} maxLength={24} required autoComplete="username" placeholder="seu_usuario"/>
          <label>Senha</label>
          <input type="password" value={password} onChange={e=>setPassword(e.target.value)} minLength={mode === 'register' ? 10 : 1} required autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder={mode === 'register' ? 'Mínimo de 10 caracteres' : 'Sua senha'}/>
          {error && <div className="notice error">{error}</div>}
          <button className="btn" disabled={busy}>{busy ? 'AGUARDE...' : mode === 'login' ? 'ACESSAR PAINEL →' : 'CRIAR CONTA →'}</button>
        </form>
        <div className="links">
          <span>{mode === 'login' ? 'Primeiro acesso?' : 'Já possui acesso?'}</span>
          <a href={mode === 'login' ? '/register' : '/login'}>{mode === 'login' ? 'Criar conta' : 'Entrar'}</a>
        </div>
      </div>
    </div>
  );
}

export function AppShell({active, children}:{active:string; children:React.ReactNode}) {
  const [data,setData] = useState<Data|null>(null);
  const [err,setErr] = useState('');
  const router = useRouter();

  useEffect(() => {
    fetch('/api/me').then(async r => {
      if (r.status === 401) { router.push('/login'); return; }
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setData(j);
    }).catch(e => setErr(e.message));
  }, [router]);

  async function logout() {
    await fetch('/api/auth/logout', {method: 'POST'});
    router.push('/login');
    router.refresh();
  }

  const nav = [
    ['dashboard', 'Dashboard', '/dashboard', LayoutDashboard],
    ['deposit', 'Adicionar saldo', '/deposit', PlusCircle],
    ['checker', 'Card Checker', '/checker', ShieldCheck], // Nova aba
    ['sandbox', 'Sandbox', '/sandbox', Activity],
    ['history', 'Histórico', '/history', Clock3]
  ] as const;

  return (
    <div className="shell">
      <aside className="sidebar">
        <a className="brand" href="/dashboard"><span className="brand-mark">N</span><span>NEXUS<span className="muted">PANEL</span></span></a>
        <nav className="nav">
          {nav.map(([id, label, url, Icon]) => (
            <a key={id} className={active === id ? 'active' : ''} href={url}>
              <Icon size={16}/>&nbsp; {label}
            </a>
          ))}
        </nav>
        <div className="side-foot">
          <div className="eyebrow">{data?.user.username || 'NEXUS USER'}</div>
          <div className="balance">{data ? brl(data.user.balanceCents) : '—'}</div>
          <button className="btn secondary" style={{marginTop:18, width:'100%'}} onClick={logout}>
            <LogOut size={14} style={{verticalAlign:'middle'}}/> Sair
          </button>
        </div>
      </aside>
      <main className="main">
        {err && <div className="notice error">{err}</div>}
        {children}
      </main>
    </div>
  );
}

export function Dashboard() {
  const [data,setData] = useState<Data|null>(null);
  useEffect(() => { fetch('/api/me').then(r => r.json()).then(setData); }, []);
  const tx = data?.transactions || [];
  const runs = data?.sandboxRuns || [];
  const checks = data?.cardChecks || [];

  return (
    <>
      <header className="heading">
        <div>
          <div className="eyebrow">OVERVIEW / 01</div>
          <h1>Dashboard<span className="period">.</span></h1>
          <p>Visão geral da sua conta e atividade recente.</p>
        </div>
        <div className="status"><Activity size={13} style={{verticalAlign:'middle'}}/> &nbsp; ALL SYSTEMS NORMAL</div>
      </header>
      <div className="grid">
        <div className="stat">
          <div className="stat-label">SALDO DISPONÍVEL</div>
          <div className="stat-value">{data ? brl(data.user.balanceCents) : '—'}</div>
          <div className="stat-foot">CARTEIRA NEXUS · BRL</div>
        </div>
        <div className="stat">
          <div className="stat-label">TRANSAÇÕES</div>
          <div className="stat-value">{tx.length}</div>
          <div className="stat-foot">OPERAÇÕES REGISTRADAS</div>
        </div>
        <div className="stat">
          <div className="stat-label">CHECAGENS</div>
          <div className="stat-value">{checks.length}</div>
          <div className="stat-foot">CARTÕES VALIDADOS</div>
        </div>
        <div className="stat">
          <div className="stat-label">STATUS DA CONTA</div>
          <div className="stat-value" style={{fontSize:22}}>ACTIVE</div>
          <div className="stat-foot">NEXUS CORE</div>
        </div>
      </div>
      <div className="section">
        <h2>Atividade recente</h2>
        <a className="muted-text" href="/history">VER HISTÓRICO →</a>
      </div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>DESCRIÇÃO</th><th>TIPO</th><th>DATA</th><th>VALOR</th></tr></thead>
          <tbody>
            {tx.slice(0,8).map(t => (
              <tr key={t.id}>
                <td>{t.description}</td>
                <td><span className="tag">{t.type.toUpperCase()}</span></td>
                <td>{new Date(t.createdAt).toLocaleString('pt-BR')}</td>
                <td className={t.amountCents >= 0 ? 'positive' : 'negative'}>
                  {t.amountCents >= 0 ? '+' : '−'} {brl(Math.abs(t.amountCents))}
                </td>
              </tr>
            ))}
            {!tx.length && <tr><td className="empty" colSpan={4}>Nenhuma transação registrada.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function Checker() {
  const [cardsInput, setCardsInput] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [balance, setBalance] = useState<number | null>(null);

  async function handleCheck(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setResults([]);

    const cards = cardsInput.split('\n').map(c => c.trim()).filter(Boolean);
    
    if (cards.length === 0) {
      setError('Insira pelo menos um cartão.');
      setBusy(false);
      return;
    }

    try {
      const res = await fetch('/api/checker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cards })
      });

      const data = await res.json();

      if (!res.ok) throw new Error(data.error || 'Erro ao validar cartões.');

      setResults(data.results);
      setBalance(data.newBalance);

    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro desconhecido.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="heading">
        <div>
          <div className="eyebrow">VALIDATION / 05</div>
          <h1>Card Checker<span className="period">.</span></h1>
          <p>Valide cartões em lote. LIVE R$ 1,00 · DEAD/UNKNOWN R$ 0,50.</p>
        </div>
        <div className="status"><CheckCircle size={13} style={{verticalAlign:'middle'}}/> &nbsp; CHKR.CC GATEWAY</div>
      </header>

      <div className="panel form">
        <div className="eyebrow">NOVA VALIDAÇÃO</div>
        {error && <div className="notice error">{error}</div>}
        
        <form onSubmit={handleCheck}>
          <label>Cartões (um por linha)</label>
          <textarea 
            value={cardsInput}
            onChange={e => setCardsInput(e.target.value)}
            rows={6}
            placeholder="4242424242424242|12|2025|123"
            style={{width:'100%', padding:'14px', background:'#090b0e', border:'1px solid #30353d', borderRadius:'7px', color:'#fff', fontFamily:'DM Mono'}}
            required
          />
          <button className="btn" disabled={busy}>
            {busy ? 'VALIDANDO...' : 'INICIAR VALIDAÇÃO →'}
          </button>
        </form>

        {results.length > 0 && (
          <div className="table-wrap" style={{marginTop: 24}}>
            <table>
              <thead><tr><th>CARTÃO</th><th>STATUS</th><th>BIN / BANCO</th></tr></thead>
              <tbody>
                {results.map((r, i) => (
                  <tr key={i}>
                    <td>{r.card}</td>
                    <td>
                      <span className={`tag ${r.status === 'LIVE' ? 'positive' : r.status === 'DEAD' ? 'negative' : ''}`}>
                        {r.status}
                      </span>
                    </td>
                    <td>{r.bin || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {balance !== null && (
          <div className="notice success" style={{marginTop: 24}}>
            Saldo restante: <strong>{brl(balance)}</strong>
          </div>
        )}
      </div>
    </>
  );
}

// Mantenha os outros componentes (Deposit, Sandbox, History) iguais...
export function Deposit() {
  const [amount,setAmount] = useState('45,00');
  const [message,setMessage] = useState('');
  const [charge,setCharge] = useState<any>(null);
  const [busy,setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setMessage(''); setCharge(null);
    try {
      const cents = Math.round(Number(amount.replace(',','.')) * 100);
      const r = await fetch('/api/deposit', {
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({amountCents:cents})
      });
      const j = await r.json();
      if(!r.ok) throw new Error(j.error);
      setCharge(j);
    } catch(e) {
      setMessage(e instanceof Error ? e.message : 'Falha ao criar cobrança');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="heading">
        <div>
          <div className="eyebrow">WALLET / 02</div>
          <h1>Adicionar saldo<span className="period">.</span></h1>
          <p>Adicione fundos à sua carteira usando PIX.</p>
        </div>
      </header>
      <div className="panel form">
        <div className="eyebrow">NOVA COBRANÇA PIX · MISTICPay</div>
        <form onSubmit={submit}>
          <label>Valor em reais (mínimo R$ 45,00)</label>
          <input value={amount} onChange={e=>setAmount(e.target.value)} inputMode="decimal" required/>
          <button className="btn" disabled={busy}>{busy ? 'CRIANDO...' : 'GERAR COBRANÇA PIX →'}</button>
        </form>
        {message && <div className="notice error">{message}</div>}
        {charge && (
          <div className="notice success">
            <b>Cobrança criada</b>
            <p>Valor: {brl(charge.amountCents)}</p>
            {charge.qrCode ? (
              <>
                <p>PIX copia e cola:</p>
                <div className="qr">{charge.qrCode}</div>
                <button className="btn secondary" style={{marginTop:12}} onClick={() => navigator.clipboard.writeText(charge.qrCode)}>COPIAR PIX</button>
              </>
            ) : (
              <p>QR Code não retornado pela API.</p>
            )}
          </div>
        )}
      </div>
      <div className="notice">O saldo só será creditado após confirmação do webhook assinado da MisticPay.</div>
    </>
  );
}

export function Sandbox() {
  const [reference,setReference] = useState('TEST-ORDER-001');
  const [scenario,setScenario] = useState('approved');
  const [msg,setMsg] = useState('');
  const [result,setResult] = useState<any>(null);
  const [busy,setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(''); setResult(null);
    try {
      const r = await fetch('/api/sandbox', {
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({reference,scenario})
      });
      const j = await r.json();
      if(!r.ok) throw new Error(j.error);
      setResult(j.run);
      setMsg('Simulação concluída. Nenhuma transação financeira real foi executada.');
    } catch(e) {
      setMsg(e instanceof Error ? e.message : 'Erro');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="heading">
        <div>
          <div className="eyebrow">TEST ENVIRONMENT / 03</div>
          <h1>Sandbox<span className="period">.</span></h1>
          <p>Simule cenários de pagamento usando referências fictícias.</p>
        </div>
        <div className="status">SIMULAÇÃO LOCAL</div>
      </header>
      <div className="panel form">
        <div className="eyebrow">NOVA SIMULAÇÃO · SANDBOX</div>
        <form onSubmit={submit}>
          <label>Referência fictícia</label>
          <input value={reference} onChange={e=>setReference(e.target.value)} minLength={4} maxLength={40} required/>
          <label>Cenário de teste</label>
          <select value={scenario} onChange={e=>setScenario(e.target.value)}>
            <option value="approved">Aprovado — débito simulado de R$ 1,00</option>
            <option value="declined">Recusado — débito simulado de R$ 0,50</option>
            <option value="unknown">Inconclusivo — débito simulado de R$ 0,50</option>
          </select>
          <button className="btn" disabled={busy}>{busy ? 'PROCESSANDO...' : 'EXECUTAR SIMULAÇÃO →'}</button>
        </form>
        {msg && <div className={`notice ${result ? 'success' : 'error'}`}>{msg}</div>}
        {result && (
          <div className="panel">
            <div className="eyebrow">SIMULATION RESULT</div>
            <h2>{result.status}</h2>
            <p>Referência: {result.reference}</p>
            <p>Débito simulado: {brl(result.feeCents)}</p>
          </div>
        )}
      </div>
    </>
  );
}

export function History() {
  const [data,setData] = useState<Data|null>(null);
  useEffect(() => { fetch('/api/me').then(r => r.json()).then(setData); }, []);
  const tx = data?.transactions || [];

  return (
    <>
      <header className="heading">
        <div>
          <div className="eyebrow">ACCOUNT / 04</div>
          <h1>Histórico<span className="period">.</span></h1>
          <p>Todas as movimentações da sua carteira.</p>
        </div>
      </header>
      <div className="table-wrap">
        <table>
          <thead><tr><th>DESCRIÇÃO</th><th>TIPO</th><th>DATA</th><th>VALOR</th><th>STATUS</th></tr></thead>
          <tbody>
            {tx.map(t => (
              <tr key={t.id}>
                <td>{t.description}</td>
                <td><span className="tag">{t.type.toUpperCase()}</span></td>
                <td>{new Date(t.createdAt).toLocaleString('pt-BR')}</td>
                <td className={t.amountCents >= 0 ? 'positive' : 'negative'}>
                  {t.amountCents >= 0 ? '+' : '−'} {brl(Math.abs(t.amountCents))}
                </td>
                <td><span className="tag">{t.type === 'deposit_pending' ? 'PENDENTE' : 'REGISTRADO'}</span></td>
              </tr>
            ))}
            {!tx.length && <tr><td colSpan={5} className="empty">Seu histórico está vazio.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
