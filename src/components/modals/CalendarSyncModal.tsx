import { useCallback, useEffect, useState } from 'react';
import { Calendar, Check, Copy, ExternalLink, RefreshCw, Smartphone, X } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { ModalDialog } from './ModalDialog';
import { usePresence } from '../../utils/usePresence';

export function CalendarSyncModal() {
  const { syncModalOpen, setSyncModalOpen, notify } = useWorkspace();
  const [loading, setLoading] = useState(false);
  const [available, setAvailable] = useState(false);
  const [token, setToken] = useState('');
  const [copied, setCopied] = useState(false);
  const { mounted } = usePresence(syncModalOpen, 170);

  const loadFeedInfo = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/calendar/feed-info');
      if (!res.ok) {
        setAvailable(false);
        setToken('');
        return;
      }
      const data = (await res.json()) as { available?: boolean; token?: string };
      setAvailable(Boolean(data.available && data.token));
      setToken(data.token || '');
    } catch {
      setAvailable(false);
      setToken('');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (syncModalOpen) {
      setCopied(false);
      void loadFeedInfo();
    }
  }, [syncModalOpen, loadFeedInfo]);

  if (!mounted) return null;

  const httpsUrl = token ? `${window.location.origin}/api/calendar.ics?token=${encodeURIComponent(token)}` : '';
  const webcalUrl = httpsUrl ? httpsUrl.replace(/^https?:\/\//i, 'webcal://') : '';

  const handleCopy = async () => {
    if (!httpsUrl) return;
    try {
      await navigator.clipboard.writeText(httpsUrl);
      setCopied(true);
      notify('Link .ics copiado', 'Cole no Calendário do iPhone ou no Google Calendar.', 'success');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      notify('Não foi possível copiar automaticamente', 'Selecione o link manualmente e copie.', 'error');
    }
  };

  return (
    <ModalDialog
      open={syncModalOpen}
      onClose={() => setSyncModalOpen(false)}
      ariaLabelledBy="calendar-sync-title"
      boxClassName="modal-box sm"
      boxStyle={{ maxWidth: 480 }}
    >
      <div className="modal-header">
        <span id="calendar-sync-title" style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 14 }}>
          <RefreshCw size={16} color="var(--primary-text)" aria-hidden="true" />
          Sincronizar com iPhone &amp; Google (Feed .ics)
        </span>
        <button
          type="button"
          className="btn btn-icon btn-sm"
          style={{ border: 0 }}
          aria-label="Fechar modal"
          onClick={() => setSyncModalOpen(false)}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
        {loading && !httpsUrl ? (
          <div style={{ color: 'var(--muted)', padding: '12px 0' }}>Gerando link do feed .ics…</div>
        ) : !available || !httpsUrl ? (
          <div style={{ borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)', padding: 12, fontSize: 12, color: 'var(--muted)', lineHeight: 1.5 }}>
            O feed `.ics` requer o backend Cloudflare Workers ativo (não disponível no modo offline/demonstração).
          </div>
        ) : (
          <>
            <p style={{ margin: 0, color: 'var(--muted)', lineHeight: 1.5 }}>
              Assine este calendário para exibir seus <strong>eventos e tarefas com lembrete</strong> nos widgets da{' '}
              <strong>Tela de Bloqueio</strong> e Tela Inicial do iPhone ou no Google Calendar.
            </p>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <a href={webcalUrl} className="btn btn-primary btn-sm" style={{ textDecoration: 'none' }}>
                <Smartphone size={14} aria-hidden="true" />
                Assinar no iPhone (Calendário)
                <ExternalLink size={12} aria-hidden="true" />
              </a>
              <button type="button" className="btn btn-ghost btn-sm" onClick={handleCopy}>
                {copied ? <Check size={14} color="var(--success)" aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                {copied ? 'Link copiado' : 'Copiar link .ics'}
              </button>
            </div>

            <div
              className="mono"
              style={{
                fontSize: 11,
                color: 'var(--muted)',
                background: 'var(--bg)',
                border: '1px solid var(--border)',
                borderRadius: 10,
                padding: '8px 10px',
                wordBreak: 'break-all',
                userSelect: 'all'
              }}
            >
              {httpsUrl}
            </div>

            <div style={{ borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)', padding: 12 }}>
              <div style={{ fontWeight: 600, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                <Smartphone size={14} color="var(--primary-text)" aria-hidden="true" />
                Como colocar na Tela de Bloqueio do iPhone
              </div>
              <ol style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: 'var(--muted)', lineHeight: 1.6 }}>
                <li>
                  Toque em <strong>Assinar no iPhone</strong> acima (ou vá em <em>Ajustes → Calendário → Contas → Adicionar Conta → Outra → Adicionar Calendário Assinado</em> e cole o link).
                </li>
                <li>
                  Em <em>Ajustes → Calendário → Obter Novos Dados</em>, deixe a atualização automática ativa (ex.: a cada 15 min).
                </li>
                <li>
                  Na Tela de Bloqueio do iPhone, toque em <strong>Personalizar</strong> e adicione o widget do app <strong>Calendário</strong>.
                </li>
              </ol>
            </div>

            <div style={{ borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)', padding: 12 }}>
              <div style={{ fontWeight: 600, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                <Calendar size={14} color="var(--primary-text)" aria-hidden="true" />
                Google Calendar (Desktop / Web)
              </div>
              <div style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.5 }}>
                No Google Calendar web, clique em <strong>Outras agendas (+) → Do URL</strong> e cole o link acima.{' '}
                <em>(Obs.: o Google atualiza feeds externos a cada poucas horas; no Calendário nativo do iPhone é bem mais rápido.)</em>
              </div>
            </div>
          </>
        )}
      </div>

      <div className="modal-footer" style={{ justifyContent: 'flex-end' }}>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setSyncModalOpen(false)}>
          Fechar
        </button>
      </div>
    </ModalDialog>
  );
}
