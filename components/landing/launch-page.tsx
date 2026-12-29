import { ArrowUpRight, CalendarPlus, Mail } from "lucide-react";
import { contact } from "@/lib/platform-contact";
import { launchAt, launchISO } from "@/lib/public-launch";
import { Logo } from "./logo";
import { LaunchClock } from "./launch-clock";
import styles from "./launch.module.css";

function calendarLink() {
  const start = new Date(launchAt)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(".000", "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Kabyte Technologies//CoovantaOS//EN",
    "BEGIN:VEVENT",
    "UID:launch-2027@coovantaos.com.ng",
    "DTSTAMP:20261227T214800Z",
    "DTSTART:" + start,
    "DURATION:PT15M",
    "SUMMARY:CoovantaOS public launch",
    "URL:https://coovantaos.com.ng/",
    "DESCRIPTION:Visit https://coovantaos.com.ng/",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ];
  return (
    "data:text/calendar;charset=utf-8," + encodeURIComponent(lines.join("\r\n"))
  );
}

export function LaunchPage({ now }: { now: number }) {
  return (
    <div className={styles.page}>
      <svg
        className={styles.waves}
        viewBox="0 0 1440 500"
        preserveAspectRatio="none"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="tide" x1="0" x2="1">
            <stop stopColor="#3268f4" />
            <stop offset=".32" stopColor="#2298f4" stopOpacity=".32" />
            <stop offset=".6" stopColor="#3268f4" stopOpacity=".16" />
            <stop offset=".92" stopColor="#1865ff" />
            <stop offset="1" stopColor="#00a2da" />
          </linearGradient>
        </defs>
        <g stroke="url(#tide)" strokeWidth="1.05">
          {Array.from({ length: 48 }, (_, i) => (
            <path
              key={i}
              d={`M-50 ${58 + i * 6} C310 ${44 + i * 9} 366 ${560 - i * 6} 806 ${369 - i * 2} S1190 ${35 + i * 7} 1490 ${6 + i * 6}`}
            />
          ))}
        </g>
      </svg>
      <header className={styles.row}>
        <Logo />
        <div className="flex flex-wrap items-center justify-end gap-3 text-sm">
        <a href="/auth/track-application" className="hover:underline">Track application</a>
        <a href="/find-cooperative" className={styles.signin}>
          Sign in <ArrowUpRight size={17} aria-hidden />
        </a></div>
      </header>
      <main className={styles.main}>
        <div className={styles.kicker}>Public launch</div>
        <h1>
          We’re launching <span>soon.</span>
        </h1>
        <p>
          One place for Nigerian cooperatives to manage members, savings and
          loans.
        </p>
        <LaunchClock now={now} />
        <time dateTime={launchISO}>
          Sunday, 10 January 2027 <span>·</span> 11:00 pm WAT
        </time>
        <a
          className={styles.calendar}
          download="CoovantaOS-launch.ics"
          href={calendarLink()}
        >
          <CalendarPlus size={18} aria-hidden /> Add to calendar
        </a>
      </main>
      <footer className={styles.row}>
        <span>A product of Kabyte Technologies Ltd.</span>
        <a href={"mailto:" + contact}>
          <Mail size={16} aria-hidden />
          {contact}
        </a>
      </footer>
    </div>
  );
}
