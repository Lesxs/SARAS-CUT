import { useEffect, useRef, useState } from 'react'
import { FFmpeg } from '@ffmpeg/ffmpeg'
import { toBlobURL } from '@ffmpeg/util'
import ExtraTools from './ExtraTools.jsx'
import { Activity, ArrowDownToLine, Check, ChevronRight, FileVideo, Film, FolderOpen, Gauge, HardDrive, LoaderCircle, Maximize2, Pause, Play, Scissors, Settings2, Volume2, X, Zap } from 'lucide-react'

const formatTime = (value) => {
  if (!Number.isFinite(value) || value < 0) return '00:00'
  const total = Math.floor(value)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  return hours ? [hours, minutes, seconds].map((part) => String(part).padStart(2, '0')).join(':') : [minutes, seconds].map((part) => String(part).padStart(2, '0')).join(':')
}
const formatSize = (bytes) => bytes < 1024 * 1024 ? (bytes / 1024).toFixed(0) + ' KB' : (bytes / 1024 / 1024).toFixed(1) + ' MB'
const cleanName = (name) => name.replace(/\.mp4$/i, '').replace(/[\\/:*?"<>|]/g, '_')

export default function App() {
  const [file, setFile] = useState(null)
  const [videoUrl, setVideoUrl] = useState('')
  const [duration, setDuration] = useState(0)
  const [start, setStart] = useState(0)
  const [end, setEnd] = useState(0)
  const [current, setCurrent] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const [status, setStatus] = useState('Nenhum vídeo aberto')
  const [mode, setMode] = useState('cut')
  const [quality, setQuality] = useState('balanced')
  const [output, setOutput] = useState(null)
  const [dragging, setDragging] = useState(false)
  const [metadataError, setMetadataError] = useState('')
  const [activeTool, setActiveTool] = useState(null)
  const videoRef = useRef(null)
  const inputRef = useRef(null)
  const ffmpegRef = useRef(null)
  const loadingRef = useRef(null)
  const timelineDragRef = useRef(null)

  useEffect(() => () => {
    if (videoUrl) URL.revokeObjectURL(videoUrl)
  }, [videoUrl])
  useEffect(() => () => {
    if (output?.url) URL.revokeObjectURL(output.url)
  }, [output])

  const loadFile = (candidate) => {
    if (!candidate) return
    const isMp4 = candidate.type === 'video/mp4' || candidate.name.toLowerCase().endsWith('.mp4')
    if (!isMp4 || !candidate.size) {
      setStatus(!candidate.size ? 'O arquivo está vazio.' : 'Formato não suportado. Escolha um MP4.')
      return
    }
    if (videoRef.current) videoRef.current.pause()
    const nextUrl = URL.createObjectURL(candidate)
    setFile(candidate)
    setVideoUrl(nextUrl)
    setDuration(0)
    setStart(0)
    setEnd(0)
    setCurrent(0)
    setPlaying(false)
    setMetadataError('')
    setOutput(null)
    setProgress(0)
    setStatus('Lendo informações do vídeo')
  }

  const handleMetadata = () => {
    const video = videoRef.current
    const value = video?.duration
    if (!Number.isFinite(value) || value <= 0) {
      setMetadataError('Não foi possível identificar a duração deste MP4.')
      setStatus('Falha ao ler o vídeo')
      return
    }
    setDuration(value)
    setEnd(value)
    setMetadataError('')
    setStatus('Vídeo pronto')
  }

  const handleVideoError = () => {
    setMetadataError('O navegador não conseguiu abrir este arquivo. Verifique se o MP4 está íntegro e usa um codec compatível.')
    setStatus('Não foi possível abrir a mídia')
  }

  const seek = (value) => {
    const next = Math.max(0, Math.min(duration, Number(value) || 0))
    setCurrent(next)
    if (videoRef.current) videoRef.current.currentTime = next
  }

  const ensureEngine = async () => {
    if (ffmpegRef.current?.loaded) return ffmpegRef.current
    if (loadingRef.current) return loadingRef.current
    loadingRef.current = (async () => {
      setStatus('Preparando o mecanismo de vídeo')
      const mirrors = [
        'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/esm',
        'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm',
      ]
      let lastError
      for (const base of mirrors) {
        const engine = new FFmpeg()
        try {
          const [coreURL, wasmURL] = await Promise.all([
            toBlobURL(base + '/ffmpeg-core.js', 'text/javascript'),
            toBlobURL(base + '/ffmpeg-core.wasm', 'application/wasm'),
          ])
          await engine.load({ coreURL, wasmURL })
          engine.on('progress', ({ progress: value }) => setProgress(Math.max(0, Math.min(99, Math.round(value * 100)))))
          ffmpegRef.current = engine
          return engine
        } catch (error) {
          lastError = error
          try { engine.terminate() } catch { /* engine incompleto */ }
        }
      }
      throw new Error('Não foi possível baixar o mecanismo de edição. Verifique sua conexão e tente novamente. ' + (lastError?.message || ''))
    })()
    try {
      return await loadingRef.current
    } finally {
      loadingRef.current = null
    }
  }

  const exportVideo = async () => {
    if (!file || busy) return
    if (!duration || !Number.isFinite(duration)) {
      setStatus('Aguarde o carregamento completo do vídeo.')
      return
    }
    if (mode === 'cut' && (start < 0 || end > duration || end - start < 0.1)) {
      setStatus('Selecione um intervalo válido de pelo menos 0,1 segundo.')
      return
    }

    setBusy(true)
    setProgress(0)
    setOutput(null)
    const inputName = '/saras-input/saras-source.mp4'
    const inputDir = '/saras-input'
    const outputName = 'saras-result.mp4'
    let engine
    let inputMounted = false
    try {
      engine = await ensureEngine()
      try { await engine.deleteFile(outputName) } catch { /* arquivo ainda não existe */ }
      try { await engine.deleteDir(inputDir) } catch { /* diretório ainda não existe */ }

      setStatus(file.size >= 150 * 1024 * 1024 ? 'Preparando leitura direta do arquivo grande' : 'Preparando arquivo de origem')
      await engine.createDir(inputDir)
      const mountedFile = new File([file], 'saras-source.mp4', { type: file.type || 'video/mp4' })
      const mounted = await engine.mount('WORKERFS', { files: [mountedFile] }, inputDir)
      if (!mounted) throw new Error('O mecanismo atual não oferece leitura direta de arquivos grandes. Atualize a página e tente novamente.')
      inputMounted = true

      const mapping = ['-map', '0:v:0', '-map', '0:a:0?']
      const commonOutput = [...mapping, '-pix_fmt', 'yuv420p', '-movflags', '+faststart']
      const args = mode === 'cut'
        ? ['-i', inputName, '-ss', String(start), '-t', String(end - start), ...commonOutput, '-c:v', 'libx264', '-preset', 'ultrafast', '-threads', '2', '-crf', '20', '-c:a', 'aac', '-b:a', '160k', '-avoid_negative_ts', 'make_zero', '-f', 'mp4', '-y', outputName]
        : ['-i', inputName, ...commonOutput, '-c:v', 'libx264', '-preset', 'veryfast', '-threads', '2', '-crf', quality === 'small' ? '28' : quality === 'high' ? '23' : '26', '-c:a', 'aac', '-b:a', quality === 'small' ? '96k' : '128k', '-max_muxing_queue_size', '1024', '-y', outputName]

      setStatus(mode === 'cut' ? 'Renderizando o trecho selecionado' : 'Comprimindo vídeo em leitura direta')
      const exitCode = await engine.exec(args)
      if (exitCode !== 0) throw new Error('O codificador encerrou com código ' + exitCode + '.')
      const data = await engine.readFile(outputName)
      if (!data?.byteLength) throw new Error('O arquivo final foi gerado vazio.')
      const blob = new Blob([data.buffer], { type: 'video/mp4' })
      const resultUrl = URL.createObjectURL(blob)
      const suffix = mode === 'cut' ? '_cortado' : '_comprimido'
      const finishedFile = { url: resultUrl, size: blob.size, name: cleanName(file.name) + suffix + '.mp4' }
      setOutput(finishedFile)
      setProgress(100)
      setStatus(blob.size < file.size ? 'Exportação concluída · arquivo menor' : 'Exportação concluída · resultado não ficou menor')
    } catch (error) {
      console.error('SARAS CUT:', error)
      const message = String(error?.message || error || '')
      if (/memory|allocation|out of bounds|abort\(\)/i.test(message)) {
        setStatus('O navegador ficou sem memória durante a exportação. Feche outras abas e tente novamente; o arquivo original não foi alterado.')
      } else {
        setStatus(message || 'Falha ao processar o vídeo. Tente novamente.')
      }
    } finally {
      if (engine) {
        if (inputMounted) {
          try { await engine.unmount(inputDir) } catch { /* limpeza best-effort */ }
        }
        try { await engine.deleteFile(outputName) } catch { /* limpeza best-effort */ }
        try { await engine.deleteDir(inputDir) } catch { /* limpeza best-effort */ }
      }
      setBusy(false)
    }
  }

  const changeMode = (nextMode) => {
    setMode(nextMode)
    setStatus(nextMode === 'cut' ? 'Defina o trecho que deseja manter' : 'Escolha o perfil de compressão')
    setOutput(null)
  }

  const progressPosition = duration ? current / duration * 100 : 0
  const selectedDuration = Math.max(0, end - start)

  const timelineTimeFromPointer = (event) => {
    const track = event.currentTarget.getBoundingClientRect()
    if (!track.width || !duration) return 0
    return Math.max(0, Math.min(duration, ((event.clientX - track.left) / track.width) * duration))
  }
  const handleTimelinePointerDown = (event) => {
    if (mode !== 'cut' || !duration) return
    const handle = event.target.closest('[data-trim-handle]')?.dataset.trimHandle
    timelineDragRef.current = handle || 'playhead'
    event.currentTarget.setPointerCapture?.(event.pointerId)
    const value = timelineTimeFromPointer(event)
    if (handle === 'start') setStart(Math.min(value, Math.max(0, end - 0.1)))
    else if (handle === 'end') setEnd(Math.max(value, Math.min(duration, start + 0.1)))
    else seek(value)
  }
  const handleTimelinePointerMove = (event) => {
    if (!timelineDragRef.current) return
    const value = timelineTimeFromPointer(event)
    if (timelineDragRef.current === 'start') setStart(Math.min(value, Math.max(0, end - 0.1)))
    else if (timelineDragRef.current === 'end') setEnd(Math.max(value, Math.min(duration, start + 0.1)))
    else seek(value)
  }
  const stopTimelineDrag = () => { timelineDragRef.current = null }

  return (
    <main className="app-shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />
      <header className="topbar">
        <a className="brand" href="#" aria-label="SARAS CUT início">
          <span className="brand-symbol" aria-hidden="true"><svg viewBox="0 0 40 40" role="img"><path d="M7 13V7h10M23 7h10v10M33 27v6H23M17 33H7V23" /><path d="M12 26 27 11M14 14h5M26 26h-5" /></svg></span>
          <span className="brand-copy"><strong>SARAS<span className="brand-cut">CUT</span></strong><small>VIDEO WORKSHOP</small></span>
        </a>
        <div className="session-status"><span className="live-indicator" />{status}</div>
        <div className="top-actions"><span className="local-tag"><HardDrive size={14} /> PROCESSAMENTO LOCAL</span><button className="header-icon" aria-label="Informações do projeto" title="Processamento local"><Activity size={17} /></button></div>
      </header>

      <div className="workspace">
        <aside className="rail">
          <div className="rail-label">PROJETO</div>
          <button className="rail-item active"><Film size={17} /><span>Editor</span><i>01</i></button>
          <div className="rail-rule" />
          <div className="rail-label">FERRAMENTAS</div>
          <button onClick={() => changeMode('cut')} className={'rail-item ' + (mode === 'cut' ? 'current' : '')}><Scissors size={17} /><span>Cortar</span></button>
          <button onClick={() => changeMode('compress')} className={'rail-item ' + (mode === 'compress' ? 'current' : '')}><Gauge size={17} /><span>Comprimir</span></button>
          <button onClick={() => setActiveTool('image')} className={'rail-item ' + (activeTool === 'image' ? 'current' : '')}><FileVideo size={17} /><span>Comprimir imagem</span></button>
          <button onClick={() => setActiveTool('merge')} className={'rail-item ' + (activeTool === 'merge' ? 'current' : '')}><Film size={17} /><span>Unir vídeos</span></button>
          <div className="rail-bottom"><div className="privacy-mark"><Zap size={15} /></div><div><b>No seu dispositivo</b><small>O vídeo é processado no navegador.</small></div></div>
        </aside>

        <section className="studio">
          <div className="studio-heading">
            <div><div className="breadcrumb">SARAS CUT <ChevronRight size={12} /> WORKSPACE <ChevronRight size={12} /> <span>{file ? 'EM EDIÇÃO' : 'NOVO PROJETO'}</span></div><h1>Edição de vídeo, <i>sem excessos.</i></h1><p>Corte e comprima seus vídeos com processamento local.</p></div>
            <div className="project-index"><span>PROJECT</span><b>SC—001</b></div>
          </div>

          <section className="quick-tools" aria-label="Ferramentas adicionais">
            <div className="quick-tools-heading">
              <span className="section-index">FERRAMENTAS ADICIONAIS</span>
              <span>UTILITÁRIOS</span>
            </div>
            <div className="quick-tools-grid">
              <button type="button" className="quick-tool-card" onClick={() => setActiveTool('image')}>
                <span className="quick-tool-icon"><FileVideo size={19} /></span>
                <span className="quick-tool-copy"><strong>Comprimir imagem</strong><small>Reduza o tamanho de JPG, PNG e WebP.</small></span>
                <ChevronRight className="quick-tool-arrow" size={17} />
              </button>
              <button type="button" className="quick-tool-card" onClick={() => setActiveTool('merge')}>
                <span className="quick-tool-icon"><Film size={19} /></span>
                <span className="quick-tool-copy"><strong>Unir vídeos</strong><small>Combine vários arquivos MP4 em um só.</small></span>
                <ChevronRight className="quick-tool-arrow" size={17} />
              </button>
            </div>
          </section>

          {!file ? (
            <div className={'import-panel ' + (dragging ? 'is-dragging' : '')} onDragOver={(event) => { event.preventDefault(); setDragging(true) }} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false) }} onDrop={(event) => { event.preventDefault(); setDragging(false); loadFile(event.dataTransfer.files?.[0]) }}>
              <div className="import-grid" />
              <div className="import-content"><div className="import-icon"><FolderOpen size={28} strokeWidth={1.5} /><span /></div><div className="micro-label">ABRIR ARQUIVO / MP4</div><h2>Abra um vídeo para começar.</h2><p>Solte seu arquivo MP4 aqui ou selecione no computador.</p><button className="primary-button" onClick={() => inputRef.current?.click()}><FolderOpen size={16} /> Selecionar arquivo <ChevronRight size={15} /></button><div className="import-specs"><span>ARQUIVO MP4</span><b>•</b><span>PROCESSAMENTO LOCAL</span><b>•</b><span>SEM ENVIO</span></div></div>
              <div className="import-corner corner-tl" /><div className="import-corner corner-br" />
            </div>
          ) : (
            <>
              {metadataError && <div className="notice-error">{metadataError}</div>}
              <div className="editor-layout">
                <section className="monitor-panel panel">
                  <div className="panel-heading"><div><span className="section-index">01 / MONITOR</span><h2>Pré-visualização</h2></div><button className="text-button" onClick={() => { if (videoRef.current) videoRef.current.pause(); setFile(null); setVideoUrl(''); setDuration(0); setOutput(null); setStatus('Nenhum vídeo aberto') }}><X size={14} /> Remover mídia</button></div>
                  <div className="monitor-frame">
                    <div className="monitor-topline"><span>VÍDEO ORIGINAL</span><span>MP4 · {duration ? formatTime(duration) : 'READING'}</span></div>
                    <video ref={videoRef} src={videoUrl} onLoadedMetadata={handleMetadata} onError={handleVideoError} onTimeUpdate={() => setCurrent(videoRef.current?.currentTime || 0)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />
                    <button className="monitor-play" aria-label={playing ? 'Pausar' : 'Reproduzir'} onClick={() => videoRef.current?.paused ? videoRef.current.play() : videoRef.current.pause()}>{playing ? <Pause size={22} /> : <Play size={22} fill="currentColor" />}</button>
                    <div className="monitor-time">{formatTime(current)} <span>/</span> {formatTime(duration)}</div>
                    <div className="monitor-crosshair" />
                  </div>
                  <div className="transport-bar"><button className="transport-play" aria-label={playing ? 'Pausar vídeo' : 'Reproduzir vídeo'} onClick={() => videoRef.current?.paused ? videoRef.current.play() : videoRef.current.pause()}>{playing ? <Pause size={15} /> : <Play size={15} fill="currentColor" />}</button><span className="time-readout">{formatTime(current)}</span><input aria-label="Posição de reprodução" type="range" min="0" max={duration || 1} step="0.01" value={current} onChange={(event) => seek(event.target.value)} style={{ '--played': progressPosition + '%' }} /><span className="time-readout dim">{formatTime(duration)}</span><Volume2 size={16} className="volume-icon" /></div>
                </section>

                <section className="inspector-panel panel">
                  <div className="panel-heading"><div><span className="section-index">02 / INSPECTOR</span><h2>Exportação</h2></div><Settings2 size={17} className="heading-utility" /></div>
                  <div className="mode-switch"><button className={mode === 'cut' ? 'selected' : ''} onClick={() => changeMode('cut')}><Scissors size={14} /> Trim</button><button className={mode === 'compress' ? 'selected' : ''} onClick={() => changeMode('compress')}><Gauge size={14} /> Compress</button></div>
                  {mode === 'cut' ? (
                    <div className="inspector-content"><p className="helper-copy">Marque o ponto de entrada e saída do trecho que será renderizado.</p><div className="control-heading"><label htmlFor="start-range">INÍCIO</label><output>{formatTime(start)}</output></div><input id="start-range" className="precision-range" type="range" min="0" max={duration || 1} step="0.01" value={start} onChange={(event) => setStart(Math.min(Number(event.target.value), Math.max(0, end - 0.1)))} /><div className="control-heading second"><label htmlFor="end-range">FIM</label><output>{formatTime(end)}</output></div><input id="end-range" className="precision-range" type="range" min="0" max={duration || 1} step="0.01" value={end} onChange={(event) => setEnd(Math.max(Math.min(duration, Number(event.target.value)), Math.min(duration, start + 0.1)))} /><div className="duration-readout"><span>DURAÇÃO DO TRECHO</span><b>{formatTime(selectedDuration)}</b></div></div>
                  ) : (
                    <div className="inspector-content"><p className="helper-copy">Escolha o equilíbrio entre qualidade visual e tamanho final do arquivo.</p><div className="control-heading"><label>PERFIL DE COMPRESSÃO</label><output>H.264</output></div><div className="profile-list"><button className={quality === 'high' ? 'chosen' : ''} onClick={() => setQuality('high')}><span className="profile-radio" /><span><b>Quality</b><small>CRF 23 · Mais detalhes</small></span><em>01</em></button><button className={quality === 'balanced' ? 'chosen' : ''} onClick={() => setQuality('balanced')}><span className="profile-radio" /><span><b>Balanced</b><small>CRF 26 · Uso geral</small></span><em>02</em></button><button className={quality === 'small' ? 'chosen' : ''} onClick={() => setQuality('small')}><span className="profile-radio" /><span><b>Compact</b><small>CRF 28 · Arquivo menor</small></span><em>03</em></button></div></div>
                  )}
                  <div className="source-file"><FileVideo size={17} /><div><b>{file.name}</b><small>{formatSize(file.size)} <span>•</span> MP4 SOURCE</small></div><button onClick={() => inputRef.current?.click()} title="Trocar arquivo" aria-label="Trocar arquivo"><FolderOpen size={15} /></button></div>
                  <button className="render-button" disabled={busy || !!metadataError || !duration} onClick={exportVideo}>{busy ? <><LoaderCircle size={16} className="spin" /> PROCESSANDO…</> : <><Zap size={16} /> {mode === 'cut' ? 'Exportar corte' : 'Exportar vídeo comprimido'} <ArrowDownToLine size={15} /></>}</button>
                  {busy && <div className="render-progress"><div className="progress-line"><span style={{ width: progress + '%' }} /></div><b>{progress}%</b></div>}
                  {output && <div className="export-result"><span className="result-icon"><Check size={15} /></span><div><b>MP4 exportado</b><small>{output.name} · {formatSize(output.size)}</small></div><a className="download-result" href={output.url} download={output.name} aria-label="Baixar arquivo MP4"><ArrowDownToLine size={15} /> Baixar MP4</a></div>}
                </section>
              </div>

              <section className="timeline-panel panel">
                <div className="panel-heading"><div><span className="section-index">03 / SEQUENCE</span><h2>Linha do tempo</h2></div><div className="timeline-tools"><span>{formatTime(duration)} TOTAL</span><button onClick={() => { setStart(0); setEnd(duration); seek(0) }}><Maximize2 size={13} /> Restaurar seleção</button></div></div>
                <div className="ruler"><span>00:00</span><span>{formatTime(duration * .25)}</span><span>{formatTime(duration * .5)}</span><span>{formatTime(duration * .75)}</span><span>{formatTime(duration)}</span></div>
                <div className={'sequence-track ' + (mode === 'cut' ? 'is-editable' : '')}><div className="sequence-clip" onPointerDown={handleTimelinePointerDown} onPointerMove={handleTimelinePointerMove} onPointerUp={stopTimelineDrag} onPointerCancel={stopTimelineDrag} onLostPointerCapture={stopTimelineDrag} role="slider" aria-label="Linha do tempo: arraste o início, fim ou cursor de reprodução" aria-valuemin={0} aria-valuemax={duration || 0} aria-valuenow={current} tabIndex={0}><div className="unselected-range" style={{ left: duration ? start / duration * 100 + '%' : '0%', right: duration ? (1 - end / duration) * 100 + '%' : '0%' }} /><div className="sequence-title"><Film size={13} />{file.name}</div><div className="sequence-playhead" style={{ left: progressPosition + '%' }} /><button type="button" className="in-handle" data-trim-handle="start" style={{ left: duration ? start / duration * 100 + '%' : '0%' }} aria-label="Arrastar início do corte" title="Arraste para definir o início" /><button type="button" className="out-handle" data-trim-handle="end" style={{ left: duration ? end / duration * 100 + '%' : '100%' }} aria-label="Arrastar fim do corte" title="Arraste para definir o fim" /></div></div>
                <div className="timeline-footer"><span><i /> TRECHO SELECIONADO</span><b>{formatTime(start)} — {formatTime(end)}</b><span className="timeline-hint">ARRASTE AS EXTREMIDADES PARA DEFINIR O CORTE</span></div>
              </section>
            </>
          )}
          <footer className="studio-footer"><span>© SARAS CUT / 2026</span><span>SEUS VÍDEOS FICAM NO SEU DISPOSITIVO</span></footer>
        </section>
      </div>
      <input ref={inputRef} className="visually-hidden" type="file" accept="video/mp4,.mp4" onChange={(event) => { loadFile(event.target.files?.[0]); event.target.value = '' }} />
      <ExtraTools activeTool={activeTool} onClose={() => setActiveTool(null)} />
    </main>
  )
}
