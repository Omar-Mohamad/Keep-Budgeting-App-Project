import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  FileSpreadsheet,
  FolderLock,
  Globe,
  Loader2,
  ShieldCheck,
  Sparkles,
  WifiOff,
  X,
} from "lucide-react";
import { Btn, Card, KeepMark, Logo, cx } from "../ui";
import { CURRENCIES, fmt } from "../data";
import { CURRENCY_AR_NAME, MONTHS_AR, currencyLabel, useI18n } from "../i18n";
import type { UserProfile } from "../Shell";

const LANDING_PAGE_CSS = `
@property --a{syntax:'<angle>';initial-value:0deg;inherits:false}
.keep-lp{
  --paper:#fff;--bg2:#F6F7F9;--ink:#202124;--mut:#5F6368;--card:#fff;--ln:#E3E6EA;--g:#4ADE80;--bl:#0D47A1;
  font:400 16px/1.5 Inter,'IBM Plex Sans Arabic',system-ui,sans-serif;
  color:var(--ink);
  background:var(--paper);
  -webkit-font-smoothing:antialiased;
  overflow-x:clip;
  min-height:100vh;
}
@media(prefers-color-scheme:dark){
  .keep-lp:not([data-theme=light]){--paper:#111214;--bg2:#17181B;--ink:#F1F3F4;--mut:#9AA0A6;--card:#1E1F23;--ln:#2A2B30}
}
.keep-lp[data-theme=dark]{--paper:#111214;--bg2:#17181B;--ink:#F1F3F4;--mut:#9AA0A6;--card:#1E1F23;--ln:#2A2B30}
.keep-lp *,.keep-lp *::before,.keep-lp *::after{box-sizing:border-box}
.keep-lp .sf{font-family:'Instrument Serif','IBM Plex Sans Arabic',Georgia,serif;font-style:italic;font-weight:400}
.keep-lp[dir=rtl] .sf{font-family:'IBM Plex Sans Arabic',system-ui,sans-serif;font-style:normal;font-weight:700;letter-spacing:-.02em;line-height:1.15}
.keep-lp a{color:inherit;text-decoration:none}

.keep-lp .nav{position:fixed;top:0;left:0;right:0;z-index:50;display:flex;justify-content:space-between;align-items:center;padding:22px 48px;transition:padding .4s,background .4s,border-color .4s;color:#fff}
.keep-lp .nav.s{padding:12px 32px;background:rgba(8,13,28,.72);backdrop-filter:blur(16px);border-bottom:1px solid rgba(255,255,255,.08)}
.keep-lp .br{display:flex;align-items:center;gap:12px;font:700 26px Inter,'IBM Plex Sans Arabic',system-ui,sans-serif;letter-spacing:-.05em}
.keep-lp .lg{width:42px;height:42px;border-radius:10px;background:#202124;box-shadow:inset 0 0 0 1px rgba(255,255,255,.14);display:grid;place-items:center;flex:none}
.keep-lp .lg svg{width:42px;height:42px}
.keep-lp .nl{display:flex;gap:40px;font-weight:500;font-size:15px;color:#C5CCE0}
.keep-lp .nl a:hover{color:#fff}
.keep-lp .nav-act{display:flex;align-items:center;gap:10px}

.keep-lp .btn{display:inline-flex;align-items:center;justify-content:center;gap:10px;border-radius:99px;font-weight:600;padding:16px 30px;transition:box-shadow .3s,background .25s,opacity .2s;will-change:transform;position:relative;overflow:hidden;cursor:pointer;border:0}
.keep-lp .btn:disabled{opacity:.72;cursor:not-allowed}
.keep-lp .b1{background:#fff;color:#202124;box-shadow:0 20px 50px -14px rgba(255,255,255,.35)}
.keep-lp .b1:hover:not(:disabled){box-shadow:0 24px 60px -10px rgba(74,222,128,.55)}
.keep-lp .b2{border:1px solid rgba(255,255,255,.3);color:#fff;background:rgba(255,255,255,.06)}
.keep-lp .b2:hover:not(:disabled){background:rgba(255,255,255,.14)}
.keep-lp .b3{background:#202124;color:#fff;box-shadow:inset 0 0 0 1px rgba(255,255,255,.12);font-size:18px;padding:20px 38px}
.keep-lp .b3::after,.keep-lp .b1::after{content:"";position:absolute;top:0;left:-60%;width:40%;height:100%;background:linear-gradient(100deg,transparent,rgba(120,120,120,.28),transparent);transform:skewX(-20deg);animation:lp-shine 4.5s infinite}
@keyframes lp-shine{0%,60%{left:-60%}100%{left:130%}}

.keep-lp .ms{width:20px;height:20px;display:grid;grid-template:1fr 1fr/1fr 1fr;gap:2px;flex:none}
.keep-lp .ms i:nth-child(1){background:#F25022}
.keep-lp .ms i:nth-child(2){background:#7FBA00}
.keep-lp .ms i:nth-child(3){background:#00A4EF}
.keep-lp .ms i:nth-child(4){background:#FFB900}

.keep-lp .hero{position:relative;background:linear-gradient(135deg,#111214,#202124);color:#fff;padding:170px 24px 150px;text-align:center;overflow:hidden}
.keep-lp .bl{position:absolute;border-radius:50%;filter:blur(70px);pointer-events:none;transition:transform .6s ease-out}
.keep-lp .bl.a{width:900px;height:900px;left:-300px;top:-380px;background:rgba(255,255,255,.10);animation:lp-dr 14s ease-in-out infinite alternate}
.keep-lp .bl.b{width:760px;height:760px;right:-240px;bottom:-60px;background:rgba(74,222,128,.22);animation:lp-dr 17s ease-in-out infinite alternate-reverse}
@keyframes lp-dr{to{translate:60px 40px}}
.keep-lp .dots{position:absolute;inset:0;background-image:radial-gradient(rgba(255,255,255,.16) 1px,transparent 1.5px);background-size:34px 34px;-webkit-mask-image:radial-gradient(ellipse 60% 50% at 50% 30%,#000,transparent);mask-image:radial-gradient(ellipse 60% 50% at 50% 30%,#000,transparent)}

.keep-lp h1{position:relative;font-size:clamp(54px,9.6vw,128px);line-height:.98;letter-spacing:-.025em;margin:0 auto 28px;max-width:1100px}
.keep-lp[dir=rtl] h1{font-size:clamp(42px,7.2vw,96px);line-height:1.12}
.keep-lp .w{display:inline-block;overflow:hidden;vertical-align:top;padding:0 .05em .08em}
.keep-lp .gr{background:linear-gradient(90deg,#4ADE80,#B6F7D0,#4ADE80);background-size:200% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:lp-sh 5s linear infinite}
@keyframes lp-sh{to{background-position:-200% 0}}
.keep-lp .sub{position:relative;color:#AEB7CB;font-size:clamp(17px,2vw,21px);max-width:660px;margin:0 auto 38px}
.keep-lp .ct{position:relative;display:flex;gap:16px;justify-content:center;flex-wrap:wrap}

.keep-lp .stage{position:relative;max-width:1160px;margin:70px auto 0;perspective:1600px;text-align:start}
.keep-lp .win{display:grid;grid-template-columns:200px 1fr;background:#F5F6F8;border-radius:28px;overflow:hidden;color:#202124;box-shadow:0 60px 120px -30px rgba(0,0,0,.65);border:1px solid rgba(255,255,255,.4);transform-origin:50% 100%;will-change:transform}
.keep-lp .sbr{background:#fff;padding:24px 16px;font-size:14px;font-weight:500;color:#80868B}
.keep-lp .sbr .br{color:#202124;font-size:20px;margin:0 8px 26px}
.keep-lp .sbr .lg{width:34px;height:34px}
.keep-lp .sbr .lg svg{width:34px;height:34px}
.keep-lp .sbr p{padding:10px 14px;border-radius:11px;margin:0}
.keep-lp .sbr p.on{background:#F1F3F4;color:#202124;font-weight:600}

.keep-lp .mn{padding:26px 28px;display:grid;grid-template-columns:2.2fr 1fr 1fr;gap:16px}
.keep-lp .mn h4{grid-column:1/-1;font-size:24px;letter-spacing:-.03em;margin:0;font-weight:700}
.keep-lp .mn h4 small{display:block;font:400 13px Inter,'IBM Plex Sans Arabic',system-ui,sans-serif;color:#80868B;letter-spacing:0}
.keep-lp .cd{background:#fff;border-radius:20px;padding:20px;box-shadow:0 8px 26px -10px rgba(20,30,70,.15)}
.keep-lp .cd small{color:#5F6368;font-size:13px;font-weight:500;display:block}
.keep-lp .cd b{display:block;font-size:24px;letter-spacing:-.04em;margin-top:8px}
.keep-lp .hc{background:#EEF0F3;box-shadow:none}
.keep-lp .hc b{font-size:clamp(30px,4.4vw,48px);margin:6px 0 14px}
.keep-lp .pp{display:inline-block;font-size:12px;font-weight:500;padding:5px 11px;border-radius:99px;margin:0 6px 14px 0}
.keep-lp .pg{background:#E8F5E9;color:#1B5E20}
.keep-lp .pb{background:#E3F2FD;color:#0D47A1}
.keep-lp .trk{height:8px;border-radius:9px;background:#fff;overflow:hidden}
.keep-lp .trk i{display:block;height:100%;width:0;background:#EF9A9A;border-radius:9px;transition:width 1.6s cubic-bezier(.2,.8,.2,1) .6s}
.keep-lp .in .trk i{width:35%}

.keep-lp .ch{grid-column:span 2;height:190px}
.keep-lp .bars{display:flex;align-items:flex-end;gap:14px;height:120px;margin-top:20px}
.keep-lp .bar{width:16px;height:var(--h);border-radius:5px;background:#A5D6A7;transform:scaleY(0);transform-origin:bottom;transition:transform 1.1s cubic-bezier(.2,.8,.2,1) calc(.5s + var(--i)*110ms)}
.keep-lp .bar.r{background:#EF9A9A}
.keep-lp .in .bar{transform:none}

.keep-lp .dn{display:flex;align-items:center;gap:14px;font-size:12px;font-weight:500}
.keep-lp .dn svg{width:96px;flex:none;transform:rotate(-90deg)}
.keep-lp .dn circle{fill:none;stroke-width:15;stroke-dasharray:0 252;transition:stroke-dasharray 1.4s cubic-bezier(.2,.8,.2,1) 1s}
.keep-lp .in .dn circle{stroke-dasharray:var(--s) 252}

.keep-lp .chip{position:absolute;background:#fff;color:#202124;border-radius:20px;padding:14px 18px;box-shadow:0 30px 60px -18px rgba(0,0,0,.5);font-size:13px;display:flex;gap:12px;align-items:center;animation:lp-fl 6s ease-in-out infinite alternate;z-index:2}
.keep-lp .chip b{display:block;font-size:15px}
.keep-lp .chip span{color:#80868B}
.keep-lp .ci{width:42px;height:42px;border-radius:13px;background:#FFEBEE;flex:none}
@keyframes lp-fl{to{translate:0 -16px}}

.keep-lp .lp-sec{padding:130px 24px}
.keep-lp .in2{max-width:1200px;margin:0 auto}
.keep-lp .ey{font-size:13px;font-weight:600;letter-spacing:.18em;text-transform:uppercase;color:var(--mut);text-align:center;margin:0}
.keep-lp[dir=rtl] .ey{letter-spacing:0}
.keep-lp h2{font-size:clamp(36px,5.4vw,64px);line-height:1.05;letter-spacing:-.045em;text-align:center;margin:18px auto 60px;max-width:900px;font-weight:700}
.keep-lp[dir=rtl] h2{letter-spacing:-.01em;line-height:1.18}

.keep-lp .features-sec{background:var(--bg2)}
.keep-lp .bn{display:grid;grid-template-columns:repeat(6,1fr);gap:24px}
.keep-lp .fc{grid-column:span 2;min-height:300px;border-radius:30px;padding:36px;display:flex;flex-direction:column;justify-content:space-between;background:var(--card);box-shadow:0 14px 40px -18px rgba(20,30,70,.2);position:relative;overflow:hidden;color:var(--ink);transition:transform .5s cubic-bezier(.2,.8,.2,1),box-shadow .4s}
.keep-lp .fc.w2{grid-column:span 4}
.keep-lp .fc.w3{grid-column:span 2}
.keep-lp .fc::before{content:"";position:absolute;inset:0;background:radial-gradient(420px circle at var(--mx,50%) var(--my,0),rgba(74,222,128,.16),transparent 45%);opacity:0;transition:opacity .3s;pointer-events:none}
.keep-lp .fc:hover::before{opacity:1}
.keep-lp .fc:hover{transform:translateY(-8px)}
.keep-lp .ic{width:54px;height:54px;border-radius:17px;display:grid;place-items:center;position:relative}
.keep-lp .ic svg{width:28px;height:28px;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.keep-lp .fc h3{font-size:26px;letter-spacing:-.04em;margin:0 0 10px;position:relative;font-weight:700}
.keep-lp[dir=rtl] .fc h3{letter-spacing:-.01em}
.keep-lp .fc p{color:var(--mut);position:relative;max-width:520px;margin:0}
.keep-lp .fc.tinted{color:#202124}
.keep-lp .fc.tinted p{color:#5F6368}

.keep-lp .how-sec{background:var(--paper)}
.keep-lp .st{display:grid;grid-template-columns:repeat(3,1fr);gap:24px;max-width:1200px;margin:0 auto}
.keep-lp .sc{background:var(--bg2);border-radius:30px;padding:40px 36px;border:1px solid transparent;transition:border-color .6s cubic-bezier(.2,.8,.2,1),transform .6s cubic-bezier(.2,.8,.2,1),box-shadow .6s cubic-bezier(.2,.8,.2,1)}
.keep-lp .sc.on{border-color:rgba(74,222,128,.7);transform:translateY(-10px);box-shadow:0 30px 60px -28px rgba(34,197,94,.5)}
.keep-lp .sc .n{font-size:80px;line-height:1;color:var(--g);margin-bottom:16px}
.keep-lp .sc h3{font-size:24px;letter-spacing:-.04em;margin:0 0 10px;font-weight:700}
.keep-lp[dir=rtl] .sc h3{letter-spacing:-.01em}
.keep-lp .sc p{color:var(--mut);margin:0}

.keep-lp .privacy-sec{background:linear-gradient(135deg,#111214,#202124);color:#fff;position:relative;overflow:hidden}
.keep-lp .pv{display:grid;grid-template-columns:1fr 1fr;gap:80px;align-items:center}
.keep-lp .pv .ey{text-align:start;color:var(--g)}
.keep-lp .pv h2{text-align:start;margin:18px 0 22px;color:#fff}
.keep-lp .pv p.l{color:#AEB7CB;font-size:19px;max-width:520px;margin:0}
.keep-lp .pc{position:relative;border-radius:34px;padding:2px;background:conic-gradient(from var(--a),transparent 0 70%,#4ADE80 85%,transparent);animation:lp-sp 6s linear infinite}
@keyframes lp-sp{to{--a:360deg}}
.keep-lp .pi{background:#fff;color:#202124;border-radius:32px;padding:36px;display:grid;gap:18px}
.keep-lp .pi h5{font-size:23px;letter-spacing:-.04em;margin:0;font-weight:700}
.keep-lp[dir=rtl] .pi h5{letter-spacing:-.01em}
.keep-lp .pa{background:#F1F3F4;border-radius:16px;padding:14px 18px;font-weight:500}
.keep-lp .pa small{display:block;color:#80868B;font-weight:400;font-size:13px}
.keep-lp .pr{display:flex;gap:14px;align-items:center;font-weight:500;font-size:15px}
.keep-lp .pr:nth-of-type(n+3){color:#5F6368}
.keep-lp .pr u{flex:none;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;text-decoration:none;font-size:14px;font-weight:700;background:#FFEBEE;color:#B71C1C}
.keep-lp .pr u.ok{background:#E8F5E9;color:#1B5E20}

.keep-lp .cta{text-align:center;background:var(--paper)}
.keep-lp .cta .lg{width:88px;height:88px;border-radius:22px;margin:0 auto 26px;animation:lp-fl 4s ease-in-out infinite alternate;box-shadow:0 30px 50px -20px rgba(0,0,0,.45)}
.keep-lp .cta .lg svg{width:88px;height:88px}
.keep-lp .cta h2{font-size:clamp(46px,8vw,96px);margin:0 auto 24px;line-height:1;font-weight:400}
.keep-lp[dir=rtl] .cta h2{font-size:clamp(38px,6vw,74px);font-weight:700;line-height:1.15}
.keep-lp .cta p{color:var(--mut);font-size:20px;max-width:560px;margin:0 auto 38px}

.keep-lp footer{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:16px;padding:36px 48px;background:var(--bg2);color:var(--mut);font-size:15px}
.keep-lp footer .br{color:var(--ink);font-size:20px}
.keep-lp footer .lg,.keep-lp footer .lg svg{width:32px;height:32px}

@media(max-width:900px){
  .keep-lp .nl{display:none}
  .keep-lp .nav{padding:16px 22px}
  .keep-lp .win{grid-template-columns:1fr}
  .keep-lp .sbr{display:none}
  .keep-lp .mn{grid-template-columns:1fr 1fr}
  .keep-lp .hc{grid-column:1/-1}
  .keep-lp .ch{grid-column:1/-1}
  .keep-lp .chip{display:none}
  .keep-lp .bn,.keep-lp .st,.keep-lp .pv{grid-template-columns:1fr}
  .keep-lp .fc,.keep-lp .fc.w2,.keep-lp .fc.w3{grid-column:auto}
  .keep-lp .pv{gap:48px}
  .keep-lp footer{padding:28px 22px}
}
@media(prefers-reduced-motion:reduce){
  .keep-lp *,.keep-lp *::before,.keep-lp *::after{animation:none!important;transition:none!important}
  .keep-lp .bar{transform:none}
  .keep-lp .trk i{width:35%}
  .keep-lp .dn circle{stroke-dasharray:var(--s) 252}
  .keep-lp .win{transform:none!important}
}
`;

