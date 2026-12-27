# SARAS CUT

**SARAS CUT** é um editor de vídeo MP4 que funciona diretamente no navegador. A proposta é permitir cortes simples e compressão de vídeos sem exigir a instalação de um editor tradicional e sem enviar o arquivo de vídeo para um servidor.

> O processamento do vídeo acontece no dispositivo do usuário, por meio de FFmpeg.wasm. A hospedagem entrega apenas os arquivos da aplicação; o navegador baixa também os componentes WebAssembly necessários para executar o FFmpeg.

## O que o site faz

- Importa arquivos MP4 pelo seletor de arquivos ou por arrastar e soltar.
- Exibe o vídeo em um player com controles de reprodução e navegação.
- Permite selecionar os pontos inicial e final de um trecho.
- Exporta o trecho selecionado em um novo arquivo MP4.
- Oferece compressão/recodificação H.264 com três perfis:
  - **Alta qualidade:** CRF 23.
  - **Equilibrado:** CRF 26.
  - **Arquivo menor:** CRF 28.
- Inclui áudio AAC na exportação quando a faixa de áudio existe no arquivo original.
- Mostra o progresso e disponibiliza o arquivo final para download.
- Possui interface responsiva, com tema azul e preto.

## O que o site ainda não faz

O escopo atual é intencionalmente enxuto. Ainda não é um editor não linear completo. Não oferece múltiplas faixas, montagem de vários clipes, transições, efeitos, filtros, legendas, correção de cor, edição avançada de áudio ou exportação em vários formatos. A linha do tempo atual é uma representação visual do vídeo e da seleção, não uma timeline multipista.

## Privacidade e processamento

- O arquivo de vídeo é lido pelo navegador e processado localmente com FFmpeg.wasm.
- O código de exportação não envia o vídeo para uma API ou servidor de processamento.
- O arquivo de saída é criado no navegador e baixado pelo próprio usuário.
- Na primeira exportação, o navegador precisa de internet para baixar o FFmpeg WebAssembly do CDN unpkg.
- A interface carrega fontes do Google Fonts. Esses recursos externos não recebem o conteúdo do vídeo por causa do simples carregamento da página.
- A hospedagem Vercel serve os arquivos estáticos/build da aplicação. Ela não é usada como servidor de renderização dos vídeos.

**Atenção:** processamento local não significa processamento sem tráfego de rede. O aplicativo precisa baixar seus recursos externos, mas o vídeo selecionado permanece no dispositivo durante o fluxo de edição implementado.

## Tecnologias e ferramentas utilizadas

| Tecnologia/ferramenta | Finalidade |
| --- | --- |
| React 18 | Componentes, interface e estado do editor. |
| Vite 6 | Servidor de desenvolvimento e geração do build otimizado. |
| JavaScript (ES Modules) | Lógica de importação, player, seleção, processamento e download. |
| FFmpeg.wasm | Executa o FFmpeg dentro do navegador via WebAssembly. |
| @ffmpeg/ffmpeg | Integração JavaScript para carregar e controlar a instância FFmpeg. |
| @ffmpeg/util | Utilitários para carregar arquivos e criar URLs Blob dos recursos do FFmpeg. |
| FFmpeg Core 0.12.6 (unpkg) | Binários JavaScript/WebAssembly usados pelo mecanismo de processamento. |
| H.264 / libx264 | Codec de vídeo usado para recodificar os arquivos exportados. |
| AAC | Codec de áudio usado na exportação. |
| Lucide React | Ícones da interface. |
| CSS | Layout, tema visual, glassmorphism e adaptação para telas menores. |
| HTMLVideoElement e File API | Leitura local, pré-visualização e acesso ao arquivo selecionado. |
| Blob e Object URL | Criação local de URLs para pré-visualizar e baixar o vídeo. |
| GitHub | Repositório, histórico de alterações e Pull Request. |
| GitHub Actions | Integração contínua para instalar dependências e validar o build. |
| Vercel | Hospedagem e deploy do site. |
| Google Fonts | Fontes DM Sans e DM Mono usadas no visual. |

## Como o processamento funciona

