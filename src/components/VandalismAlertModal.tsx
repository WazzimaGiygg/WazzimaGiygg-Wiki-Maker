import React from 'react';
import { AlertTriangle, BellRing, FileWarning, ShieldAlert, X } from 'lucide-react';
import type { VandalismAnalysisResult } from '../lib/vandalismDetector';

interface VandalismLiveWarningBannerProps {
  analysis: VandalismAnalysisResult;
  autoInsertPreset: boolean;
  autoNotifyAdmins: boolean;
}

/**
 * Inline live alert displayed while the user is editing when possible vandalism signals appear.
 */
export const VandalismLiveWarningBanner: React.FC<VandalismLiveWarningBannerProps> = ({
  analysis,
  autoInsertPreset,
  autoNotifyAdmins,
}) => {
  if (!analysis.isSuspicious || analysis.signals.length === 0) return null;

  const isCritical = analysis.severity === 'critical';
  const topReasons = analysis.signals.map((s) => s.label).slice(0, 3).join(' · ');

  return (
    <div
      role="status"
      aria-live="polite"
      className={`rounded-lg border px-3.5 py-2.5 text-xs space-y-1 ${
        isCritical
          ? 'border-red-300 dark:border-red-800/80 bg-red-50/90 dark:bg-red-950/35 text-red-900 dark:text-red-100'
          : 'border-amber-300 dark:border-amber-800/80 bg-amber-50/90 dark:bg-amber-950/35 text-amber-900 dark:text-amber-100'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold">
          {isCritical ? (
            <ShieldAlert className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
          )}
          <span>
            Alerta de possível vandalismo detectado durante a edição
            {isCritical ? ' (Crítico)' : ''}
          </span>
        </span>
        <span className="font-mono text-[11px] tabular-nums opacity-80">
          {topReasons}
        </span>
      </div>
      <p className="text-[11px] leading-relaxed opacity-90">
        Revise o conteúdo antes de salvar. Você ainda poderá ignorar o alerta ao salvar, porém
        {autoInsertPreset && autoNotifyAdmins
          ? ' a predefinição {{Possível vandalismo}} será adicionada ao artigo e a Central dos Administradores será notificada.'
          : autoInsertPreset
          ? ' a predefinição {{Possível vandalismo}} será adicionada automaticamente ao artigo.'
          : autoNotifyAdmins
          ? ' a Central dos Administradores será notificada automaticamente.'
          : ' esta edição ficará registrada para revisão.'}
      </p>
    </div>
  );
};

interface VandalismAlertModalProps {
  isOpen: boolean;
  analysis: VandalismAnalysisResult | null;
  autoInsertPreset: boolean;
  autoNotifyAdmins: boolean;
  isSaving?: boolean;
  onReview: () => void;
  onIgnoreAndSave: () => void;
}

/**
 * Confirmation dialog shown before saving when the vandalism-alert extension flags an edit.
 * Users can either return and revise OR ignore the warning (which triggers preset tagging and admin alert).
 */
export const VandalismAlertModal: React.FC<VandalismAlertModalProps> = ({
  isOpen,
  analysis,
  autoInsertPreset,
  autoNotifyAdmins,
  isSaving = false,
  onReview,
  onIgnoreAndSave,
}) => {
  React.useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) {
        e.preventDefault();
        e.stopPropagation();
        onReview();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, isSaving, onReview]);

  if (!isOpen || !analysis) return null;

  const isCritical = analysis.severity === 'critical';

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]"
      onClick={() => {
        if (!isSaving) onReview();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="vandalism-alert-modal-title"
        aria-describedby="vandalism-alert-modal-desc"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0f1623] shadow-2xl overflow-hidden"
      >
        <div
          className={`px-5 py-4 border-b flex items-start justify-between gap-3 ${
            isCritical
              ? 'border-red-200 dark:border-red-900/60 bg-red-50/90 dark:bg-red-950/40'
              : 'border-amber-200 dark:border-amber-900/60 bg-amber-50/90 dark:bg-amber-950/40'
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            {isCritical ? (
              <ShieldAlert className="w-5 h-5 text-red-700 dark:text-red-400 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <h2
                id="vandalism-alert-modal-title"
                className="text-sm font-semibold text-slate-900 dark:text-slate-100"
              >
                Possível vandalismo detectado nesta edição
              </h2>
              <p className="text-[11px] font-mono text-slate-600 dark:text-slate-300 mt-0.5">
                Nível: {isCritical ? 'Crítico' : 'Alerta'} · Pontuação de risco: {analysis.score}
                {analysis.deletionPercent > 0 ? ` · Remoção: -${analysis.deletionPercent}%` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSaving}
            onClick={onReview}
            aria-label="Fechar alerta e revisar edição"
            className="p-1 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div id="vandalism-alert-modal-desc" className="p-5 space-y-4 text-xs">
          <div className="space-y-2">
            <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
              A extensão <strong>Alerta de Possível Vandalismo</strong> identificou sinais que podem
              prejudicar a integridade deste artigo:
            </p>
            <ul className="space-y-1.5">
              {analysis.signals.map((signal) => (
                <li
                  key={signal.code}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0b0f17] px-3 py-2"
                >
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {signal.label}
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                    {signal.detail}
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/25 p-3 space-y-2 text-[11px] text-amber-950 dark:text-amber-100">
            <div className="font-semibold">
              Se você escolher ignorar este pedido e salvar mesmo assim:
            </div>
            <div className="space-y-1.5">
              {autoInsertPreset && (
                <div className="flex items-start gap-2">
                  <FileWarning className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    A predefinição{' '}
                    <code className="font-mono font-semibold">{'{{Possível vandalismo}}'}</code>{' '}
                    será adicionada automaticamente ao topo do artigo para sinalizar revisão.
                  </span>
                </div>
              )}
              {autoNotifyAdmins && (
                <div className="flex items-start gap-2">
                  <BellRing className="w-3.5 h-3.5 text-red-700 dark:text-red-400 shrink-0 mt-0.5" />
                  <span>
                    A <strong>Central dos Administradores</strong> será contactada automaticamente
                    com os detalhes desta edição e os motivos detectados.
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0b0f17]/70 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={isSaving}
            onClick={onReview}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors cursor-pointer disabled:opacity-50"
          >
            Revisar edição
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={onIgnoreAndSave}
            className={`px-4 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer disabled:opacity-50 ${
              isCritical
                ? 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-200 hover:bg-red-100 dark:hover:bg-red-900/50'
                : 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/50'
            }`}
          >
            {isSaving ? 'Salvando...' : 'Ignorar alerta e salvar'}
          </button>
        </div>
      </div>
    </div>
  );
};
