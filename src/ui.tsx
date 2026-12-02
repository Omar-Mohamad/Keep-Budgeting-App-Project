import { type ReactNode } from "react";
import { motion } from "framer-motion";
import { getCatStyle, type CatKey } from "./data";
import { catLabel, useI18n } from "./i18n";

export const cx = (...a: (string | false | undefined | null)[]) =>
  a.filter(Boolean).join(" ");

export function KeepMark({ size = 34 }: { size?: number }) {
  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.24),
      }}
      className="inline-grid shrink-0 place-items-center bg-[#202124] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.14)]"
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 1024 1024"
        fill="none"
        aria-hidden="true"
      >
        <g
          stroke="#ffffff"
          strokeWidth="96"
          strokeLinecap="round"
          strokeLinejoin="round"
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
      </svg>
    </span>
  );
}

export function Logo({
  size = 34,
  dark = false,
  subtitle,
}: {
  size?: number;
  dark?: boolean;
  subtitle?: string;
}) {
  return (
    <span className="inline-flex items-center gap-3 select-none">
      <KeepMark size={size} />
      <span className="flex flex-col justify-center leading-none">
        <span
          className={cx(
            "text-[20px] font-bold tracking-[-0.05em]",
            dark ? "text-white" : "text-ink",
          )}
        >
          Keep
        </span>
        {subtitle && (
          <span
            className={cx(
              "mt-1 text-[11px] font-medium tracking-tight",
              dark ? "text-white/50" : "text-ink/45",
            )}
          >
            {subtitle}
          </span>
        )}
      </span>
    </span>
  );
}

export function CatBadge({ cat }: { cat: CatKey }) {
  const { lang } = useI18n();
  const c = getCatStyle(cat);
  return (
    <span
      style={{ background: c.bg, color: c.fg }}
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
    >
      <span style={{ background: c.dot }} className="size-1.5 rounded-full" />
      {catLabel(cat, lang)}
    </span>
  );
}

export function Card({
  children,
  className = "",
  ...r
}: {
  children: ReactNode;
  className?: string;
} & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...r}
      className={cx(
        "rounded-2xl border border-black/[0.06] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function Btn({
  children,
  variant = "primary",
  className = "",
  ...r
}: {
  variant?: "primary" | "ghost" | "soft" | "danger";
  children: ReactNode;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const v = {
    primary: "bg-ink text-white hover:bg-black shadow-sm",
    ghost: "border border-black/10 bg-white hover:bg-slate-bg",
    soft: "bg-slate-bg hover:bg-[#e6e9ea]",
    danger: "bg-spend text-white hover:bg-[#9a1515]",
  }[variant];
  return (
    <button
      {...r}
      className={cx(
        "cursor-pointer inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium transition active:scale-[0.98] disabled:opacity-50",
        v,
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={cx("shimmer rounded-lg", className)} />;
}

export function Toggle({
  on,
  onChange,
}: {
  on: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      onClick={() => onChange(!on)}
      className={cx(
        "relative h-6 w-10 shrink-0 rounded-full transition cursor-pointer",
        on ? "bg-ink" : "bg-[#d5d9dc]",
      )}
      aria-pressed={on}
    >
      <motion.span
        layout
        transition={{ type: "spring", stiffness: 500, damping: 32 }}
        className={cx(
          "absolute top-0.5 size-5 rounded-full bg-white shadow",
          on ? "right-0.5" : "left-0.5",
        )}
      />
    </button>
  );
}

export function Empty({
  icon,
  title,
  body,
  action,
}: {
  icon: ReactNode;
  title: string;
  body: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="grid place-items-center px-6 py-14 text-center">
      <div className="mb-5 grid size-16 place-items-center rounded-2xl bg-slate-bg text-ink/70">
        {icon}
      </div>
      <h3 className="text-lg font-semibold tracking-tight">{title}</h3>
      <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-ink/55">
        {body}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Sheet({
  open,
  onClose,
  children,
  title,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  title?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        onClick={onClose}
        className="absolute inset-0 bg-[#10181c]/40 backdrop-blur-[3px]"
      />
      <motion.div
        initial={{ y: 40, opacity: 0, scale: 0.98 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        transition={{ type: "spring", stiffness: 320, damping: 30 }}
        className="relative max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-6 shadow-2xl sm:max-w-md sm:rounded-3xl"
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-black/10 sm:hidden" />
        {title && (
          <h2 className="mb-4 text-lg font-semibold tracking-tight">{title}</h2>
        )}
        {children}
      </motion.div>
    </div>
  );
}