const EASE_EXPO = [0.2, 0.8, 0.2, 1] as const;

const MsMark = () => (
  <svg width="18" height="18" viewBox="0 0 21 21">
    <rect width="10" height="10" fill="#F25022" />
    <rect x="11" width="10" height="10" fill="#7FBA00" />
    <rect y="11" width="10" height="10" fill="#00A4EF" />
    <rect x="11" y="11" width="10" height="10" fill="#FFB900" />
  </svg>
);

const MsGridMark = () => (
  <span className="ms" aria-hidden="true">
    <i />
    <i />
    <i />
    <i />
  </span>
);

function MagneticButton({
  children,
  className,
  style,
  onClick,
  href,
  disabled,
}: {
  children: React.ReactNode;
  className?: string;
  style?: CSSProperties;
  onClick?: () => void;
  href?: string;
  disabled?: boolean;
}) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const springX = useSpring(x, { stiffness: 300, damping: 22 });
  const springY = useSpring(y, { stiffness: 300, damping: 22 });

  const handleMove = (e: React.PointerEvent<HTMLElement>) => {
    if (disabled) return;
    const rect = e.currentTarget.getBoundingClientRect();
    x.set((e.clientX - rect.left - rect.width / 2) * 0.18);
    y.set((e.clientY - rect.top - rect.height / 2) * 0.28);
  };

  const handleLeave = () => {
    x.set(0);
    y.set(0);
  };

  if (href) {
    return (
      <motion.a
        href={href}
        style={{ ...style, x: springX, y: springY }}
        onPointerMove={handleMove}
        onPointerLeave={handleLeave}
        className={className}
      >
        {children}
      </motion.a>
    );
  }

  return (
    <motion.button
      type="button"
      disabled={disabled}
      onClick={onClick}
      style={{ ...style, x: springX, y: springY }}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      className={className}
    >
      {children}
    </motion.button>
  );
}

