import { useEffect, useRef, useState } from 'react'
import { FFmpeg } from '@ffmpeg/ffmpeg'
import { toBlobURL } from '@ffmpeg/util'
import { ArrowDownToLine, FileImage, Files, FolderOpen, LoaderCircle, Plus, Trash2, X } from 'lucide-react'

const sizeLabel = (n) => n < 1024 * 1024 ? (n / 1024).toFixed(0) + ' KB' : (n / 1024 / 1024).toFixed(1) + ' MB'
const safeName = (name) => name.replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]/g, '_')

function ImageCompressor({ onClose }) {
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState('')
  const [format, setFormat] = useState('image/webp')
  const [quality, setQuality] = useState(82)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)
  const [message, setMessage] = useState('Selecione uma imagem para começar.')
  const inputRef = useRef(null)

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])
  useEffect(() => () => { if (result?.url) URL.revokeObjectURL(result.url) }, [result])

  const choose = (next) => {
    if (!next) return
    if (!/^image\/(jpeg|png|webp)$/i.test(next.type)) { setMessage('Formato não suportado. Use JPG, PNG ou WebP.'); return }
    const url = URL.createObjectURL(next)
    setPreview(url); setFile(next); setResult(null); setMessage('Imagem pronta para comprimir.')
  }

  const compress = async () => {
    if (!file || busy) return
    setBusy(true); setMessage('Comprimindo imagem…'); setResult(null)
    try {
      const image = new Image()
      image.src = preview
      await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = () => reject(new Error('Não foi possível abrir a imagem.')) })
      const canvas = document.createElement('canvas')
      canvas.width = image.naturalWidth; canvas.height = image.naturalHeight
      const ctx = canvas.getContext('2d', { alpha: format !== 'image/jpeg' })
      if (!ctx) throw new Error('Seu navegador não conseguiu preparar a imagem.')
      if (format === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height) }
      ctx.drawImage(image, 0, 0)
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, format, quality / 100))
      if (!blob) throw new Error('Falha ao gerar a imagem comprimida.')
      const ext = format === 'image/jpeg' ? 'jpg' : format === 'image/png' ? 'png' : 'webp'
      setResult({ url: URL.createObjectURL(blob), size: blob.size, name: safeName(file.name) + '_comprimida.' + ext })
      setMessage(blob.size < file.size ? 'Compressão concluída · arquivo menor.' : 'Imagem exportada · este formato não reduziu o tamanho.')
    } catch (error) { setMessage(error.message || 'Não foi possível comprimir a imagem.') }
    finally { setBusy(false) }
  }

  return <div className="tool-overlay" role="dialog" aria-modal="true" aria-labelledby="image-tool-title">
    <section className="tool-window panel">
      <header className="tool-header"><div><span className="section-index">FERRAMENTA / 01</span><h2 id="image-tool-title">Compressão de imagem</h2></div><button className="header-icon" onClick={onClose} aria-label="Fechar"><X size={18}/></button></header>
      <p className="helper-copy">Reduza o tamanho de JPG, PNG e WebP sem enviar arquivos para um servidor.</p>
      <input ref={inputRef} className="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" onChange={e => { choose(e.target.files?.[0]); e.target.value = '' }}/>
      {!file ? <button className="tool-drop" onClick={() => inputRef.current?.click()}><FileImage size={30}/><b>Selecionar imagem</b><small>JPG, PNG ou WebP</small></button> : <div className="image-tool-grid">
        <div className="image-preview"><img src={preview} alt="Prévia da imagem original"/></div>
        <div className="tool-controls"><div className="source-file"><FileImage size={17}/><div><b>{file.name}</b><small>{sizeLabel(file.size)} · {file.type.split('/')[1].toUpperCase()}</small></div><button onClick={() => { setFile(null); setPreview(''); setResult(null) }} aria-label="Remover imagem"><Trash2 size={15}/></button></div>
          <div className="control-heading"><label htmlFor="image-format">FORMATO DE SAÍDA</label></div><select id="image-format" value={format} onChange={e => setFormat(e.target.value)}><option value="image/webp">WebP · recomendado</option><option value="image/jpeg">JPEG</option><option value="image/png">PNG · sem perdas</option></select>
          <div className="control-heading second"><label htmlFor="image-quality">QUALIDADE</label><output>{quality}%</output></div><input id="image-quality" className="precision-range" type="range" min="35" max="100" value={quality} onChange={e => setQuality(Number(e.target.value))}/><small className="tool-note">A qualidade afeta JPG e WebP. PNG é exportado sem ajuste de qualidade.</small>
          <button className="render-button" disabled={busy} onClick={compress}>{busy ? <><LoaderCircle className="spin" size={16}/> COMPRIMINDO…</> : <><FileImage size={16}/> Comprimir imagem</>}</button>
        </div></div>}
      <div className="tool-status">{message}</div>
      {result && <div className="export-result"><span className="result-icon">✓</span><div><b>Imagem pronta</b><small>{result.name} · {sizeLabel(result.size)} {result.size < file.size ? '· ' + Math.round((1 - result.size / file.size) * 100) + '% menor' : ''}</small></div><a className="download-result" href={result.url} download={result.name}><ArrowDownToLine size={15}/> Baixar imagem</a></div>}
    </section>
  </div>
}

