import { useCallback, useEffect, useRef, useState } from 'react'
import { FFmpeg } from '@ffmpeg/ffmpeg'
import { fetchFile, toBlobURL } from '@ffmpeg/util'
import { Activity, ArrowDownToLine, Check, ChevronDown, Clapperboard, FileVideo, Film, FolderUp, Gauge, HardDrive, LoaderCircle, Maximize2, Pause, Play, Scissors, Settings2, Sparkles, Trash2, Volume2, X } from 'lucide-react'

const fmt = (s) => {
  if (!Number.isFinite(s)) return '00:00'
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = Math.floor(s % 60)
  return h ? [h,m,sec].map(v=>String(v).padStart(2,'0')).join(':') : [m,sec].map(v=>String(v).padStart(2,'0')).join(':')
}
const sizeFmt = (n) => n < 1024*1024 ? (n/1024).toFixed(0)+' KB' : (n/1024/1024).toFixed(1)+' MB'

export default function App() {
  const [file,setFile] = useState(null), [url,setUrl] = useState(''), [duration,setDuration] = useState(0)
  const [start,setStart] = useState(0), [end,setEnd] = useState(0), [current,setCurrent] = useState(0)
  const [playing,setPlaying] = useState(false), [busy,setBusy] = useState(false), [progress,setProgress] = useState(0)
  const [status,setStatus] = useState('Pronto para editar'), [mode,setMode] = useState('cut')
  const [quality,setQuality] = useState('balanced'), [output,setOutput] = useState(null), [drag,setDrag] = useState(false)
  const videoRef = useRef(null), inputRef = useRef(null), ffmpegRef = useRef(null), [engineReady,setEngineReady] = useState(false)

  useEffect(()=>{ return ()=>{ if(url) URL.revokeObjectURL(url); if(output?.url) URL.revokeObjectURL(output.url) } },[url,output])
  const loadFile = (f) => {
    if (!f) return
    if (!['video/mp4','video/x-m4v'].includes(f.type) && !f.name.toLowerCase().endsWith('.mp4')) { setStatus('Formato não suportado. Selecione um arquivo MP4.'); return }
    if (url) URL.revokeObjectURL(url)
    if (output?.url) URL.revokeObjectURL(output.url)
    setOutput(null); setFile(f); setUrl(URL.createObjectURL(f)); setDuration(0); setStart(0); setEnd(0); setCurrent(0); setStatus('Vídeo carregado')
  }
  const onMeta = () => { const d=videoRef.current?.duration || 0; setDuration(d); setEnd(d) }
  const seek = (v) => { const n=Math.max(0,Math.min(duration,Number(v))); setCurrent(n); if(videoRef.current) videoRef.current.currentTime=n }
  const ensureEngine = async () => {
    if(ffmpegRef.current?.loaded) return ffmpegRef.current
    setStatus('Preparando mecanismo de edição…')
    const ffmpeg = new FFmpeg()
    ffmpeg.on('progress',({progress:p})=>setProgress(Math.max(0,Math.min(100,Math.round(p*100)))))
    const base='https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd'
    await ffmpeg.load({ coreURL: await toBlobURL(base+'/ffmpeg-core.js','text/javascript'), wasmURL: await toBlobURL(base+'/ffmpeg-core.wasm','application/wasm') })
    ffmpegRef.current=ffmpeg; setEngineReady(true); return ffmpeg
  }
  const exportVideo = async () => {
    if (!file || busy) return
    if (mode === 'cut' && (end <= start || end - start < 0.1)) {
      setStatus('Defina um intervalo válido para o corte.')
      return
    }
    if (!duration || !Number.isFinite(duration)) {
      setStatus('Aguarde o carregamento das informações do vídeo.')
      return
    }

    setBusy(true)
    setProgress(0)
    setStatus('Inicializando processamento…')
    const input = 'source.mp4'
    const outputName = 'saras-cut-export.mp4'
    let ff
    try {
      ff = await ensureEngine()
      for (const name of [input, outputName]) {
        try { await ff.deleteFile(name) } catch { /* arquivo ainda não existe */ }
      }
      await ff.writeFile(input, await fetchFile(file))
      const common = ['-map', '0:v:0', '-map', '0:a:0?', '-pix_fmt', 'yuv420p', '-movflags', '+faststart']
      const args = mode === 'cut'
        ? ['-ss', String(start), '-i', input, '-t', String(end - start), ...common, '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '20', '-c:a', 'aac', '-b:a', '160k', outputName]
        : ['-i', input, ...common, '-c:v', 'libx264', '-preset', 'medium', '-crf', quality === 'small' ? '28' : quality === 'high' ? '23' : '26', '-c:a', 'aac', '-b:a', quality === 'small' ? '96k' : '128k', outputName]

      setStatus(mode === 'cut' ? 'Cortando e exportando MP4…' : 'Comprimindo vídeo…')
      const exitCode = await ff.exec(args)
      if (exitCode !== 0) throw new Error('FFmpeg encerrou com código ' + exitCode)

      const data = await ff.readFile(outputName)
      if (!data?.byteLength) throw new Error('O arquivo exportado ficou vazio')
      const blob = new Blob([data], { type: 'video/mp4' })
      const resultUrl = URL.createObjectURL(blob)
      setOutput({ url: resultUrl, size: blob.size, name: file.name.replace(/\\.mp4$/i, '') + (mode === 'cut' ? '_cortado' : '_comprimido') + '.mp4' })
      setProgress(100)
      setStatus('Exportação concluída')
    } catch (e) {
      console.error('SARAS CUT export error:', e)
      setStatus('Falha ao processar. Verifique o vídeo ou tente um arquivo menor.')
    } finally {
      if (ff) {
        for (const name of [input, outputName]) {
          try { await ff.deleteFile(name) } catch { /* limpeza best-effort */ }
        }
      }
      setBusy(false)
    }
  }
  const download = () => { if(!output)return; const a=document.createElement('a');a.href=output.url;a.download=output.name;a.click() }
  const chooseMode = (m) => {setMode(m);setStatus(m==='cut'?'Selecione o trecho que deseja manter':'Ajuste a compressão e exporte')}
  const pct = duration ? (current/duration)*100 : 0

  return <main className="app-shell">
    <header className="topbar glass">
      <div className="brand"><div className="brand-mark"><Scissors size={21}/></div><div><div className="brand-name">SARAS <span>CUT</span></div><div className="brand-sub">VIDEO WORKSPACE</div></div></div>
      <div className="top-center"><span className="status-dot"/>{status}</div>
      <div className="top-actions"><span className="local-tag"><HardDrive size={13}/> PROCESSAMENTO LOCAL</span><button className="icon-btn" title="Configurações"><Settings2 size={18}/></button></div>
    </header>

    <section className="workspace">
      <aside className="sidebar glass">
        <div className="side-label">PROJETO</div>
        <button className="side-item active"><Film size={17}/> Editor <span className="side-count">01</span></button>
        <div className="side-divider"/>
        <div className="side-label">FERRAMENTAS</div>
        <button onClick={()=>chooseMode('cut')} className={'side-item '+(mode==='cut'?'selected':'')}><Scissors size={17}/> Cortar vídeo</button>
        <button onClick={()=>chooseMode('compress')} className={'side-item '+(mode==='compress'?'selected':'')}><Gauge size={17}/> Comprimir</button>
        <div className="sidebar-bottom"><div className="privacy-icon"><Activity size={16}/></div><div><b>Seus arquivos ficam privados</b><small>O processamento acontece no seu dispositivo.</small></div></div>
      </aside>

      <div className="main-area">
        <div className="page-heading"><div><div className="eyebrow">ESTÚDIO DE EDIÇÃO <span> / </span> NOVO PROJETO</div><h1>Seu vídeo, <em>do seu jeito.</em></h1><p>Edite, recorte e otimize seus arquivos MP4 em um só lugar.</p></div><div className="heading-chip"><Sparkles size={15}/> EDIÇÃO SIMPLIFICADA</div></div>

        {!file ? <div className={'upload-zone glass '+(drag?'dragging':'')} onDragOver={e=>{e.preventDefault();setDrag(true)}} onDragLeave={()=>setDrag(false)} onDrop={e=>{e.preventDefault();setDrag(false);loadFile(e.dataTransfer.files?.[0])}}>
          <input ref={inputRef} type="file" accept="video/mp4,.mp4" hidden onChange={e=>{loadFile(e.target.files?.[0]);e.target.value=''}}/>
          <div className="upload-art"><div className="upload-ring"><FolderUp size={32}/></div><span className="art-spark s1">✦</span><span className="art-spark s2">✧</span></div>
          <h2>Comece importando seu vídeo</h2><p>Arraste seu arquivo MP4 para cá ou selecione no computador.</p>
          <button className="primary-btn" onClick={()=>inputRef.current?.click()}><FolderUp size={17}/> Selecionar vídeo</button>
          <div className="upload-foot"><span><Check size={13}/> MP4</span><span><Check size={13}/> Processamento local</span><span><Check size={13}/> Sem cadastro</span></div>
        </div> : <>
          <div className="editor-grid">
            <section className="preview-card glass">
              <div className="panel-head"><div><span className="panel-kicker">MONITOR DE VÍDEO</span><h3>Pré-visualização</h3></div><button className="subtle-btn" onClick={()=>{setFile(null);setUrl('');setOutput(null)}}><X size={15}/> Fechar vídeo</button></div>
              <div className="video-stage">
                <video ref={videoRef} src={url} onLoadedMetadata={onMeta} onTimeUpdate={()=>setCurrent(videoRef.current?.currentTime||0)} onPlay={()=>setPlaying(true)} onPause={()=>setPlaying(false)} onEnded={()=>setPlaying(false)} />
                <button className="play-overlay" onClick={()=>videoRef.current?.paused?videoRef.current.play():videoRef.current.pause()}>{playing?<Pause size={24}/>:<Play size={24} fill="currentColor"/>}</button>
                <div className="video-time">{fmt(current)} <span>/</span> {fmt(duration)}</div>
              </div>
              <div className="transport"><button className="transport-play" onClick={()=>videoRef.current?.paused?videoRef.current.play():videoRef.current.pause()}>{playing?<Pause size={17}/>:<Play size={17} fill="currentColor"/>}</button><span className="timecode">{fmt(current)}</span><input aria-label="Posição do vídeo" type="range" min="0" max={duration||1} step="0.01" value={current} onChange={e=>seek(e.target.value)} style={{'--range':pct+'%'}}/><span className="timecode muted">{fmt(duration)}</span><Volume2 size={17} className="muted-icon"/></div>
            </section>
            <section className="tool-card glass">
              <div className="panel-head"><div><span className="panel-kicker">FERRAMENTAS</span><h3>{mode==='cut'?'Cortar vídeo':'Comprimir vídeo'}</h3></div><div className="tool-icon">{mode==='cut'?<Scissors size={18}/>:<Gauge size={18}/>}</div></div>
              <div className="mode-tabs"><button className={mode==='cut'?'on':''} onClick={()=>chooseMode('cut')}><Scissors size={15}/> Corte</button><button className={mode==='compress'?'on':''} onClick={()=>chooseMode('compress')}><Gauge size={15}/> Compressão</button></div>
              {mode==='cut'?<div className="tool-content"><p className="tool-description">Defina o ponto inicial e final. O trecho selecionado será exportado em um novo MP4.</p><label className="field-label">INÍCIO DO CORTE <b>{fmt(start)}</b></label><input className="full-range" type="range" min="0" max={duration||1} step=".1" value={start} onChange={e=>{const n=Number(e.target.value);setStart(Math.min(n,end-.1));}}/><label className="field-label second">FIM DO CORTE <b>{fmt(end)}</b></label><input className="full-range" type="range" min="0" max={duration||1} step=".1" value={end} onChange={e=>setEnd(Math.max(Number(e.target.value),start+.1))}/><div className="selection-summary"><span>Trecho selecionado</span><strong>{fmt(Math.max(0,end-start))}</strong></div></div>:<div className="tool-content"><p className="tool-description">Reduza o tamanho do arquivo com codificação H.264. Maior compressão pode reduzir detalhes da imagem.</p><label className="field-label">PERFIL DE COMPRESSÃO</label><div className="quality-options"><button className={quality==='high'?'chosen':''} onClick={()=>setQuality('high')}><b>Alta qualidade</b><small>CRF 23 · arquivo maior</small></button><button className={quality==='balanced'?'chosen':''} onClick={()=>setQuality('balanced')}><b>Equilibrado</b><small>CRF 26 · recomendado</small></button><button className={quality==='small'?'chosen':''} onClick={()=>setQuality('small')}><b>Arquivo menor</b><small>CRF 28 · mais compressão</small></button></div></div>}
              <div className="tool-footer"><div className="file-meta"><FileVideo size={16}/><div><b>{file.name}</b><small>{sizeFmt(file.size)} · MP4</small></div></div><button className="change-file" onClick={()=>inputRef.current?.click()}>Trocar</button><input ref={inputRef} type="file" accept="video/mp4,.mp4" hidden onChange={e=>{loadFile(e.target.files?.[0]);e.target.value=''}}/></div>
              <button className="export-btn" disabled={busy} onClick={exportVideo}>{busy?<><LoaderCircle className="spin" size={17}/> Processando…</>:<><ArrowDownToLine size={17}/> {mode==='cut'?'Exportar corte':'Comprimir e exportar'}</>}</button>
              {busy&&<div className="progress-wrap"><div className="progress-track"><div style={{width:progress+'%'}}/></div><span>{progress}%</span></div>}
              {output&&<div className="result-box"><div className="result-check"><Check size={16}/></div><div className="result-info"><b>Arquivo pronto</b><small>{output.name} · {sizeFmt(output.size)}</small></div><button onClick={download} className="download-btn"><ArrowDownToLine size={16}/> Baixar</button></div>}
            </section>
          </div>
          <section className="timeline-card glass">
            <div className="timeline-head"><div><span className="panel-kicker">LINHA DO TEMPO</span><h3>Faixa de edição</h3></div><div className="timeline-duration">{fmt(duration)} total</div></div>
            <div className="timeline-ruler"><span>00:00</span><span>{fmt(duration*.25)}</span><span>{fmt(duration*.5)}</span><span>{fmt(duration*.75)}</span><span>{fmt(duration)}</span></div>
            <div className="timeline-track"><div className="clip-block"><div className="clip-fill" style={{left:duration?start/duration*100+'%':'0',right:duration?(1-end/duration)*100+'%':'0'}}/><div className="playhead" style={{left:pct+'%'}}/><div className="clip-caption"><Film size={14}/>{file.name}</div></div></div>
            <div className="timeline-controls"><span><span className="legend-dot"/> {mode==='cut'?'Trecho selecionado':'Vídeo original'}</span><span>{fmt(start)} — {fmt(end)}</span><button onClick={()=>{setStart(0);setEnd(duration);seek(0)}}><Maximize2 size={13}/> Redefinir seleção</button></div>
          </section>
        </>}
        <footer className="footer"><span>© 2026 SARAS CUT</span><span>FEITO PARA CRIAR <i>•</i> PRIVACIDADE EM PRIMEIRO LUGAR</span></footer>
      </div>
    </section>
  </main>
}