function BentoCard({
  children,
  className,
  style,
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  style?: CSSProperties;
  delay?: number;
}) {
  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - rect.top}px`);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 46, scale: 0.97 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.18 }}
      transition={{ duration: 0.95, delay, ease: EASE_EXPO }}
      onPointerMove={handleMove}
      style={style}
      className={className}
    >
      {children}
    </motion.div>
  );
}

function Shell({
  children,
  wide = false,
}: {
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden bg-[#fafbfb] px-4 py-10">
      <div className="grid-bg pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_70%)]" />
      <div className="pointer-events-none absolute -left-32 top-10 size-96 rounded-full bg-save-bg blur-3xl" />
      <div className="pointer-events-none absolute -right-32 bottom-0 size-96 rounded-full bg-income-bg blur-3xl" />
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className={cx("relative w-full", wide ? "max-w-5xl" : "max-w-md")}
      >
        {children}
      </motion.div>
    </div>
  );
}

export function Login({
  onSignIn,
  state,
}: {
  onSignIn: () => void;
  state: "idle" | "loading" | "error" | "declined";
}) {
  const { lang, isAr, setLang } = useI18n();
  const [navScrolled, setNavScrolled] = useState(false);
  const [heroActive, setHeroActive] = useState(false);
  const [balanceVal, setBalanceVal] = useState(0);
  const [activeStep, setActiveStep] = useState(-1);

  const stageRef = useRef<HTMLDivElement>(null);
  const stepsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = "keep-instrument-serif-font";
    if (!document.getElementById(id)) {
      const link = document.createElement("link");
      link.id = id;
      link.rel = "stylesheet";
      link.href =
        "https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@1&display=swap";
      document.head.appendChild(link);
    }
  }, []);

  useEffect(() => {
    const onScroll = () => setNavScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (state === "error" || state === "declined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [state]);

  useEffect(() => {
    let rafId = 0;
    const startTimer = window.setTimeout(() => {
      setHeroActive(true);
      const end = 31707.75;
      const t0 = performance.now() + 700;

      const tick = (now: number) => {
        const p = Math.min(Math.max((now - t0) / 1800, 0), 1);
        const v = end * (1 - Math.pow(1 - p, 4));
        setBalanceVal(v);
        if (p < 1) {
          rafId = requestAnimationFrame(tick);
        }
      };
      rafId = requestAnimationFrame(tick);
    }, 120);

    return () => {
      window.clearTimeout(startTimer);
      cancelAnimationFrame(rafId);
    };
  }, []);

  const formattedNum = balanceVal.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const displayBalance = isAr
    ? `${formattedNum}\u202Fج.م`
    : `E£ ${formattedNum}`;

  const { scrollYProgress: stageScroll } = useScroll({
    target: stageRef,
    offset: ["start 0.9", "start 0.15"],
  });
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const smoothPtrX = useSpring(pointerX, { stiffness: 180, damping: 25 });
  const smoothPtrY = useSpring(pointerY, { stiffness: 180, damping: 25 });

  const stageRotateX = useTransform(
    [stageScroll, smoothPtrY],
    ([s, my]: number[]) => 14 * (1 - s) + my * -5,
  );
  const stageRotateY = useTransform(smoothPtrX, (mx) => mx * 8);
  const stageScale = useTransform(stageScroll, [0, 1], [0.93, 1]);
  const blobX = useTransform(smoothPtrX, (mx) => mx * -60);
  const blobY = useTransform(smoothPtrY, (my) => my * -40);

  const { scrollYProgress: stepsProgress } = useScroll({
    target: stepsRef,
    offset: ["start 0.85", "end 0.15"],
  });

  useEffect(() => {
    return stepsProgress.on("change", (q) => {
      if (q > 2 / 3 + 0.12) setActiveStep(2);
      else if (q > 1 / 3 + 0.12) setActiveStep(1);
      else if (q > 0.12) setActiveStep(0);
      else setActiveStep(-1);
    });
  }, [stepsProgress]);

  const handleHeroPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerX.set(e.clientX / window.innerWidth - 0.5);
    pointerY.set(e.clientY / window.innerHeight - 0.5);
  };

  const isLoading = state === "loading";

  const heroWords = isAr
    ? [
        { text: "أموالك.", d: 1, green: false, brAfter: true },
        { text: "ملفك", d: 2, green: true, brAfter: false },
        { text: "المالي.", d: 3, green: true, brAfter: true },
        { text: "قواعدك", d: 4, green: false, brAfter: false },
        { text: "أنت.", d: 5, green: false, brAfter: false },
      ]
    : [
        { text: "Your", d: 1, green: false, brAfter: false },
        { text: "money.", d: 2, green: false, brAfter: true },
        { text: "Your", d: 3, green: true, brAfter: false },
        { text: "spreadsheet.", d: 4, green: true, brAfter: true },
        { text: "Your", d: 5, green: false, brAfter: false },
        { text: "rules.", d: 6, green: false, brAfter: false },
      ];

  const barHeights = [
    { h: "100%", red: false, gapAfter: false },
    { h: "56%", red: true, gapAfter: true },
    { h: "92%", red: false, gapAfter: false },
    { h: "58%", red: true, gapAfter: true },
    { h: "104%", red: false, gapAfter: false },
    { h: "42%", red: true, gapAfter: false },
  ];

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      className={cx("keep-lp", heroActive && "in")}
      onPointerMove={handleHeroPointerMove}
    >
      <style>{LANDING_PAGE_CSS}</style>

      {/* Shared Keep Logo Symbol */}
      <svg
        width="0"
        height="0"
        style={{ position: "absolute" }}
        aria-hidden="true"
      >
        <symbol id="keep-mark-k" viewBox="0 0 1024 1024">
          <g
            stroke="#fff"
            strokeWidth="96"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          >
            <path d="M366 292V732M366 512L650 298M366 512L672 742" />
          </g>
          <circle cx="690" cy="262" r="60" fill="#4ADE80" />
          <circle cx="366" cy="342" r="26" fill="#202124" />
          <path
            d="M357 358L375 358L387 424L345 424Z"
            fill="#202124"
            stroke="#202124"
            strokeWidth="8"
            strokeLinejoin="round"
          />
        </symbol>
      </svg>

      {/* Fixed Glass Navigation */}
      <nav className={cx("nav", navScrolled && "s")}>
        <a className="br" href="#top" dir="ltr">
          <KeepMark size={42} />
          Keep
        </a>
        <div className="nl">
          <a href="#features">{isAr ? "المميزات" : "Features"}</a>
          <a href="#how">{isAr ? "طريقة العمل" : "How it works"}</a>
          <a href="#privacy">{isAr ? "الخصوصية" : "Privacy"}</a>
        </div>
        <div className="nav-act">
          <MagneticButton
            className="btn b2"
            style={{ padding: "10px 18px", fontSize: 14 }}
            onClick={() => setLang(isAr ? "en" : "ar")}
          >
            <Globe size={15} />
            <span>{isAr ? "English" : "العربية"}</span>
          </MagneticButton>
          <MagneticButton
            className="btn b2"
            style={{ padding: "10px 24px", fontSize: 15 }}
            onClick={onSignIn}
            disabled={isLoading}
          >
            {isLoading ? (
              <>
                <Loader2 size={15} className="animate-spin" />
                {isAr ? "جارٍ الدخول…" : "Signing in…"}
              </>
            ) : isAr ? (
              "تسجيل الدخول"
            ) : (
              "Sign in"
            )}
          </MagneticButton>
        </div>
      </nav>

      {/* Hero Section */}
      <header className="hero" id="top">
        <div className="bl a" />
        <motion.div className="bl b" style={{ x: blobX, y: blobY }} />
        <div className="dots" />

        <h1 className="sf">
          {heroWords.map((w, idx) => (
            <span key={`${lang}-${idx}`}>
              <span className="w">
                <motion.i
                  initial={{ y: "115%", rotate: 4 }}
                  animate={{ y: "0%", rotate: 0 }}
                  transition={{
                    duration: 1.1,
                    delay: w.d * 0.09,
                    ease: EASE_EXPO,
                  }}
                  style={{ display: "inline-block", fontStyle: "inherit" }}
                  className={w.green ? "gr" : undefined}
                >
                  {w.text}
                </motion.i>
              </span>
              {w.brAfter ? <br /> : idx < heroWords.length - 1 ? " " : null}
            </span>
          ))}
        </h1>

        <motion.p
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1, delay: 0.6, ease: EASE_EXPO }}
          className="sub"
        >
          {isAr
            ? "Keep هو تطبيق ميزانية يضع الخصوصية أولاً ويحفظ كل بياناتك في ملف Excel على حساب OneDrive الخاص بك. بدون خوادم لـ Keep. وبدون أي قيود."
            : "Keep is a privacy-first budgeting app that stores everything in an Excel file on your own OneDrive. No Keep servers. No lock-in."}
        </motion.p>

        {/* Auth Error / Declined Feedback Banner */}
        <AnimatePresence mode="wait">
          {state === "error" && (
            <motion.div
              key="auth-error"
              initial={{ opacity: 0, y: -10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8 }}
              className="relative mx-auto mb-7 flex max-w-md items-start gap-3 rounded-2xl border border-rose-400/30 bg-rose-500/15 px-4 py-3.5 text-start text-sm text-rose-100 backdrop-blur-md"
            >
              <AlertTriangle
                size={18}
                className="mt-0.5 shrink-0 text-rose-300"
              />
              <div>
                <strong className="font-semibold text-white">
                  {isAr
                    ? "تعذّر إكمال تسجيل الدخول."
                    : "Sign-in couldn't complete."}
                </strong>
                <div className="mt-0.5 text-xs text-rose-100/85">
                  {isAr
                    ? "تمت مقاطعة أو حظر عملية تسجيل الدخول عبر Microsoft. يُرجى المحاولة مرة أخرى."
                    : "The Microsoft sign-in flow was interrupted or blocked. Please try again."}
                </div>
              </div>
            </motion.div>
          )}
          {state === "declined" && (
            <motion.div
              key="auth-declined"
              initial={{ opacity: 0, y: -10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8 }}
              className="relative mx-auto mb-7 flex max-w-md items-start gap-3 rounded-2xl border border-emerald-400/30 bg-white/10 px-4 py-3.5 text-start text-sm text-white backdrop-blur-md"
            >
              <ShieldCheck
                size={18}
                className="mt-0.5 shrink-0 text-[#4ADE80]"
              />
              <div>
                <strong className="font-semibold">
                  {isAr ? "لم يتم منح الصلاحية." : "Permission not granted."}
                </strong>
                <div className="mt-0.5 text-xs text-white/75">
                  {isAr
                    ? "يحتاج Keep إلى الوصول لمجلد التطبيق الخاص به فقط لحفظ ميزانيتك، ولا يطلب أي صلاحيات أخرى."
                    : "Keep needs access to its own app folder to store your budget. It never asks for anything else."}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1, delay: 0.72, ease: EASE_EXPO }}
          className="ct"
        >
          <MagneticButton
            className="btn b1"
            onClick={onSignIn}
            disabled={isLoading}
          >
            {isLoading ? (
              <Loader2 size={18} className="animate-spin" />
            ) : (
              <MsGridMark />
            )}
            <span>
              {isLoading
                ? isAr
                  ? "في انتظار Microsoft…"
                  : "Waiting for Microsoft…"
                : isAr
                  ? "المتابعة باستخدام Microsoft"
                  : "Continue with Microsoft"}
            </span>
          </MagneticButton>
          <MagneticButton className="btn b2" href="#how">
            {isAr ? "تعرّف على طريقة العمل" : "See how it works"}
          </MagneticButton>
        </motion.div>

        {/* 3D Interactive App Stage */}
        <motion.div
          ref={stageRef}
          initial={{ opacity: 0, y: 28 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1, delay: 0.88, ease: EASE_EXPO }}
          className="stage"
        >
          <div
            className="chip"
            style={{ left: -6, top: "56%", animationDelay: "-2s" }}
          >
            <span className="ci" />
            <div>
              <b>
                {isAr ? "التسوق تجاوز الميزانية" : "Shopping is over budget"}
              </b>
              <span>
                {isAr
                  ? "1,830 ج.م من 1,200 ج.م مستخدم"
                  : "E£1,830 of E£1,200 used"}
              </span>
            </div>
          </div>

          <div
            className="chip"
            style={{
              right: -8,
              top: -24,
              borderRadius: 99,
              animationDelay: "-4s",
            }}
          >
            <i
              style={{
                width: 12,
                height: 12,
                borderRadius: "50%",
                background: "#22C55E",
              }}
            />
            <b>{isAr ? "تم الحفظ في OneDrive" : "Saved to OneDrive"}</b>
          </div>

          <div
            className="chip"
            style={{ right: -18, bottom: 36, animationDelay: "-1s" }}
          >
            <span className="ci" style={{ background: "#FFF3E0" }} />
            <div>
              <b>{isAr ? "العمل دون اتصال" : "Working offline"}</b>
              <span>
                {isAr
                  ? "3 تعديلات ستُزامَن لاحقاً"
                  : "3 changes will sync later"}
              </span>
            </div>
          </div>

          <motion.div
            className="win"
            style={{
              rotateX: stageRotateX,
              rotateY: stageRotateY,
              scale: stageScale,
            }}
          >
            <div className="sbr">
              <div className="br" dir="ltr">
                <KeepMark size={34} />
                Keep
              </div>
              <p className="on">{isAr ? "لوحة التحكم" : "Dashboard"}</p>
              <p>{isAr ? "المعاملات" : "Transactions"}</p>
              <p>{isAr ? "الميزانيات" : "Budgets"}</p>
              <p>{isAr ? "المدخرات" : "Savings"}</p>
              <p>{isAr ? "التحليلات" : "Insights"}</p>
              <p>{isAr ? "الإعدادات" : "Settings"}</p>
            </div>

            <div className="mn">
              <h4>
                {isAr ? "لوحة التحكم" : "Dashboard"}
                <small>
                  {isAr
                    ? "مارس 2026 · اليوم 28 من 31"
                    : "March 2026 · Day 28 of 31"}
                </small>
              </h4>

              <div className="cd hc">
                <small>
                  {isAr ? "صافي المبلغ المتبقي" : "Net Amount Remaining"}
                </small>
                <b>{displayBalance}</b>
                <span className="pp pg">
                  {isAr ? "+40,000 ج.م دخل" : "+E£ 40,000 income"}
                </span>
                <span className="pp pb">
                  {isAr ? "+8,420 ج.م رصيد مرحّل" : "+E£ 8,420 rollover"}
                </span>
                <div className="trk">
                  <i />
                </div>
              </div>

              <div className="cd">
                <small>{isAr ? "الدخل" : "Income"}</small>
                <b>{isAr ? "40,000 ج.م" : "E£ 40,000"}</b>
                <small style={{ color: "#1B5E20", marginTop: 6 }}>
                  {isAr ? "3 مصادر" : "3 sources"}
                </small>
              </div>

              <div className="cd">
                <small>{isAr ? "المصروفات" : "Spendings"}</small>
                <b>{isAr ? "16,712 ج.م" : "E£ 16,712"}</b>
                <small style={{ color: "#B71C1C", marginTop: 6 }}>
                  {isAr ? "أقل بـ 12% من فبراير" : "12% below Feb"}
                </small>
              </div>

              <div className="cd ch">
                <small
                  style={{ color: "#202124", fontWeight: 700, fontSize: 16 }}
                >
                  {isAr ? "نظرة عامة سنوية" : "Yearly overview"}
                </small>
                <div className="bars">
                  {barHeights.map((b, i) => (
                    <span key={i} style={{ display: "contents" }}>
                      <i
                        className={cx("bar", b.red && "r")}
                        style={
                          {
                            "--h": b.h,
                            "--i": i,
                          } as CSSProperties
                        }
                      />
                      {b.gapAfter && <span style={{ width: 6 }} />}
                    </span>
                  ))}
                </div>
              </div>

              <div className="cd" style={{ gridColumn: "span 2" }}>
                <small
                  style={{
                    color: "#202124",
                    fontWeight: 700,
                    fontSize: 16,
                    marginBottom: 14,
                  }}
                >
                  {isAr ? "أين ذهبت أموالك" : "Where it went"}
                </small>
                <div className="dn">
                  <svg viewBox="0 0 100 100">
                    <circle
                      cx="50"
                      cy="50"
                      r="40"
                      stroke="#607D8B"
                      style={{ "--s": 143 } as CSSProperties}
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r="40"
                      stroke="#43A047"
                      style={
                        { "--s": 33, strokeDashoffset: -143 } as CSSProperties
                      }
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r="40"
                      stroke="#00ACC1"
                      style={
                        { "--s": 28, strokeDashoffset: -176 } as CSSProperties
                      }
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r="40"
                      stroke="#8E24AA"
                      style={
                        { "--s": 47, strokeDashoffset: -204 } as CSSProperties
                      }
                    />
                  </svg>
                  <div>
                    {isAr ? "الإيجار 57%" : "Rent 57%"}
                    <br />
                    {isAr ? "البقالة 13%" : "Groceries 13%"}
                    <br />
                    {isAr ? "التسوق 11%" : "Shopping 11%"}
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      </header>

      {/* Bento Features Section */}
      <section className="lp-sec features-sec" id="features">
        <div className="in2">
          <motion.p
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.9, ease: EASE_EXPO }}
            className="ey"
          >
            {isAr ? "المميزات" : "Features"}
          </motion.p>
          <motion.h2
            initial={{ opacity: 0, y: 32 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.95, delay: 0.1, ease: EASE_EXPO }}
          >
            {isAr ? (
              <>
                كل ما تحتاجه.
                <br />
                ولا شيء لا تملكه.
              </>
            ) : (
              <>
                Everything you need.
                <br />
                Nothing you do not own.
              </>
            )}
          </motion.h2>

          <div className="bn">
            <BentoCard
              className="fc w2 tinted"
              style={{ background: "#E8F5E9" }}
              delay={0}
            >
              <div className="ic" style={{ background: "#fff" }}>
                <svg viewBox="0 0 24 24" stroke="#1B5E20">
                  <rect x="3" y="4" width="18" height="16" rx="3" />
                  <path d="M3 10h18M9 4v16" />
                </svg>
              </div>
              <div>
                <h3>
                  {isAr
                    ? "بياناتك محفوظة في ملف Excel"
                    : "Your data lives in an Excel file"}
                </h3>
                <p>
                  {isAr
                    ? "كل سنة تُحفظ كملف .xlsx مستقل في حساب OneDrive الخاص بك، يضم ورقة Master وورقة لكل شهر. افتحه أو صدّره أو انقله في أي وقت."
                    : "Every year is a plain .xlsx workbook in your OneDrive, with a Master Sheet and a sheet for each month. Open it, export it or leave with it, any time."}
                </p>
              </div>
            </BentoCard>

            <BentoCard className="fc w3" delay={0.11}>
              <div className="ic" style={{ background: "#E3F2FD" }}>
                <svg viewBox="0 0 24 24" stroke="#0D47A1">
                  <rect x="3" y="3" width="18" height="7" rx="2" />
                  <rect x="3" y="14" width="18" height="7" rx="2" />
                  <path d="M3 3l18 18" />
                </svg>
              </div>
              <div>
                <h3>{isAr ? "بدون خوادم لـ Keep" : "No Keep servers"}</h3>
                <p>
                  {isAr
                    ? "تنتقل بياناتك مباشرة من متصفحك إلى Microsoft. لا توجد أي قاعدة بيانات لدى Keep قد تتعرض للتسريب."
                    : "Your data goes straight from your browser to Microsoft. There is no Keep database to leak."}
                </p>
              </div>
            </BentoCard>

            <BentoCard className="fc" delay={0}>
              <div className="ic" style={{ background: "#FFF3E0" }}>
                <svg viewBox="0 0 24 24" stroke="#E65100">
                  <path d="M2 2l20 20M8.5 16.4a5 5 0 0 1 7 0M12 20h.01" />
                </svg>
              </div>
              <div>
                <h3>{isAr ? "يعمل دون اتصال" : "Works offline"}</h3>
                <p>
                  {isAr
                    ? "سجّل مصروفاتك في أي مكان. تُحفظ التغييرات محلياً وتُزامَن تلقائياً عند عودة الاتصال."
                    : "Add spendings anywhere. Changes queue on your device and sync when you are back online."}
                </p>
              </div>
            </BentoCard>

            <BentoCard className="fc" delay={0.11}>
              <div className="ic" style={{ background: "#F3E5F5" }}>
                <svg viewBox="0 0 24 24" stroke="#8E24AA">
                  <circle cx="11" cy="11" r="7" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
              </div>
              <div>
                <h3>{isAr ? "بحث فوري" : "Instant search"}</h3>
                <p>
                  {isAr
                    ? "ابحث في جميع الأشهر دفعة واحدة دون أي انتظار من السجل المحفوظ محلياً."
                    : "Search every month at once with no waiting, straight from your cached history."}
                </p>
              </div>
            </BentoCard>

            <BentoCard
              className="fc tinted"
              style={{ background: "#FFEBEE" }}
              delay={0.22}
            >
              <div className="ic" style={{ background: "#fff" }}>
                <svg viewBox="0 0 24 24" stroke="#B71C1C">
                  <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
                </svg>
              </div>
              <div>
                <h3>{isAr ? "ميزانيات وتحليلات" : "Budgets and insights"}</h3>
                <p>
                  {isAr
                    ? "حدّد سقفاً لكل فئة، وتلقَّ تنبيهات قبل تجاوز الميزانية، وتابع أين تذهب أموالك."
                    : "Set category limits, get warned before you overspend, and see where your money went."}
                </p>
              </div>
            </BentoCard>
          </div>
        </div>
      </section>

      {/* How It Works Section */}
      <section className="lp-sec how-sec" id="how">
        <div className="in2">
          <motion.p
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.9, ease: EASE_EXPO }}
            className="ey"
          >
            {isAr ? "طريقة العمل" : "How it works"}
          </motion.p>
          <motion.h2
            initial={{ opacity: 0, y: 32 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.95, delay: 0.1, ease: EASE_EXPO }}
          >
            {isAr
              ? "ابدأ في ثلاث خطوات بسيطة"
              : "Up and running in three steps"}
          </motion.h2>
        </div>

        <div className="st" ref={stepsRef}>
          {(isAr
            ? [
                {
                  n: "01",
                  t: "سجّل الدخول بحساب Microsoft",
                  d: "استخدم حساب outlook.com أو hotmail.com أو حساب العمل. يطلب Keep صلاحية واحدة فقط: مجلد التطبيق الخاص به.",
                },
                {
                  n: "02",
                  t: "اختر عملتك",
                  d: "اختر ج.م أو ر.س أو د.إ أو $ أو € وأضف مدخراتك الحالية لتصبح رصيدك الافتتاحي المرحّل.",
                },
                {
                  n: "03",
                  t: "أنفق، ادّخر، ورحّل الرصيد",
                  d: "ينشئ Keep ملف العمل والأشهر تلقائياً، وأي مبلغ لا تنفقه يُرحَّل معك باستمرار.",
                },
              ]
            : [
                {
                  n: "01",
                  t: "Sign in with Microsoft",
                  d: "Use your outlook.com, hotmail.com or work account. Keep asks for one permission only: its own app folder.",
                },
                {
                  n: "02",
                  t: "Pick your currency",
                  d: "Choose EGP, SAR, AED, USD or EUR and add what you already have saved. It becomes your first rollover.",
                },
                {
                  n: "03",
                  t: "Spend, save, roll over",
                  d: "Keep builds your workbook and months for you. Whatever you do not spend rolls over automatically.",
                },
              ]
          ).map((step, idx) => (
            <motion.div
              key={step.n}
              initial={{ opacity: 0, y: 46, scale: 0.97 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              viewport={{ once: true, amount: 0.18 }}
              transition={{
                duration: 0.95,
                delay: idx * 0.11,
                ease: EASE_EXPO,
              }}
              className={cx("sc", activeStep >= idx && "on")}
            >
              <div className="n sf">{step.n}</div>
              <h3>{step.t}</h3>
              <p>{step.d}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Privacy Section */}
      <section className="lp-sec privacy-sec" id="privacy">
        <div className="in2 pv">
          <motion.div
            initial={{ opacity: 0, y: 36 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.95, ease: EASE_EXPO }}
          >
            <p className="ey">
              {isAr ? "الخصوصية في صميم التصميم" : "Privacy by design"}
            </p>
            <h2>
              {isAr
                ? "معزول في مجلد واحد فقط. لا شيء غيره."
                : "Sandboxed to one folder. Nothing else."}
            </h2>
            <p className="l">
              {isAr ? (
                <>
                  لا يستطيع Keep الوصول إلا إلى{" "}
                  <span dir="ltr">OneDrive/Apps/Keep</span>. لا يمكنه رؤية بقية
                  ملفاتك أو بريدك الإلكتروني أو جهات اتصالك أو تقويمك. وعند
                  تسجيل الخروج يُمسح التخزين المؤقت المحلي بالكامل.
                </>
              ) : (
                "Keep can only touch OneDrive/Apps/Keep. It cannot see your other files, your email, your contacts or your calendar. Sign out and the local cache is wiped."
              )}
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 36, scale: 0.97 }}
            whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.95, delay: 0.18, ease: EASE_EXPO }}
            className="pc"
          >
            <div className="pi">
              <h5>
                {isAr
                  ? "يرغب Keep في الوصول إلى مجلد التطبيق الخاص به"
                  : "Keep wants to access its app folder"}
              </h5>
              <div className="pa">
                <span dir="ltr">OneDrive / Apps / Keep</span>
                <small dir="ltr">Scope: Files.ReadWrite.AppFolder</small>
              </div>

              {(isAr
                ? [
                    {
                      ok: true,
                      mark: "✓",
                      text: "إنشاء وتعديل ملفات الميزانية داخل هذا المجلد",
                    },
                    {
                      ok: false,
                      mark: "✕",
                      text: "لا يمكن لـ Keep قراءة أو تعديل أي ملف آخر في OneDrive",
                    },
                    {
                      ok: false,
                      mark: "✕",
                      text: "لا يمكن لـ Keep الوصول إلى بريدك أو جهات اتصالك أو تقويمك",
                    },
                  ]
                : [
                    {
                      ok: true,
                      mark: "✓",
                      text: "Create and edit budget workbooks in this folder",
                    },
                    {
                      ok: false,
                      mark: "✕",
                      text: "Keep cannot read or change any other OneDrive file",
                    },
                    {
                      ok: false,
                      mark: "✕",
                      text: "Keep cannot access your email, contacts or calendar",
                    },
                  ]
              ).map((row, idx) => (
                <div key={row.text} className="pr">
                  <motion.u
                    initial={{ scale: 0 }}
                    whileInView={{ scale: 1 }}
                    viewport={{ once: true, amount: 0.4 }}
                    transition={{
                      type: "spring",
                      stiffness: 420,
                      damping: 18,
                      delay: 0.35 + idx * 0.2,
                    }}
                    className={row.ok ? "ok" : undefined}
                  >
                    {row.mark}
                  </motion.u>
                  {row.text}
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* Bottom CTA Section */}
      <section className="lp-sec cta">
        <div className="in2">
          <motion.div
            initial={{ opacity: 0, y: 32 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.95, ease: EASE_EXPO }}
            className="lg"
          >
            <KeepMark size={88} />
          </motion.div>

          <motion.h2
            initial={{ opacity: 0, y: 32 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.95, delay: 0.1, ease: EASE_EXPO }}
            className="sf"
          >
            {isAr ? "أبقِ أموالك ملكك وحدك." : "Keep your money yours."}
          </motion.h2>

          <motion.p
            initial={{ opacity: 0, y: 32 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.95, delay: 0.2, ease: EASE_EXPO }}
          >
            {isAr
              ? "سجّل الدخول بحساب Microsoft وسيكون ملفك المالي جاهزاً في أقل من دقيقة."
              : "Sign in with Microsoft and have your workbook ready in under a minute."}
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 32 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.95, delay: 0.3, ease: EASE_EXPO }}
          >
            <MagneticButton
              className="btn b3"
              onClick={onSignIn}
              disabled={isLoading}
            >
              {isLoading ? (
                <Loader2 size={20} className="animate-spin" />
              ) : (
                <MsGridMark />
              )}
              <span>
                {isLoading
                  ? isAr
                    ? "في انتظار Microsoft…"
                    : "Waiting for Microsoft…"
                  : isAr
                    ? "المتابعة باستخدام Microsoft"
                    : "Continue with Microsoft"}
              </span>
            </MagneticButton>
          </motion.div>
        </div>
      </section>

      {/* Footer */}
      <footer>
        <a className="br" href="#top" dir="ltr">
          <KeepMark size={32} />
          Keep
        </a>
        <span>{isAr ? "تطوير فريق 6: FANTIX" : "Built by Team 6: FANTIX"}</span>
      </footer>
    </div>
  );
}

export function Consent({
  onAllow,
  onDeny,
  user,
}: {
  onAllow: () => void;
  onDeny: () => void;
  user?: UserProfile;
}) {
  const { isAr } = useI18n();

  return (
    <Shell>
      <Card className="p-7 shadow-xl">
        <div className="flex items-center justify-between">
          <MsMark />
          <span className="text-xs text-ink/45">
            {isAr ? "صلاحيات Microsoft" : "Microsoft permissions"}
          </span>
        </div>
        <h2 className="mt-5 text-xl font-semibold tracking-tight">
          {isAr
            ? "يرغب Keep في الوصول إلى مجلد التطبيق الخاص به"
            : "Keep wants to access its app folder"}
        </h2>
        <p className="mt-1 text-sm text-ink/55">
          {user?.email ||
            (isAr ? "حساب Microsoft الخاص بك" : "Your Microsoft account")}
        </p>
        <div className="mt-5 rounded-xl bg-slate-bg p-4">
          <div className="flex items-center gap-2 font-mono text-[13px]">
            <FolderLock size={16} />{" "}
            <span dir="ltr">OneDrive / Apps / Keep</span>
          </div>
          <div className="mt-1 text-xs text-ink/50" dir="ltr">
            Scope: Files.ReadWrite.AppFolder
          </div>
        </div>
        <ul className="mt-5 space-y-3 text-sm">
          {(isAr
            ? ([
                ["إنشاء وتعديل ملفات الميزانية في هذا المجلد", true],
                ["قراءة أو تعديل أي ملف آخر في OneDrive", false],
                ["الوصول إلى بريدك الإلكتروني أو جهات اتصالك أو تقويمك", false],
              ] as const)
            : ([
                ["Create and edit budget workbooks in this folder", true],
                ["Read or change any other OneDrive file", false],
                ["Access your email, contacts or calendar", false],
              ] as const)
          ).map(([t, ok]) => (
            <li key={t} className="flex items-start gap-3">
              <span
                className={cx(
                  "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full",
                  ok ? "bg-income-bg text-income" : "bg-spend-bg text-spend",
                )}
              >
                {ok ? (
                  <Check size={12} strokeWidth={3} />
                ) : (
                  <X size={12} strokeWidth={3} />
                )}
              </span>
              <span className={ok ? "" : "text-ink/60"}>
                {ok
                  ? t
                  : isAr
                    ? `لا يمكن لـ Keep: ${t}`
                    : `Keep cannot: ${t.toLowerCase()}`}
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-7 grid grid-cols-2 gap-3">
          <Btn variant="ghost" onClick={onDeny}>
            {isAr ? "إلغاء" : "Cancel"}
          </Btn>
          <Btn onClick={onAllow}>{isAr ? "موافقة" : "Accept"}</Btn>
        </div>
      </Card>
    </Shell>
  );
}

export interface OnboardingPayload {
  currency: string;
  rollover: number;
}

export function Onboarding({
  onDone,
  user,
  year = 2026,
}: {
  onDone: (payload: OnboardingPayload) => void;
  user?: UserProfile;
  year?: number;
}) {
  const { lang, isAr } = useI18n();
  const [step, setStep] = useState(0);
  const [cur, setCur] = useState("EGP");
  const [rolloverInput, setRolloverInput] = useState("");
  const [prov, setProv] = useState(0);

  const firstName = user?.name?.trim().split(/\s+/)[0];
  const workbookFile = `Budget_${year}_${cur}.xlsx`;
  const tasks = isAr
    ? [
        `إنشاء Apps/Keep/${workbookFile}`,
        "تطبيق التنسيق وتثبيت الصفوف وإخفاء خطوط الشبكة",
        `ضبط التنسيق المحاسبي لـ ${currencyLabel(cur, lang)}`,
        `بناء ورقة Master وجداول أشهر ${year}`,
      ]
    : [
        `Creating Apps/Keep/${workbookFile}`,
        "Applying Arial font, frozen panes & hidden gridlines",
        "Setting accounting formats for " + cur,
        `Building Master sheet and ${year} monthly layouts`,
      ];

  useEffect(() => {
    if (step !== 2) return;
    if (prov >= tasks.length) {
      const parsedRollover = Math.max(0, Number(rolloverInput) || 0);
      const t = setTimeout(
        () => onDone({ currency: cur, rollover: parsedRollover }),
        900,
      );
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setProv((p) => p + 1), 900);
    return () => clearTimeout(t);
  }, [step, prov, cur, rolloverInput, onDone, tasks.length]);

  return (
    <Shell>
      <div className="mb-6 flex items-center justify-between">
        <Logo />
        <div className="flex gap-1.5">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className={cx(
                "h-1.5 w-8 rounded-full transition",
                i <= step ? "bg-ink" : "bg-black/10",
              )}
            />
          ))}
        </div>
      </div>
      <Card className="overflow-hidden p-7 shadow-xl">
        <AnimatePresence mode="wait">
          {step === 0 && (
            <motion.div
              key="a"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
            >
              <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-save-bg px-3 py-1 text-xs font-medium text-save">
                <Sparkles size={13} />{" "}
                {firstName
                  ? isAr
                    ? `أهلاً، ${firstName}`
                    : `Welcome, ${firstName}`
                  : isAr
                    ? "أهلاً بك في Keep"
                    : "Welcome to Keep"}
              </div>
              <h2 className="text-2xl font-semibold tracking-tight">
                {isAr ? "اختر عملتك" : "Choose your currency"}
              </h2>
              <p className="mt-1 text-sm text-ink/55">
                {isAr
                  ? "تُستخدم لتنسيق الأرقام في ملف Excel الخاص بك."
                  : "Used for number formats in your Excel workbook."}
              </p>
              <div className="mt-5 space-y-2">
                {CURRENCIES.map((c) => (
                  <button
                    key={c.code}
                    onClick={() => setCur(c.code)}
                    className={cx(
                      "flex w-full items-center gap-3 rounded-xl border p-3.5 text-start transition",
                      cur === c.code
                        ? "border-ink bg-slate-bg"
                        : "border-black/10 hover:bg-slate-bg/60",
                    )}
                  >
                    <span className="grid size-9 place-items-center rounded-lg bg-white text-[11px] font-semibold shadow-sm ring-1 ring-black/5">
                      {c.flag}
                    </span>
                    <span className="flex-1">
                      <span className="block text-sm font-medium">
                        {isAr ? (CURRENCY_AR_NAME[c.code] ?? c.name) : c.name}
                      </span>
                      <span className="text-xs text-ink/50">
                        {currencyLabel(c.code, lang)} ·{" "}
                        {fmt(12345.5, c.code, undefined, lang)}
                      </span>
                    </span>
                    <span
                      className={cx(
                        "grid size-5 place-items-center rounded-full border",
                        cur === c.code
                          ? "border-ink bg-ink text-white"
                          : "border-black/20",
                      )}
                    >
                      {cur === c.code && <Check size={12} strokeWidth={3} />}
                    </span>
                  </button>
                ))}
              </div>
              <Btn className="mt-6 w-full" onClick={() => setStep(1)}>
                {isAr ? "متابعة" : "Continue"}{" "}
                {isAr ? <ArrowLeft size={16} /> : <ArrowRight size={16} />}
              </Btn>
            </motion.div>
          )}
          {step === 1 && (
            <motion.div
              key="b"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
            >
              <h2 className="text-2xl font-semibold tracking-tight">
                {isAr ? "الرصيد الافتتاحي" : "Starting balance"}
              </h2>
              <p className="mt-1 text-sm text-ink/55">
                {isAr
                  ? "أي مبلغ مدّخر لديك حالياً ليصبح رصيدك الافتتاحي المرحّل."
                  : "Anything you already have saved. It becomes your first rollover."}
              </p>
              <label className="mt-6 block text-xs font-medium text-ink/60">
                {isAr
                  ? "المدخرات المرحّلة (اختياري)"
                  : "Rollover savings (optional)"}
              </label>
              <div className="mt-1.5 flex h-14 items-center gap-2 rounded-xl border border-black/10 bg-slate-bg px-4 focus-within:border-ink focus-within:bg-white">
                <span className="text-lg text-ink/50">
                  {currencyLabel(cur, lang)}
                </span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={rolloverInput}
                  onChange={(e) => setRolloverInput(e.target.value)}
                  className="num w-full bg-transparent text-2xl font-semibold outline-none"
                />
              </div>
              <div className="mt-5 flex gap-3 rounded-xl bg-save-bg p-3.5 text-[13px] text-save">
                <FileSpreadsheet size={17} className="mt-0.5 shrink-0" />
                <span>
                  {isAr ? (
                    <>
                      سننشئ ملف{" "}
                      <b dir="ltr" className="mx-1">
                        {workbookFile}
                      </b>{" "}
                      في مجلد التطبيق على OneDrive.
                    </>
                  ) : (
                    <>
                      We&apos;ll create <b className="mx-1">{workbookFile}</b>{" "}
                      in your OneDrive app folder.
                    </>
                  )}
                </span>
              </div>
              <div className="mt-6 grid grid-cols-[auto_1fr] gap-3">
                <Btn variant="ghost" onClick={() => setStep(0)}>
                  {isAr ? "رجوع" : "Back"}
                </Btn>
                <Btn onClick={() => setStep(2)}>
                  {isAr ? "إنشاء ملف العمل" : "Create my workbook"}
                </Btn>
              </div>
            </motion.div>
          )}
          {step === 2 && (
            <motion.div
              key="c"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >
              <h2 className="text-2xl font-semibold tracking-tight">
                {isAr ? "جارٍ الإعداد" : "Setting things up"}
              </h2>
              <p className="mt-1 text-sm text-ink/55">
                {isAr
                  ? "الكتابة مباشرة إلى حساب OneDrive الخاص بك."
                  : "Writing directly to your OneDrive."}
              </p>
              <div className="mt-6 space-y-4">
                {tasks.map((t, i) => (
                  <div
                    key={t}
                    className={cx(
                      "flex items-center gap-3 text-sm transition",
                      i > prov && "opacity-35",
                    )}
                  >
                    <span
                      className={cx(
                        "grid size-6 shrink-0 place-items-center rounded-full",
                        i < prov ? "bg-income-bg text-income" : "bg-slate-bg",
                      )}
                    >
                      {i < prov ? (
                        <Check size={13} strokeWidth={3} />
                      ) : i === prov ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : null}
                    </span>
                    {t}
                  </div>
                ))}
              </div>
              <div className="mt-7 h-1.5 overflow-hidden rounded-full bg-slate-bg">
                <motion.div
                  className="h-full bg-ink"
                  animate={{ width: `${(prov / tasks.length) * 100}%` }}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </Card>
    </Shell>
  );
}

export interface CatchUpPayload {
  rollover: number;
  months: {
    monthIndex: number;
    income: number;
    spend: number;
  }[];
}

const CATCHUP_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function CatchUp({
  code = "EGP",
  initialRollover = 0,
  year = 2026,
  onDone,
}: {
  code?: string;
  initialRollover?: number;
  year?: number;
  onDone: (payload?: CatchUpPayload) => void | Promise<void>;
}) {
  const { lang, isAr } = useI18n();
  const currentMonthIdx =
    new Date().getFullYear() === year ? new Date().getMonth() : 11;
  const priorMonths = CATCHUP_MONTHS.slice(0, currentMonthIdx);
  const [rollover, setRollover] = useState(() =>
    initialRollover > 0 ? String(initialRollover) : "",
  );
  const [entries, setEntries] = useState<
    Record<number, { income: string; spend: string }>
  >({});
  const [saving, setSaving] = useState(false);

  const updateMonth = (
    idx: number,
    field: "income" | "spend",
    value: string,
  ) => {
    setEntries((prev) => ({
      ...prev,
      [idx]: {
        income: prev[idx]?.income ?? "",
        spend: prev[idx]?.spend ?? "",
        [field]: value,
      },
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);

    const parsedRollover = Math.max(0, Number(rollover) || 0);
    const months = priorMonths
      .map((_, idx) => ({
        monthIndex: idx,
        income: Math.max(0, Number(entries[idx]?.income) || 0),
        spend: Math.max(0, Number(entries[idx]?.spend) || 0),
      }))
      .filter((m) => m.income > 0 || m.spend > 0);

    try {
      await onDone({ rollover: parsedRollover, months });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-bg px-4 py-10">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-3xl border border-black/5 bg-white p-6 shadow-xl sm:p-8"
      >
        <div className="inline-flex items-center gap-2 rounded-full bg-slate-bg px-3 py-1 text-xs font-medium text-ink/70">
          {isAr ? `إعداد ${year} · اختياري` : `${year} Setup · Optional`}
        </div>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-ink">
          {isAr
            ? "الرصيد الافتتاحي وتسوية الأشهر السابقة"
            : "Starting rollover & catch-up"}
        </h1>
        <p className="mt-1.5 text-sm text-ink/60">
          {isAr ? (
            <>
              أكّد أي رصيد مرحّل إلى {year} وإجماليات الأشهر السابقة (اختياري).
              يُحفظ كل شيء مباشرة في{" "}
              <span dir="ltr" className="font-medium text-ink">
                Budget_{year}_{code}.xlsx
              </span>
              .
            </>
          ) : (
            <>
              Confirm any balance carried into {year} and optional totals for
              earlier months. Everything saves directly to{" "}
              <span className="font-medium text-ink">
                Budget_{year}_{code}.xlsx
              </span>
              .
            </>
          )}
        </p>

        <div className="mt-6 rounded-2xl border border-black/10 bg-slate-bg/60 p-4">
          <label className="block text-xs font-semibold uppercase tracking-wider text-ink/55">
            {isAr
              ? `الرصيد الافتتاحي المرحّل (${currencyLabel(code, lang)})`
              : `Starting Rollover (${code})`}
          </label>
          <input
            type="number"
            min="0"
            step="0.01"
            inputMode="decimal"
            placeholder="0.00"
            value={rollover}
            onChange={(e) => setRollover(e.target.value)}
            disabled={saving}
            className="mt-2 w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-base font-medium text-ink outline-none transition focus:border-ink"
          />
          <p className="mt-1.5 text-xs text-ink/50">
            {isAr ? (
              <>
                يُكتب في الخلية{" "}
                <code dir="ltr" className="font-mono">
                  Master!D3
                </code>{" "}
                ويُرحَّل إلى الرصيد الافتتاحي لشهر يناير.
              </>
            ) : (
              <>
                Written to <code className="font-mono">Master!D3</code> and
                carried into January&apos;s starting balance.
              </>
            )}
          </p>
        </div>

        {priorMonths.length > 0 && (
          <div className="mt-5">
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink/55">
                {isAr
                  ? `الأشهر السابقة من ${year} (اختياري)`
                  : `Earlier ${year} Months (Optional)`}
              </span>
              <span className="text-xs text-ink/45">
                {currencyLabel(code, lang)}
              </span>
            </div>
            <div className="max-h-64 space-y-2 overflow-y-auto pe-1">
              {priorMonths.map((monthName, idx) => (
                <div
                  key={monthName}
                  className="grid grid-cols-[1fr_1fr_1fr] items-center gap-2 rounded-xl border border-black/5 bg-slate-bg/50 px-3 py-2"
                >
                  <span className="text-sm font-medium text-ink">
                    {isAr ? MONTHS_AR[idx] : monthName}
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    placeholder={isAr ? "الدخل" : "Income"}
                    value={entries[idx]?.income ?? ""}
                    onChange={(e) => updateMonth(idx, "income", e.target.value)}
                    disabled={saving}
                    className="w-full rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-xs text-ink outline-none focus:border-ink"
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    placeholder={isAr ? "المصروف" : "Spent"}
                    value={entries[idx]?.spend ?? ""}
                    onChange={(e) => updateMonth(idx, "spend", e.target.value)}
                    disabled={saving}
                    className="w-full rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-xs text-ink outline-none focus:border-ink"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-6 grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={saving}
            onClick={() =>
              onDone({
                rollover: Math.max(0, Number(rollover) || 0),
                months: [],
              })
            }
            className="h-11 rounded-xl border border-black/10 bg-white px-4 text-sm font-medium text-ink/75 transition hover:bg-slate-bg disabled:opacity-50"
          >
            {isAr ? "تخطي الآن" : "Skip for now"}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex h-11 items-center justify-center gap-2 rounded-xl bg-ink px-4 text-sm font-medium text-white transition hover:bg-ink/90 disabled:opacity-60"
          >
            {saving && <Loader2 size={16} className="animate-spin" />}
            {saving
              ? isAr
                ? "جارٍ الحفظ في OneDrive…"
                : "Saving to OneDrive…"
              : isAr
                ? "حفظ ومتابعة"
                : "Save & continue"}
          </button>
        </div>
      </form>
    </div>
  );
}

export function Splash({
  kind,
  onRetry,
}: {
  kind: "restoring" | "error" | "offline";
  onRetry?: () => void;
}) {
  const { isAr } = useI18n();

  return (
    <Shell>
      <div className="grid place-items-center text-center">
        <Logo size={44} />
        {kind === "restoring" && (
          <p className="mt-6 flex items-center gap-2 text-sm text-ink/55">
            <Loader2 size={15} className="animate-spin" />{" "}
            {isAr
              ? "تأمين الجلسة وتحميل ملف العمل…"
              : "Securing session & loading your workbook…"}
          </p>
        )}
        {kind === "offline" && (
          <>
            <div className="mt-8 grid size-14 place-items-center rounded-2xl bg-slate-bg">
              <WifiOff size={24} />
            </div>
            <h2 className="mt-4 text-xl font-semibold">
              {isAr ? "أنت غير متصل بالإنترنت" : "You're offline"}
            </h2>
            <p className="mt-1 max-w-xs text-sm text-ink/55">
              {isAr
                ? "يتطلب تسجيل الدخول اتصالاً بالإنترنت. بعد الدخول يعمل Keep دون اتصال ويُزامَن لاحقاً."
                : "Sign-in needs a connection. Once you're in, Keep works offline and syncs later."}
            </p>
          </>
        )}
        {kind === "error" && (
          <>
            <div className="mt-8 grid size-14 place-items-center rounded-2xl bg-spend-bg text-spend">
              <AlertTriangle size={24} />
            </div>
            <h2 className="mt-4 text-xl font-semibold">
              {isAr ? "تعذّر الوصول إلى OneDrive" : "Couldn't reach OneDrive"}
            </h2>
            <p className="mt-1 max-w-xs text-sm text-ink/55">
              {isAr
                ? "تعذّر الاتصال بـ Microsoft Graph حالياً. بياناتك بأمان."
                : "Microsoft Graph couldn't be reached right now. Your data is safe."}
            </p>
            <Btn className="mt-5" onClick={onRetry}>
              {isAr ? "إعادة المحاولة" : "Try again"}
            </Btn>
          </>
        )}
      </div>
    </Shell>
  );
}
