# SARAS Cut

Editor de vídeo MP4 no navegador, com identidade visual azul/preta e processamento local.

## Recursos
- Importação MP4 por seletor ou arrastar e soltar.
- Pré-visualização, reprodução e navegação pelo vídeo.
- Corte por intervalo e exportação em MP4.
- Compressão H.264 com perfis de qualidade.
- Processamento local com FFmpeg.wasm; os vídeos não são enviados a um servidor.

## Desenvolvimento
```bash
npm install
npm run dev
```

## Build
```bash
npm run build
npm run preview
```

## Notas
- O FFmpeg.wasm é carregado sob demanda na primeira exportação.
- A primeira inicialização requer internet para baixar o core WebAssembly.
- Processar vídeo consome memória e CPU; arquivos grandes podem exceder limites do navegador.
- Os cortes são recodificados em H.264 para permitir seleção precisa. A compressão é com perdas: CRF menor preserva mais qualidade e gera arquivos maiores.
- Publique em HTTPS para compatibilidade com APIs modernas do navegador e WebAssembly.
