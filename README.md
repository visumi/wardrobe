[![Provador 3D estilo PS1, com arara de roupas, espelho iluminado e o nome wardrobe. no centro](public/capa.png)](https://wardrobe.isumi.com.br)

# wardrobe.

Tire uma foto da sua roupa e veja ela virar um modelo 3D com cara de PS1. Direto no navegador.

**[Abrir o provador →](https://wardrobe.isumi.com.br)**

## Como funciona

1. Escolha a peça: blusa, camiseta, calça, tênis ou boné.
2. Envie uma foto da frente. A das costas é opcional (no tênis, são os lados de fora e de dentro).
3. Arraste os pontos até o contorno da roupa e curve as linhas onde precisar.
4. Ajuste a forma e o visual de PS1: textura, cores, tremor e pixelização.
5. Baixe um GIF girando ou um PNG.

As fotos não saem do seu aparelho: todo o processamento acontece no navegador.

## Rodar no seu computador

Precisa do Node.js 24, a versão usada no deploy.

```sh
npm install
npm run dev
```

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Abre o servidor de desenvolvimento |
| `npm test` | Roda os testes |
| `npm run build` | Gera o site em `dist/` |

Cada push na `main` testa e publica o site no GitHub Pages.

## Feito com

[React](https://react.dev), [Three.js](https://threejs.org), [Astryx](https://www.npmjs.com/package/@astryxdesign/core), [GSAP](https://gsap.com) e [Vite](https://vite.dev).
