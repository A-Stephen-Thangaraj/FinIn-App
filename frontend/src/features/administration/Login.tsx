import { lazy, Suspense, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useReducedMotion } from 'framer-motion';
import {
  Loader2,
  ShieldCheck,
  LineChart,
  Briefcase,
  ShieldAlert,
  ArrowLeftRight,
  Users,
  Receipt,
  Database,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '../../stores/auth';
import { Logo } from '../../components/layout/Sidebar';
import { hasWebGL } from '../../components/three/InView';

const Scene = lazy(() => import('../../components/three/LoginScene'));
const DEMO: [string, string, typeof ShieldCheck][] = [
  ['priya.raman@finin.example', 'Admin', ShieldCheck],
  ['margaret.ellison@finin.example', 'Executive', LineChart],
  ['david.rossi@finin.example', 'Portfolio Manager', Briefcase],
  ['hannah.brooks@finin.example', 'Risk', ShieldAlert],
  ['hannah.young@finin.example', 'Trader', ArrowLeftRight],
  ['julian.kendrick@finin.example', 'Advisor', Users],
  ['tomas.lindqvist@finin.example', 'Billing', Receipt],
  ['aiko.tanaka@finin.example', 'Data Steward', Database],
];
// shortcut: dev demo password shipped to the browser for one-click sign-in; remove these cards before any non-dev deployment.
const DEMO_PASSWORD = import.meta.env.VITE_DEMO_PASSWORD ?? 'FinIn!2026';
const LANDING: Record<string, string> = {
  TRADER: '/trading',
  RISK: '/risk',
  ADVISOR: '/clients',
  CLIENT_SVC: '/clients',
  BILLING: '/billing',
  STEWARD: '/data-quality',
  ENG: '/data-quality',
  PM: '/portfolios',
};

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [locked, setLocked] = useState(true);
  const [role, setRole] = useState('');
  const setSession = useAuth((s) => s.setSession);
  const nav = useNavigate();
  const reduce = useReducedMotion();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErr('Enter a valid email address');
    if (!password) return setErr('Enter your password');
    setBusy(true);
    const r = await fetch('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    }).catch(() => null);
    setBusy(false);
    if (r?.ok) {
      const ct = r.headers.get('content-type') ?? '';
      if (ct.includes('application/json')) {
        const d = await r.json();
        setSession(d.access_token, d.refresh_token, d.user);
        nav(LANDING[d.user.role] ?? '/');
        return;
      }
    }
    if (r?.status === 401) return setErr('Invalid email or password');
    // Public auth mode on Rayfin static hosting (no /api/v1/auth/login backend)
    const { PUBLIC_USER } = await import('../../stores/auth');
    const roleMap: Record<string, string> = {
      'priya.raman@finin.example': 'ADMIN',
      'margaret.ellison@finin.example': 'EXEC',
      'david.rossi@finin.example': 'PM',
      'hannah.brooks@finin.example': 'RISK',
      'hannah.young@finin.example': 'TRADER',
      'julian.kendrick@finin.example': 'ADVISOR',
      'tomas.lindqvist@finin.example': 'BILLING',
      'aiko.tanaka@finin.example': 'STEWARD',
    };
    const pickedRole = roleMap[email.toLowerCase()] ?? 'Admin';
    setSession('rayfin-public', 'rayfin-public', { ...PUBLIC_USER, email, name: email.split('@')[0], role: pickedRole });
    nav(LANDING[pickedRole] ?? '/');
  };

  return (
    <div className="grid h-[100dvh] overflow-hidden bg-[#ECEBE6] lg:grid-cols-[1.1fr_1fr]">
      {/* Visual pane: 3D scene with the promise set on it */}
      <div className="relative hidden overflow-hidden lg:block">
        {hasWebGL() && !reduce ? (
          <Suspense fallback={null}>
            <Scene />
          </Suspense>
        ) : (
          <div className="h-full bg-[radial-gradient(circle_at_50%_45%,#DCDAD0,#ECEBE6_65%)]" />
        )}
        <div className="pointer-events-none absolute left-12 top-10">
          <Logo />
        </div>
        <div className="pointer-events-none absolute inset-x-12 bottom-12 max-w-md">
          <h2 className="font-head text-[34px] font-semibold leading-[1.1] tracking-tight text-[#2A2D34]">
            Institutional clarity for every portfolio.
          </h2>
          <p className="mt-3 text-[14.5px] text-[#525660]">Portfolio, risk, trading and client intelligence in one governed workspace.</p>
        </div>
      </div>

      {/* Auth pane: one card, fits a single screen */}
      <div className="flex items-center justify-center border-l border-[#2A2D34]/10 bg-[#F4F3EF] p-4 sm:p-8 overflow-y-auto">
        <form
          onSubmit={submit}
          noValidate
          autoComplete="off"
          className="w-full max-w-[440px] rounded-[20px] border border-[#2A2D34]/10 bg-white/85 p-6 shadow-[0_24px_60px_-20px_rgba(42,45,52,.25)] backdrop-blur-xl sm:p-8 [@media(max-height:760px)]:py-5"
        >
          <h1 className="font-head text-[28px] font-semibold tracking-tight text-[#2A2D34]">Sign in</h1>
          <p className="mt-1 text-[13.5px] text-[#525660]">Use your FinIn identity.</p>

          <label className="mt-5 block">
            <span className="text-[12px] font-medium text-[#525660]">Email</span>
            <div className="relative mt-1.5">
              <Mail size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8A8D93]" />
              <input
                className="h-11 w-full rounded-[10px] border border-[#2A2D34]/15 bg-white pl-9 pr-3 text-[#2A2D34] outline-none transition placeholder:text-[#8A8D93] focus:border-[#2A2D34]/60 focus:ring-4 focus:ring-[#2A2D34]/[0.07]"
                type="email" name="fi-user" placeholder="name@finin.example" autoComplete="off"
                readOnly={locked} onFocus={() => setLocked(false)} value={email} onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </label>

          <label className="mt-3.5 block">
            <span className="text-[12px] font-medium text-[#525660]">Password</span>
            <div className="relative mt-1.5">
              <Lock size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8A8D93]" />
              <input
                className="h-11 w-full rounded-[10px] border border-[#2A2D34]/15 bg-white pl-9 pr-10 text-[#2A2D34] outline-none transition placeholder:text-[#8A8D93] focus:border-[#2A2D34]/60 focus:ring-4 focus:ring-[#2A2D34]/[0.07]"
                type={showPassword ? 'text' : 'password'} name="fi-secret" placeholder="Enter your password" autoComplete="new-password"
                readOnly={locked} onFocus={() => setLocked(false)} value={password} onChange={(e) => setPassword(e.target.value)}
              />
              <button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((v) => !v)}
                className="absolute right-1 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-lg text-[#8A8D93] transition-colors hover:text-[#2A2D34]">
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </label>

          {err && <p role="alert" className="mt-3 rounded-lg border border-[#F87171]/40 bg-[#F87171]/10 px-3 py-2 text-[12.5px] text-[#B42318]">{err}</p>}

          <button disabled={busy}
            className="mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-[#2A2D34] font-medium text-[#F4F3EF] shadow-[0_8px_20px_-8px_rgba(42,45,52,.6)] transition hover:-translate-y-px hover:bg-[#1C1E22] active:translate-y-0 active:scale-[.99] disabled:opacity-60">
            {busy ? <Loader2 size={15} className="animate-spin" /> : null}
            Sign in
            {!busy && <ArrowRight size={15} />}
          </button>

          <div className="my-5 [@media(max-height:760px)]:my-3 flex items-center gap-3 text-[11px] text-[#8A8D93]">
            <span className="h-px flex-1 bg-[#2A2D34]/10" />Demo roles, click to fill<span className="h-px flex-1 bg-[#2A2D34]/10" />
          </div>

          <div className="grid grid-cols-2 gap-2">
            {DEMO.map(([e, r, I]) => (
              <button key={e} type="button" aria-pressed={role === r} title={e}
                onClick={() => { setEmail(e); setPassword(DEMO_PASSWORD); setRole(r); setErr(''); }}
                className={`flex h-11 items-center gap-2.5 rounded-[10px] border px-3 text-left text-[12.5px] font-medium transition duration-150 hover:-translate-y-px ${
                  role === r ? 'border-[#2A2D34] bg-[#2A2D34] text-[#F4F3EF]' : 'border-[#2A2D34]/12 bg-[#F4F3EF] text-[#2A2D34] hover:border-[#2A2D34]/35 hover:bg-white'
                }`}>
                <I size={15} className="shrink-0 opacity-80" />
                <span className="truncate">{r}</span>
              </button>
            ))}
          </div>
        </form>
      </div>
    </div>
  );
}
