import { useCallback, useEffect, useState } from 'react';
import { Bell, BellOff, BellRing, CheckCircle2, Send, Smartphone, X } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  getPushClientStatus,
  sendTestPush,
  subscribeToPush,
  unsubscribeFromPush,
  type PushClientStatus
} from '../../services/push';
import { ModalDialog } from './ModalDialog';
import { usePresence } from '../../utils/usePresence';

export function PushNotificationsModal() {
  const { pushModalOpen, setPushModalOpen, setPwaModalOpen, notify, refreshNotifications } = useWorkspace();
  const [status, setStatus] = useState<PushClientStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<'subscribe' | 'unsubscribe' | 'test' | null>(null);
  const { mounted } = usePresence(pushModalOpen, 170);

  const refreshStatus = useCallback(async () => {
    setLoading(true);
    try {
      const next = await getPushClientStatus();
      setStatus(next);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (pushModalOpen) {
      void refreshStatus();
    }
  }, [pushModalOpen, refreshStatus]);

  if (!mounted) return null;

  const handleEnable = async () => {
    setBusy('subscribe');
    try {
      await subscribeToPush(status?.server.publicKey);
      notify('Notificações push ativadas', 'Você receberá alertas mesmo com o app fechado.', 'success');
      await refreshStatus();
    } catch (err) {
      notify('Não foi possível ativar notificações', err instanceof Error ? err.message : undefined, 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleDisable = async () => {
    setBusy('unsubscribe');
    try {
      await unsubscribeFromPush();
      notify('Notificações desativadas neste dispositivo', undefined, 'default');
      await refreshStatus();
    } catch (err) {
      notify('Erro ao desativar', err instanceof Error ? err.message : undefined, 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleTest = async () => {
    setBusy('test');
    try {
      const result = await sendTestPush(status?.endpoint);
      if (result.sent > 0) {
        notify('Notificação de teste enviada', 'Verifique a bandeja de notificações do seu dispositivo.', 'success');
        void refreshNotifications();
      } else {
        notify('Nenhum dispositivo recebeu o teste', 'Verifique se as permissões estão liberadas no sistema.', 'error');
      }
    } catch (err) {
      notify('Erro ao enviar teste', err instanceof Error ? err.message : undefined, 'error');
    } finally {
      setBusy(null);
    }
  };

  const statusBadge = () => {
    if (!status) return null;
    if (status.subscribed && status.permission === 'granted') {
      return (
        <span className="badge" style={{ background: 'rgba(5, 150, 105, 0.16)', color: 'var(--success)' }}>
          Ativadas
        </span>
      );
    }
    if (status.requiresIosInstall) {
      return (
        <span className="badge" style={{ background: 'rgba(217, 119, 6, 0.16)', color: 'var(--warning)' }}>
          Instalar PWA no iOS
        </span>
      );
    }
    if (status.permission === 'denied') {
      return <span className="badge badge-error">Bloqueadas</span>;
    }
    return (
      <span className="badge" style={{ background: 'var(--hover)', color: 'var(--muted)' }}>
        Desativadas
      </span>
    );
  };

  return (
    <ModalDialog
      open={pushModalOpen}
      onClose={() => setPushModalOpen(false)}
      ariaLabelledBy="push-modal-title"
      boxClassName="modal-box sm"
      boxStyle={{ maxWidth: 460 }}
    >
      <div className="modal-header">
        <h2 id="push-modal-title" className="modal-title">
          <BellRing size={16} color="var(--primary-text)" aria-hidden="true" />
          <span>Notificações Push (Mobile &amp; Desktop)</span>
        </h2>
        <button
          type="button"
          className="btn btn-ghost btn-icon btn-sm"
          aria-label="Fechar modal"
          onClick={() => setPushModalOpen(false)}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
        {loading && !status ? (
          <div style={{ color: 'var(--muted)', padding: '12px 0' }}>Verificando suporte do navegador…</div>
        ) : status ? (
          <>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                borderRadius: 12,
                border: '1px solid var(--border)',
                background: 'var(--bg)',
                padding: '10px 12px'
              }}
            >
              <div>
                <div style={{ fontWeight: 600, fontSize: 13 }}>{status.platformLabel}</div>
                <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
                  {status.server.reachable
                    ? `${status.server.subscriptionCount} ${status.server.subscriptionCount === 1 ? 'dispositivo inscrito' : 'dispositivos inscritos'}`
                    : 'Modo offline / local (sem API Cloudflare)'}
                </div>
              </div>
              {statusBadge()}
            </div>

            {status.requiresIosInstall ? (
              <div style={{ borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)', padding: 12 }}>
                <div style={{ fontWeight: 600, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Smartphone size={14} color="var(--primary-text)" aria-hidden="true" />
                  Obrigatório no iPhone / iPad (iOS 16.4+)
                </div>
                <p style={{ margin: '0 0 8px', fontSize: 12, color: 'var(--muted)', lineHeight: 1.5 }}>
                  No iOS, notificações push só funcionam quando o app está instalado na Tela de Início:
                </p>
                <ol style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: 'var(--muted)', lineHeight: 1.6 }}>
                  <li>Toque no botão <strong>Compartilhar</strong> do Safari.</li>
                  <li>Escolha <strong>Adicionar à Tela de Início</strong>.</li>
                  <li>Abra o <strong>LP Agenda</strong> pelo ícone criado na tela inicial e volte aqui para ativar.</li>
                </ol>
              </div>
            ) : !status.isSupported ? (
              <div style={{ borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)', padding: 12, fontSize: 12, color: 'var(--muted)', lineHeight: 1.5 }}>
                Este navegador não oferece suporte à API Web Push. Use Chrome, Edge, Firefox ou Safari atualizado (iOS 16.4+ como PWA).
              </div>
            ) : status.permission === 'denied' ? (
              <div style={{ borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)', padding: 12, fontSize: 12, color: 'var(--muted)', lineHeight: 1.5 }}>
                As notificações estão bloqueadas para este site. Libere a permissão nas configurações do navegador (ícone de cadeado na barra de endereço) ou nos Ajustes do celular e recarregue a página.
              </div>
            ) : !status.server.reachable ? (
              <div style={{ borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)', padding: 12, fontSize: 12, color: 'var(--muted)', lineHeight: 1.5 }}>
                Para receber notificações em segundo plano (Web Push), rode o backend Cloudflare Workers (`npm run dev:worker`) ou faça deploy com `npm run deploy`.
              </div>
            ) : !status.server.configured ? (
              <div style={{ borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)', padding: 12, fontSize: 12, color: 'var(--muted)', lineHeight: 1.5 }}>
                <div style={{ fontWeight: 600, color: 'var(--fg)', marginBottom: 4 }}>Falta configurar as chaves VAPID</div>
                Execute <code className="mono">npm run push:vapid</code> no terminal e cadastre{' '}
                <code className="mono">VAPID_PUBLIC_KEY</code> e <code className="mono">VAPID_PRIVATE_KEY</code> no Worker via{' '}
                <code className="mono">wrangler secret put</code> (ou em <code className="mono">.dev.vars</code> localmente).
              </div>
            ) : status.subscribed ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 8,
                    borderRadius: 12,
                    border: '1px solid var(--border)',
                    background: 'var(--bg)',
                    padding: 12,
                    fontSize: 12,
                    color: 'var(--muted)',
                    lineHeight: 1.5
                  }}
                >
                  <CheckCircle2 size={15} color="var(--success)" style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
                  <span>
                    Este dispositivo receberá notificações automáticas dos lembretes agendados mesmo com o app ou navegador fechado.
                  </span>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={busy !== null}
                    onClick={handleTest}
                  >
                    <Send size={13} aria-hidden="true" />
                    {busy === 'test' ? 'Enviando…' : 'Enviar notificação de teste'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={busy !== null}
                    onClick={handleDisable}
                  >
                    <BellOff size={13} aria-hidden="true" />
                    {busy === 'unsubscribe' ? 'Desativando…' : 'Desativar neste dispositivo'}
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)', lineHeight: 1.5 }}>
                  Ative para receber alertas dos seus lembretes diretamente no celular (Android / iOS PWA) e no navegador do computador, mesmo com a aba fechada.
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy !== null}
                  onClick={handleEnable}
                >
                  <Bell size={14} aria-hidden="true" />
                  {busy === 'subscribe' ? 'Ativando…' : 'Ativar notificações push'}
                </button>
              </div>
            )}
          </>
        ) : null}
      </div>

      <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => {
            setPushModalOpen(false);
            setPwaModalOpen(true);
          }}
        >
          <Smartphone size={13} aria-hidden="true" />
          Instalar PWA
        </button>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setPushModalOpen(false)}>
          Fechar
        </button>
      </div>
    </ModalDialog>
  );
}
