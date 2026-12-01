'use client';

import React, { useRef, useState } from 'react';
import { FileText, Upload, CheckCircle2, Trash2, AlertCircle, RefreshCw } from 'lucide-react';
import { useNicho } from '@/context/NichoContext';
import { fetchVpsPost } from '@/lib/vps/types';

const MAX_DOSSIER_BYTES = Math.floor(3.2 * 1024 * 1024); // 3.2 MB límite seguro para Serverless Base64

export function DossierPdfUploadCard() {
  const { isMallasOwner, tienePerfil, nicho, modeloNegocio, loadingNicho, refreshNicho } = useNicho();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [uploading, setUploading] = useState<boolean>(false);
  const [removing, setRemoving] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const clienteId = nicho?.cliente_id || '';

  // Oculto estrictamente para mallas_tlaxcalli y EMPRENDEDOR_B2C
  if (
    loadingNicho ||
    isMallasOwner ||
    !tienePerfil ||
    !clienteId ||
    clienteId.toLowerCase() === 'mallas_tlaxcalli' ||
    (modeloNegocio !== 'SERVICIOS_B2B' && modeloNegocio !== 'DISTRIBUIDOR_B2B')
  ) {
    return null;
  }

  const dossierNombre = (nicho?.dossier_pdf_nombre || '').trim();
  const tieneDossier = Boolean(dossierNombre);

  const handleSelectPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);

    const isPdfMime = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdfMime) {
      setFeedback({
        type: 'err',
        text: 'Selecciona únicamente un documento en formato PDF (.pdf).',
      });
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (file.size > MAX_DOSSIER_BYTES) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
      setFeedback({
        type: 'err',
        text: `El archivo pesa ${sizeMb} MB y supera el límite de 3.2 MB. Comprime tu PDF antes de subirlo.`,
      });
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setUploading(true);
    try {
      const base64DataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('No se pudo leer el archivo PDF en el navegador.'));
        reader.readAsDataURL(file);
      });

      const res = await fetchVpsPost('/api/nicho/dossier-pdf', {
        cliente_id: clienteId,
        nombre_archivo: file.name,
        base64: base64DataUrl,
      });

      if (res?.ok) {
        setFeedback({
          type: 'ok',
          text: `Dossier "${String(res.dossier_pdf_nombre || file.name)}" guardado. Andrea lo adjuntará automáticamente en WhatsApp cuando un prospecto pida presentación o deje su correo.`,
        });
        await refreshNicho();
      } else {
        setFeedback({
          type: 'err',
          text: String(res?.error || 'No se pudo guardar el Dossier PDF en el servidor.'),
        });
      }
    } catch (err: any) {
      setFeedback({
        type: 'err',
        text: err?.message || 'Error al subir el Dossier PDF.',
      });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleEliminarDossier = async () => {
    setRemoving(true);
    setFeedback(null);
    try {
      const res = await fetchVpsPost('/api/nicho/dossier-pdf', {
        cliente_id: clienteId,
        accion: 'eliminar',
      });
      if (res?.ok) {
        setFeedback({
          type: 'ok',
          text: 'Dossier corporativo eliminado correctamente.',
        });
        await refreshNicho();
      } else {
        setFeedback({
          type: 'err',
          text: String(res?.error || 'No se pudo eliminar el documento.'),
        });
      }
    } catch (err: any) {
      setFeedback({
        type: 'err',
        text: err?.message || 'Error al eliminar el Dossier PDF.',
      });
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className="bg-zinc-900/90 border border-cyan-500/30 rounded-2xl p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div className="space-y-0.5">
            <h3 className="font-bold text-white text-sm sm:text-base">
              📄 Dossier Corporativo PDF (Entrega Automática en WhatsApp)
            </h3>
            <p className="text-xs text-zinc-400 leading-relaxed max-w-2xl">
              Cuando un despacho de arquitectura, constructora o empresa pida tu portafolio/presentación o deje su correo corporativo,{' '}
              <strong className="text-zinc-200">{nicho?.nombre_agente || 'Andrea'}</strong> enviará este PDF como documento adjunto en el mismo chat.
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 text-xs px-3 py-1 rounded-full font-semibold border ${
            tieneDossier
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
              : 'bg-zinc-800 text-zinc-400 border-zinc-700'
          }`}
        >
          {tieneDossier ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              Dossier Activo
            </>
          ) : (
            'Sin PDF configurado'
          )}
        </span>
      </div>

      <div className="p-3.5 rounded-xl bg-zinc-950/70 border border-zinc-800/80 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] text-zinc-400 uppercase tracking-wider font-semibold">
            Documento en Servidor
          </p>
          <p className="text-xs font-semibold text-zinc-200 truncate mt-0.5">
            {tieneDossier ? dossierNombre : 'Sube tu Carta Presentación o Portafolio B2B (.pdf, máx. 3.2 MB)'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            onChange={handleSelectPdf}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading || removing}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-black font-bold text-xs transition"
          >
            {uploading ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                Subiendo PDF...
              </>
            ) : (
              <>
                <Upload className="w-3.5 h-3.5" />
                {tieneDossier ? 'Reemplazar PDF' : 'Subir Dossier PDF'}
              </>
            )}
          </button>

          {tieneDossier && (
            <button
              type="button"
              disabled={uploading || removing}
              onClick={handleEliminarDossier}
              title="Eliminar Dossier PDF"
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-red-950/50 hover:bg-red-900/60 disabled:opacity-50 text-red-300 border border-red-800/50 text-xs font-semibold transition"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl text-xs font-medium border flex items-start gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-950/50 border-emerald-700/60 text-emerald-200'
              : 'bg-red-950/50 border-red-700/60 text-red-200'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}
    </div>
  );
}
