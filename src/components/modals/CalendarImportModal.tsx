import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Calendar, Check, FileSpreadsheet, Upload, X } from 'lucide-react';
import { COLOR_PALETTE } from '../../../shared/types';
import { useWorkspace } from '../../context/WorkspaceContext';
import { ModalDialog } from './ModalDialog';
import {
  materializeImportedEvents,
  parseCalendarFile,
  type CalendarImportResult
} from '../../utils/calendarImport';

function formatBrDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-');
  return y && m && d ? `${d}/${m}/${y}` : dateStr;
}

export function CalendarImportModal() {
  const { importModalOpen, setImportModalOpen, events, importEvents, notify } = useWorkspace();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsed, setParsed] = useState<CalendarImportResult | null>(null);
  const [color, setColor] = useState<string>(COLOR_PALETTE[0].hex);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [dragActive, setDragActive] = useState(false);
  const [importing, setImporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!importModalOpen) {
      setFileName(null);
      setParsed(null);
      setErrorMsg(null);
      setDragActive(false);
      setImporting(false);
    }
  }, [importModalOpen]);

  const previewStats = useMemo(() => {
    if (!parsed) return null;
    return materializeImportedEvents(parsed.events, color, events, skipDuplicates);
  }, [parsed, color, events, skipDuplicates]);

  if (!importModalOpen) return null;

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.ics') && !lower.endsWith('.ical') && !lower.endsWith('.csv')) {
      setErrorMsg('Formato não suportado. Selecione um arquivo .ics ou .csv.');
      setParsed(null);
      setFileName(null);
      return;
    }
    try {
      const text = await file.text();
      const result = parseCalendarFile(file.name, text);
      setFileName(file.name);
      setParsed(result);
      if (result.events.length === 0 && result.warnings.length === 0) {
        setErrorMsg('Nenhum evento encontrado neste arquivo.');
      }
    } catch {
      setErrorMsg('Não foi possível ler o arquivo selecionado.');
      setParsed(null);
      setFileName(null);
    }
  };

  const handleImport = async () => {
    if (!previewStats || previewStats.toImport.length === 0) return;
    setImporting(true);
    try {
      await importEvents(previewStats.toImport);
      setImportModalOpen(false);
    } catch {
      notify('Erro ao importar eventos', 'Tente novamente em instantes.', 'error');
    } finally {
      setImporting(false);
    }
  };

  const resetFile = () => {
    setFileName(null);
    setParsed(null);
    setErrorMsg(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <ModalDialog
      open={importModalOpen}
      onClose={() => setImportModalOpen(false)}
      ariaLabelledBy="import-modal-title"
      boxClassName="modal-box"
      boxStyle={{ maxWidth: 540 }}
    >
      <div className="modal-header">
        <span id="import-modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 14 }}>
          <Upload size={16} color="var(--primary-text)" aria-hidden="true" />
          Importar Calendário (Google Agenda)
        </span>
        <button
          type="button"
          className="btn btn-icon btn-sm"
          style={{ border: 0 }}
          aria-label="Fechar modal"
          onClick={() => setImportModalOpen(false)}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14, fontSize: 13 }}>
        <input
          ref={fileInputRef}
          type="file"
          accept=".ics,.ical,.csv,text/calendar,text/csv"
          className="sr-only"
          onChange={(e) => void handleFile(e.target.files?.[0])}
        />

        {!fileName ? (
          <div
            role="button"
            tabIndex={0}
            className={`import-dropzone ${dragActive ? 'active' : ''}`}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              void handleFile(e.dataTransfer.files?.[0]);
            }}
          >
            <Upload size={22} color="var(--primary-text)" aria-hidden="true" />
            <div style={{ fontWeight: 600 }}>Clique ou arraste um arquivo .ics ou .csv</div>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>
              Compatível com exportação do Google Agenda (.ics) e planilhas CSV do Google
            </div>
          </div>
        ) : (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              padding: '10px 12px',
              borderRadius: 12,
              border: '1px solid var(--border)',
              background: 'var(--bg)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              {parsed?.format === 'csv' ? (
                <FileSpreadsheet size={18} color="var(--success)" aria-hidden="true" style={{ flexShrink: 0 }} />
              ) : (
                <Calendar size={18} color="var(--primary-text)" aria-hidden="true" style={{ flexShrink: 0 }} />
              )}
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {fileName}
                </div>
                <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                  Formato {parsed?.format.toUpperCase()} · {parsed?.events.length || 0}{' '}
                  {parsed?.events.length === 1 ? 'evento lido' : 'eventos lidos'}
                </div>
              </div>
            </div>
            <button type="button" className="btn btn-sm" onClick={resetFile}>
              Trocar arquivo
            </button>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '9px 12px',
              borderRadius: 10,
              border: '1px solid var(--error)',
              color: 'var(--error-text)',
              fontSize: 12
            }}
          >
            <AlertCircle size={15} aria-hidden="true" style={{ flexShrink: 0 }} />
            <span>{errorMsg}</span>
          </div>
        )}

        {parsed && parsed.warnings.length > 0 && (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
              padding: '9px 12px',
              borderRadius: 10,
              border: '1px solid var(--border)',
              background: 'var(--bg)',
              color: 'var(--muted)',
              fontSize: 12
            }}
          >
            {parsed.warnings.map((w, idx) => (
              <div key={idx}>• {w}</div>
            ))}
          </div>
        )}

        {parsed && parsed.events.length > 0 && previewStats && (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)', marginBottom: 6 }}>
                  Cor dos eventos importados
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {COLOR_PALETTE.map((c) => {
                    const selected = color === c.hex;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        aria-label={`Cor ${c.name}`}
                        aria-pressed={selected}
                        onClick={() => setColor(c.hex)}
                        style={{
                          width: 26,
                          height: 26,
                          borderRadius: 999,
                          border: selected ? '2px solid var(--fg)' : '2px solid transparent',
                          background: c.hex,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                          padding: 0
                        }}
                        title={c.name}
                      >
                        {selected && <Check size={13} color="#fff" strokeWidth={3} aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 12,
                  cursor: 'pointer',
                  userSelect: 'none'
                }}
              >
                <input
                  type="checkbox"
                  checked={skipDuplicates}
                  onChange={(e) => setSkipDuplicates(e.target.checked)}
                  style={{ accentColor: 'var(--primary)' }}
                />
                <span>
                  Ignorar eventos duplicados
                  {previewStats.skippedDuplicates > 0 && (
                    <span style={{ color: 'var(--muted)' }}>
                      {' '}
                      ({previewStats.skippedDuplicates} {previewStats.skippedDuplicates === 1 ? 'ignorado' : 'ignorados'})
                    </span>
                  )}
                </span>
              </label>
            </div>

            <div
              style={{
                borderRadius: 12,
                border: '1px solid var(--border)',
                background: 'var(--bg)',
                overflow: 'hidden'
              }}
            >
              <div
                style={{
                  padding: '8px 12px',
                  borderBottom: '1px solid var(--border)',
                  fontSize: 11,
                  fontWeight: 600,
                  color: 'var(--muted)',
                  display: 'flex',
                  justifyContent: 'space-between'
                }}
              >
                <span>Prévia dos eventos</span>
                <span>
                  {previewStats.toImport.length}{' '}
                  {previewStats.toImport.length === 1 ? 'novo evento' : 'novos eventos'}
                </span>
              </div>
              <div style={{ maxHeight: 190, overflowY: 'auto', padding: 6, display: 'flex', flexDirection: 'column', gap: 4 }}>
                {previewStats.toImport.length === 0 ? (
                  <div style={{ padding: 12, textAlign: 'center', color: 'var(--muted)', fontSize: 12 }}>
                    Todos os eventos deste arquivo já existem na sua agenda.
                  </div>
                ) : (
                  <>
                    {previewStats.toImport.slice(0, 30).map((ev) => (
                      <div
                        key={ev.id}
                        style={{
                          padding: '6px 8px',
                          borderRadius: 8,
                          borderLeft: `3px solid ${color}`,
                          background: 'var(--card)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          fontSize: 12
                        }}
                      >
                        <span style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {ev.title}
                        </span>
                        <span className="mono" style={{ fontSize: 11, color: 'var(--muted)', flexShrink: 0 }}>
                          {formatBrDate(ev.date)} {ev.allDay ? '· Dia todo' : `· ${ev.startTime}`}
                        </span>
                      </div>
                    ))}
                    {previewStats.toImport.length > 30 && (
                      <div style={{ textAlign: 'center', fontSize: 11, color: 'var(--muted)', padding: '4px 0' }}>
                        +{previewStats.toImport.length - 30} eventos adicionais
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </>
        )}

        {!fileName && (
          <div style={{ borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)', padding: 12 }}>
            <div style={{ fontWeight: 600, fontSize: 12, marginBottom: 4 }}>Como exportar do Google Agenda</div>
            <div style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.5 }}>
              Abra o Google Agenda no computador → <strong>Configurações</strong> → <strong>Importar e exportar</strong> →{' '}
              <strong>Exportar</strong>. Extraia o arquivo <code>.zip</code> baixado e selecione o arquivo <code>.ics</code>{' '}
              da sua agenda (ou envie um arquivo <code>.csv</code> no padrão Google).
            </div>
          </div>
        )}
      </div>

      <div className="modal-footer" style={{ justifyContent: 'flex-end' }}>
        <button type="button" className="btn btn-sm" onClick={() => setImportModalOpen(false)}>
          Cancelar
        </button>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={!previewStats || previewStats.toImport.length === 0 || importing}
          onClick={() => void handleImport()}
        >
          {importing
            ? 'Importando…'
            : previewStats && previewStats.toImport.length > 0
              ? `Importar ${previewStats.toImport.length} ${previewStats.toImport.length === 1 ? 'evento' : 'eventos'}`
              : 'Importar eventos'}
        </button>
      </div>
    </ModalDialog>
  );
}
