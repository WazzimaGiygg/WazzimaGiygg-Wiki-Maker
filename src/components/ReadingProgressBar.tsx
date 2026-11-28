import React from 'react';

interface ReadingProgressBarProps {
  visible: boolean;
  articleTitle?: string;
  articleKey?: string;
}

export const ReadingProgressBar: React.FC<ReadingProgressBarProps> = ({
  visible,
  articleTitle,
  articleKey,
}) => {
  const fillRef = React.useRef<HTMLDivElement | null>(null);
  const [percent, setPercent] = React.useState(0);
  const [hasScrolled, setHasScrolled] = React.useState(false);
  const [activeSection, setActiveSection] = React.useState('');

  React.useEffect(() => {
    if (!visible) {
      setPercent(0);
      setHasScrolled(false);
      setActiveSection('');
      if (fillRef.current) {
        fillRef.current.style.transform = 'scaleX(0)';
      }
      return;
    }

    let rafId = 0;

    const computeProgress = () => {
      rafId = 0;
      const articleEl = document.querySelector(
        '[data-wiki-document="article"]'
      ) as HTMLElement | null;

      let ratio = 0;
      if (articleEl) {
        const rect = articleEl.getBoundingClientRect();
        const articleBottomDoc = window.scrollY + rect.bottom;
        const targetEndScrollY = Math.max(0, articleBottomDoc - window.innerHeight);

        if (targetEndScrollY <= 16) {
          ratio = 1;
        } else {
          ratio = Math.min(1, Math.max(0, window.scrollY / targetEndScrollY));
        }

        // Detect active section heading currently being read
        const headings = articleEl.querySelectorAll('h2, h3');
        let currentHeading = '';
        const threshold = 132;
        for (const h of headings) {
          const hRect = h.getBoundingClientRect();
          if (hRect.top <= threshold) {
            const rawText = (h.textContent || '').replace(/#\s*$/, '').trim();
            if (rawText) {
              currentHeading = rawText;
            }
          } else {
            break;
          }
        }
        setActiveSection((prev) => (prev === currentHeading ? prev : currentHeading));
      } else {
        const docScrollable =
          document.documentElement.scrollHeight - window.innerHeight;
        ratio =
          docScrollable <= 16
            ? 1
            : Math.min(1, Math.max(0, window.scrollY / docScrollable));
        setActiveSection('');
      }

      if (fillRef.current) {
        fillRef.current.style.transform = `scaleX(${ratio})`;
      }

      const nextPercent = Math.round(ratio * 100);
      const nextScrolled = window.scrollY > 48;
      setPercent((prev) => (prev === nextPercent ? prev : nextPercent));
      setHasScrolled((prev) => (prev === nextScrolled ? prev : nextScrolled));
    };

    const scheduleUpdate = () => {
      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(computeProgress);
    };

    scheduleUpdate();
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });

    let resizeObserver: ResizeObserver | null = null;
    const articleEl = document.querySelector('[data-wiki-document="article"]');
    const sheetEl = document.querySelector('[data-wiki-document="sheet"]');
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(scheduleUpdate);
      if (articleEl) resizeObserver.observe(articleEl);
      if (sheetEl) resizeObserver.observe(sheetEl);
    }

    return () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      resizeObserver?.disconnect();
    };
  }, [visible, articleKey]);

  if (!visible) {
    return null;
  }

  const labelText =
    hasScrolled && articleTitle
      ? activeSection
        ? `${articleTitle} · ${activeSection}`
        : articleTitle
      : 'Reading progress';

  return (
    <div
      data-wiki-chrome="reading-progress"
      data-wiki-surface="reading-bar"
      className="sticky top-14 z-20 -mx-6 -mt-6 sm:-mx-8 sm:-mt-8 rounded-t-xl overflow-hidden bg-white/95 dark:bg-[#0f1623]/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800 print:hidden"
    >
      <div className="px-6 sm:px-8 h-7 flex items-center justify-between gap-4 text-[11px] text-slate-500 dark:text-slate-400">
        <span className="truncate font-medium text-slate-700 dark:text-slate-300">
          {labelText}
        </span>
        <span className="font-mono tabular-nums whitespace-nowrap shrink-0 text-slate-600 dark:text-slate-300">
          {percent === 100 ? '100% · Complete' : `${percent}%`}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="Article reading progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        title={`${percent}% of article read`}
        className="w-full h-[3px] bg-slate-200/80 dark:bg-slate-800/90 overflow-hidden"
      >
        <div
          ref={fillRef}
          data-wiki-surface="progress"
          className="h-full w-full origin-left scale-x-0 bg-blue-700 dark:bg-blue-400 transition-transform duration-75 ease-out motion-reduce:transition-none will-change-transform"
        />
      </div>
    </div>
  );
};
