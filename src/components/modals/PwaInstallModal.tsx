import { useEffect, useState } from 'react';
import { Smartphone, X } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function PwaInstallModal() {
  const { pwaModalOpen, setPwaModalOpen, notify } = useWorkspace();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  if (!pwaModalOpen) return null;

  const triggerNativeInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      notify('App instalado!', 'LP Agenda adicionado à tela inicial.', 'success');
    }
    setDeferredPrompt(null);
    setPwaModalOpen(false);
  };

  return (
    <div className="modal-backdrop" onClick={() => setPwaModalOpen(false)}>
      <div className="modal-box sm" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 14 }}>
            <Smartphone size={16} color="var(--primary)" />
            Instalar no Celular (PWA)
          </span>
          <button type="button" className="btn btn-icon btn-sm" style={{ border: 0 }} onClick={() => setPwaModalOpen(false)}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <p style={{ margin: 0, color: 'var(--muted)', lineHeight: 1.5 }}>
            O LP Agenda é um Web App instalável diretamente pelo navegador, sem precisar de loja de aplicativos:
          </p>

          {deferredPrompt && (
            <button type="button" className="btn btn-primary" onClick={triggerNativeInstall}>
              Instalar LP Agenda agora
            </button>
          )}

          <div style={{ borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)', padding: 12 }}>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>iPhone / iPad (Safari)</div>
            <div style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.45 }}>
              Toque no botão <strong>Compartilhar</strong> do Safari e selecione <strong>Adicionar à Tela de Início</strong>.
            </div>
          </div>

          <div style={{ borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)', padding: 12 }}>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>Android (Chrome / Edge)</div>
            <div style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.45 }}>
              Toque no menu <strong>⋮</strong> do navegador e escolha <strong>Instalar aplicativo</strong> ou <strong>Adicionar à tela inicial</strong>.
            </div>
          </div>
        </div>

        <div className="modal-footer" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setPwaModalOpen(false)}>
            Entendi
          </button>
        </div>
      </div>
    </div>
  );
}