1. O usuário seleciona um arquivo MP4.
2. O navegador cria uma URL local para exibir o vídeo no player e lê seus metadados.
3. Ao exportar pela primeira vez, o aplicativo carrega o FFmpeg.wasm e seu core WebAssembly.
4. O arquivo é copiado para o sistema de arquivos virtual do FFmpeg.
5. No modo **Cortar**, o FFmpeg seleciona o intervalo definido e recodifica o vídeo em H.264.
6. No modo **Comprimir**, o FFmpeg recodifica o vídeo completo em H.264 com o CRF escolhido.
7. O áudio é convertido para AAC quando disponível.
8. O resultado é lido de volta pelo navegador, transformado em Blob e disponibilizado para download.
9. Os arquivos temporários do sistema de arquivos virtual são removidos ao final, inclusive após falhas, quando possível.

### Parâmetros atuais de exportação

- **Corte:** H.264, preset `ultrafast`, CRF 20, áudio AAC 160 kbit/s.
- **Compressão alta qualidade:** H.264, preset `medium`, CRF 23, áudio AAC 128 kbit/s.
- **Compressão equilibrada:** H.264, preset `medium`, CRF 26, áudio AAC 128 kbit/s.
- **Compressão arquivo menor:** H.264, preset `medium`, CRF 28, áudio AAC 96 kbit/s.
- **Compatibilidade de pixel:** `yuv420p`.
- **MP4 otimizado para início da reprodução:** `+faststart`.

CRF é uma escala de qualidade variável: em geral, um valor menor preserva mais detalhes e gera arquivos maiores; um valor maior aumenta a compressão e pode reduzir a qualidade. O resultado depende do vídeo original. A recodificação **não garante** que todo arquivo ficará menor.

## Requisitos e limitações

- Navegador moderno com suporte a WebAssembly, Web Workers e APIs de arquivo/Blob.
- Conexão com a internet para carregar inicialmente o core FFmpeg e os recursos externos da interface.
- Espaço livre e memória suficientes para manter o vídeo original, os dados de processamento e o resultado.
- Arquivos grandes, vídeos longos ou computadores com pouca memória podem deixar o navegador lento, falhar ou exceder os limites disponíveis.
- O processamento é feito na CPU pelo FFmpeg.wasm nesta implementação; não há aceleração de codificação por GPU implementada.
- O progresso informado pelo FFmpeg é indicativo e pode não representar uma porcentagem perfeitamente linear em todas as operações.

## Desenvolvimento local

Requisitos: Node.js e npm.

```bash
npm install
npm run dev
```

O Vite iniciará o servidor de desenvolvimento e exibirá o endereço local no terminal.

## Build de produção

```bash
npm run build
npm run preview
```

O comando `build` gera os arquivos estáticos na pasta `dist`. O comando `preview` serve localmente esse build para conferência.

## Integração contínua

O workflow `.github/workflows/build.yml` é executado em pushes para `main` e branches `feat/**`, além de Pull Requests direcionados a `main`. Ele utiliza Node.js 20, executa `npm install` e `npm run build`.

**O que a CI valida:** instalação das dependências e compilação da aplicação.

**O que a CI ainda não valida:** importação real de vídeos, precisão do corte, sincronização de áudio, qualidade/tamanho da compressão, compatibilidade entre navegadores, desempenho com arquivos grandes ou testes automatizados de interface.

## Estado da auditoria

- [x] Estrutura React + Vite identificada.
- [x] Dependências e ferramentas externas documentadas.
- [x] Fluxo de processamento local revisado no código.
- [x] Parâmetros atuais de corte e compressão documentados.
- [x] Limitações de privacidade, rede, memória e CPU descritas.
- [x] Workflow de CI revisado: executa apenas o build.
- [ ] Teste funcional ponta a ponta com arquivos MP4 reais em navegadores diferentes.
- [ ] Testes automatizados para corte, áudio, compressão e falhas de processamento.
- [ ] Testes de desempenho e limites de tamanho/duração de vídeo.

A aprovação do build na CI comprova que a aplicação compila; não substitui os testes funcionais listados acima.

## Estrutura principal

```
.
├── .github/workflows/build.yml
├── index.html
├── package.json
├── src/
│   ├── App.jsx
│   ├── main.jsx
│   └── styles.css
└── vite.config.js
```

## Repositório e publicação

- Código-fonte: https://github.com/Lesxs/SARAS-CUT
- Pull Request inicial: https://github.com/Lesxs/SARAS-CUT/pull/1
- Hospedagem: Vercel