function VideoMerger({ onClose }) {
  const [files, setFiles] = useState([])
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const [message, setMessage] = useState('Adicione pelo menos dois arquivos MP4.')
  const [result, setResult] = useState(null)
  const inputRef = useRef(null)
  const ffmpegRef = useRef(null)
  const loadingRef = useRef(null)
  useEffect(() => () => { if (result?.url) URL.revokeObjectURL(result.url) }, [result])

  const addFiles = (list) => {
    const valid = Array.from(list || []).filter(f => f.size && (f.type === 'video/mp4' || f.name.toLowerCase().endsWith('.mp4')))
    if (valid.length !== (list?.length || 0)) setMessage('Alguns arquivos foram ignorados. Apenas MP4 é aceito.')
    setFiles(current => [...current, ...valid].slice(0, 12)); setResult(null)
  }
  const loadEngine = async () => {
    if (ffmpegRef.current?.loaded) return ffmpegRef.current
    if (loadingRef.current) return loadingRef.current
    loadingRef.current = (async () => {
      const base = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/esm'
      const engine = new FFmpeg()
      const [coreURL, wasmURL] = await Promise.all([toBlobURL(base + '/ffmpeg-core.js','text/javascript'), toBlobURL(base + '/ffmpeg-core.wasm','application/wasm')])
      await engine.load({ coreURL, wasmURL })
      engine.on('progress', ({progress: p}) => setProgress(Math.max(0, Math.min(99, Math.round(p * 100)))))
      ffmpegRef.current = engine
      return engine
    })()
    try { return await loadingRef.current } finally { loadingRef.current = null }
  }
  const merge = async () => {
    if (files.length < 2 || busy) return
    setBusy(true); setProgress(0); setResult(null); setMessage('Preparando arquivos…')
    let engine
    const mounted = []
    try {
      engine = await loadEngine()
      for (const name of ['saras-merge.txt','saras-merged.mp4']) { try { await engine.deleteFile(name) } catch {} }
      for (let i=0;i<files.length;i++) {
        const dir = '/merge-' + i
        try { await engine.deleteDir(dir) } catch {}
        await engine.createDir(dir)
        const source = new File([files[i]], 'source-' + i + '.mp4', {type:'video/mp4'})
        await engine.mount('WORKERFS', {files:[source]}, dir)
        mounted.push(dir)
      }
      const list = files.map((_,i) => "file '/merge-" + i + "/source-" + i + ".mp4'").join('\n')
      await engine.writeFile('saras-merge.txt', new TextEncoder().encode(list))
      setMessage('Unindo e convertendo os vídeos…')
      const code = await engine.exec(['-f','concat','-safe','0','-i','saras-merge.txt','-map','0:v:0','-map','0:a:0?','-c:v','libx264','-preset','veryfast','-threads','2','-crf','23','-pix_fmt','yuv420p','-c:a','aac','-b:a','128k','-movflags','+faststart','-y','saras-merged.mp4'])
      if (code !== 0) throw new Error('Não foi possível unir os vídeos. Confira se todos os MP4 têm parâmetros compatíveis.')
      const data = await engine.readFile('saras-merged.mp4')
      if (!data?.byteLength) throw new Error('O arquivo final ficou vazio.')
      const blob = new Blob([data], {type:'video/mp4'})
      setResult({url:URL.createObjectURL(blob),size:blob.size,name:'saras-videos-unidos.mp4'})
      setProgress(100); setMessage('União concluída.')
    } catch (error) { setMessage(/memory|allocation|out of bounds|abort/i.test(error.message) ? 'O navegador ficou sem memória. Tente com menos vídeos ou arquivos menores.' : (error.message || 'Falha ao unir os vídeos.')) }
    finally {
      if (engine) {
        for (const dir of mounted) { try { await engine.unmount(dir) } catch {}; try { await engine.deleteDir(dir) } catch {} }
        for (const name of ['saras-merge.txt','saras-merged.mp4']) { try { await engine.deleteFile(name) } catch {} }
      }
      setBusy(false)
    }
  }

  return <div className="tool-overlay" role="dialog" aria-modal="true" aria-labelledby="merge-tool-title">
    <section className="tool-window panel">
      <header className="tool-header"><div><span className="section-index">FERRAMENTA / 02</span><h2 id="merge-tool-title">Unir vídeos</h2></div><button className="header-icon" onClick={onClose} aria-label="Fechar"><X size={18}/></button></header>
      <p className="helper-copy">Organize a sequência dos arquivos e exporte um único MP4. O processamento acontece no navegador.</p>
      <input ref={inputRef} className="visually-hidden" type="file" accept="video/mp4,.mp4" multiple onChange={e => { addFiles(e.target.files); e.target.value = '' }}/>
      <div className="merge-actions"><button className="primary-button" onClick={() => inputRef.current?.click()}><Plus size={16}/> Adicionar MP4</button><span>{files.length}/12 arquivos</span></div>
      <div className="merge-list">{files.map((file,i) => <div className="merge-file" key={i}><b>{String(i+1).padStart(2,'0')}</b><div><strong>{file.name}</strong><small>{sizeLabel(file.size)}</small></div><div className="merge-order"><button disabled={i===0 || busy} onClick={() => setFiles(a => {const n=[...a];[n[i-1],n[i]]=[n[i],n[i-1]];return n})} aria-label="Mover para cima">↑</button><button disabled={i===files.length-1 || busy} onClick={() => setFiles(a => {const n=[...a];[n[i+1],n[i]]=[n[i],n[i+1]];return n})} aria-label="Mover para baixo">↓</button><button disabled={busy} onClick={() => setFiles(a => a.filter((_,j)=>j!==i))} aria-label="Remover"><Trash2 size={14}/></button></div></div>)}
      {!files.length && <button className="tool-drop compact" onClick={() => inputRef.current?.click()}><Files size={25}/><b>Selecionar vídeos</b><small>Adicione dois ou mais arquivos MP4</small></button>}</div>
      <p className="tool-note">Para evitar cortes ou dessincronização, use vídeos com resolução, taxa de quadros e estrutura de áudio semelhantes. Os arquivos serão recodificados.</p>
      <button className="render-button" disabled={busy || files.length<2} onClick={merge}>{busy ? <><LoaderCircle size={16} className="spin"/> UNINDO…</> : <><Files size={16}/> Unir {files.length} vídeos <ArrowDownToLine size={15}/></>}</button>
      {busy && <div className="render-progress"><div className="progress-line"><span style={{width:progress+'%'}}/></div><b>{progress}%</b></div>}
      <div className="tool-status">{message}</div>
      {result && <div className="export-result"><span className="result-icon">✓</span><div><b>MP4 criado</b><small>{result.name} · {sizeLabel(result.size)}</small></div><a className="download-result" href={result.url} download={result.name}><ArrowDownToLine size={15}/> Baixar MP4</a></div>}
    </section>
  </div>
}

export default function ExtraTools({ activeTool, onClose }) {
  if (activeTool === 'image') return <ImageCompressor onClose={onClose}/>
  if (activeTool === 'merge') return <VideoMerger onClose={onClose}/>
  return null
}
