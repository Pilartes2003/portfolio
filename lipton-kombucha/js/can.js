import * as THREE from 'three';
import { FRUTAS } from './fruta.js';

/* ------------------------------------------------------------------
   A lata em 3D.
   O rótulo é a fotografia real da lata, desenrolada em tools/unwrap.html:
   cada ficheiro label-*.webp cobre meia volta, por isso repete-se 2x à volta
   do cilindro — tal como uma lata a sério, que tem o desenho dos dois lados.
------------------------------------------------------------------- */

const LATAS = {
  raspberry:  'imagens/label-raspberry.webp',
  strawberry: 'imagens/label-strawberry.webp',
  mango:      'imagens/label-mango.webp',
};

// Cada paragem é uma secção da página: cor de fundo, cor do texto e onde fica a lata.
// `movel` é a posição nos ecrãs estreitos, onde a lata tem de se encolher para
// o canto para não ficar em cima do texto.
// `fruta` é quanta fruta esta paragem tem: no hero não há nenhuma, a lata
// chega sozinha. A fruta só entra quando se chega à secção do sabor.
const PARAGENS = [
  { id: 'hero',         fundo: '#f3efe7', frente: '#121212', lata: 'raspberry',  fruta: 0, x:  0.00, y: -0.02, tam: 1.00, movel: { x: 0.00, y: 0.02, tam: 0.78 } },
  { id: 'f-raspberry',  fundo: '#e8588c', frente: '#fff4f8', lata: 'raspberry',  fruta: 1, x:  0.29, y:  0.00, tam: 1.12, movel: { x: 0.26, y: 0.26, tam: 0.52 } },
  { id: 'f-strawberry', fundo: '#e44e67', frente: '#fff3f4', lata: 'strawberry', fruta: 1, x:  0.29, y:  0.00, tam: 1.12, movel: { x: 0.26, y: 0.26, tam: 0.52 } },
  { id: 'f-mango',      fundo: '#efb31f', frente: '#1b1205', lata: 'mango',      fruta: 1, x:  0.29, y:  0.00, tam: 1.12, movel: { x: 0.26, y: 0.26, tam: 0.52 } },
  { id: 'why',          fundo: '#f3efe7', frente: '#121212', lata: 'mango',      fruta: 0, x:  0.40, y:  0.10, tam: 0.00 },
  { id: 'ingredients',  fundo: '#f3efe7', frente: '#121212', lata: 'mango',      fruta: 0, x:  0.40, y:  0.10, tam: 0.00 },
];

const SEM_MOVIMENTO = matchMedia('(prefers-reduced-motion: reduce)').matches;
const corpo = document.body;
const tela = document.getElementById('can-stage');

/* --- se não houver WebGL, fica a fotografia da lata e mais nada --- */
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: tela, alpha: true, antialias: true });
} catch (e) {
  semWebGL();
}
if (!renderer) semWebGL();

function semWebGL() {
  tela.remove();
  document.getElementById('fruit-stage')?.remove();
  const im = document.createElement('img');
  im.src = 'imagens/can-raspberry.webp';
  im.alt = 'Lata de Lipton Kombucha Raspberry';
  im.className = 'hero__can-fallback';
  document.getElementById('hero')?.appendChild(im);
}

if (renderer) arrancar();

function arrancar() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const cena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camara.position.set(0, 0, 9);

  // Um estúdio desenhado à mão, para o alumínio ter alguma coisa para reflectir.
  // Sem isto, metal alto fica preto — e era por isso que as tampas da lata
  // saíam escuras. Não é um ficheiro: é um canvas de 512x256, custa zero bytes
  // a descarregar e o three.js trata dele como se fosse um HDR equirectangular.
  cena.environment = ambienteEstudio();
  cena.environmentIntensity = 0.6;

  // Luz suave: a sombra verdadeira já vem dentro da fotografia do rótulo, as
  // luzes só têm de dar volume ao cilindro. O ambiente acima já faz de enchimento,
  // por isso a luz ambiente é bastante mais baixa do que era.
  const ambiente = new THREE.AmbientLight(0xffffff, 1.15);
  cena.add(ambiente);
  const chave = new THREE.DirectionalLight(0xffffff, 1.5);
  chave.position.set(-2.2, 3.2, 4.5);
  cena.add(chave);
  const enchimento = new THREE.DirectionalLight(0xfff2e0, 0.85);
  enchimento.position.set(3.4, -1.2, 2.6);
  cena.add(enchimento);
  const contraluz = new THREE.DirectionalLight(0xffffff, 0.7);
  contraluz.position.set(0.5, 1.5, -4);
  cena.add(contraluz);

  // A cena é desenhada duas vezes, numa tela por camada. Uma luz só conta se
  // estiver na camada da câmara, por isso todas têm de estar nas duas:
  // a camada 0 é a da lata, a 1 é a da fruta.
  for (const luz of [ambiente, chave, enchimento, contraluz]) luz.layers.enable(1);

  /* --- a lata: proporções de uma lata slim de 250 ml (53 x 134 mm) --- */
  const R = 0.53, ALTURA = 2.68;
  const grupo = new THREE.Group();
  cena.add(grupo);

  const carregador = new THREE.TextureLoader();
  const texturas = {};
  for (const [nome, ficheiro] of Object.entries(LATAS)) {
    const t = carregador.load(ficheiro);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.x = 2;        // meia volta por cópia
    t.offset.x = 0.5;      // u=0 é a frente do cilindro: 0.5 põe o centro do rótulo virado para nós
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    texturas[nome] = t;
  }

  const materialRotulo = new THREE.MeshStandardMaterial({
    map: texturas.raspberry,
    roughness: 0.42,
    metalness: 0.12,
    // O rótulo é uma fotografia, que já traz a luz do estúdio onde foi tirada.
    // Deixá-lo apanhar o ambiente todo ia clarear o que já estava claro, por isso
    // só lhe chega um terço. A tampa e a base ficam com o ambiente inteiro.
    envMapIntensity: 0.33,
    transparent: true,
  });
  // Agora que a cena tem um ambiente, isto pode ser metal a sério: o que se vê
  // na tampa é o estúdio reflectido, não uma cor cinzenta chapada.
  const aluminio = new THREE.MeshStandardMaterial({ color: 0xe8ebec, roughness: 0.22, metalness: 0.95, transparent: true });
  const aluminioEscuro = new THREE.MeshStandardMaterial({ color: 0xb4b9bc, roughness: 0.38, metalness: 0.9, transparent: true });

  const corpoLata = new THREE.Mesh(
    new THREE.CylinderGeometry(R, R, ALTURA, 128, 1, true),
    materialRotulo,
  );
  grupo.add(corpoLata);

  const ombro = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.80, R, ALTURA * 0.052, 128, 1, true), aluminio);
  ombro.position.y = ALTURA * 0.526;
  grupo.add(ombro);

  const tampa = new THREE.Mesh(new THREE.CircleGeometry(R * 0.80, 96), aluminioEscuro);
  tampa.rotation.x = -Math.PI / 2;
  tampa.position.y = ALTURA * 0.552;
  grupo.add(tampa);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(R, R * 0.86, ALTURA * 0.04, 128, 1, true), aluminioEscuro);
  base.position.y = -ALTURA * 0.52;
  grupo.add(base);

  const fundo = new THREE.Mesh(new THREE.CircleGeometry(R * 0.86, 96), aluminioEscuro);
  fundo.rotation.x = Math.PI / 2;
  fundo.position.y = -ALTURA * 0.54;
  grupo.add(fundo);

  grupo.rotation.z = -0.07;

  /* ----------------------------------------------------------------
     Opção "3d": a fruta entra na mesma cena, atrás da lata.

     Cada bocado é um rectângulo plano com a fotografia recortada da Lipton.
     Fica pequeno no ecrã de propósito: as imagens são de 133 a 337 px e
     ampliá-las ia dar esborratado. Como são planos virados mais ou menos
     para nós e rodam devagar, apanham a luz da cena e escurecem de lado,
     o que é o que faz parecerem parte da mesma fotografia e não autocolantes.
  ---------------------------------------------------------------- */
  const grupoFruta = new THREE.Group();
  cena.add(grupoFruta);
  const pedacos = [];
  let vestirFruta = null;
  let rendererFruta = null;

  const telaFruta = document.getElementById('fruit-stage');
  if (telaFruta) {
    rendererFruta = new THREE.WebGLRenderer({ canvas: telaFruta, alpha: true, antialias: true });
    rendererFruta.setPixelRatio(Math.min(devicePixelRatio, 2));
    rendererFruta.outputColorSpace = THREE.SRGBColorSpace;
  }

  if (rendererFruta) {
    /* Três planos de profundidade, como numa fotografia com objectiva aberta:
       o que está perto da máquina vem grande e desfocado e passa À FRENTE do
       texto; o do meio é o nítido; o do fundo é mais pequeno e levemente
       desfocado. É o desfoque que dá a sensação de espaço — e, de caminho,
       é também ele que esconde que as imagens da Lipton são pequenas.

       camada 0 = tela da frente (à frente do texto, junto da lata)
       camada 1 = tela de trás (atrás do texto)
       desfoque: índice em DESFOQUES
       inclina: inclinação fixa, para não ficarem todos ao direito
       bal: velocidade própria do baloiço                                  */
    const SEMENTE = [
      { x: -2.50, y:  0.15, z:  1.15, tam: 1.26, desfoque: 2, camada: 0, inclina: -0.28, bal: 0.8, movel: true },
      { x:  2.45, y: -1.15, z:  0.95, tam: 1.18, desfoque: 2, camada: 0, inclina:  0.34, bal: 1.2 },

      { x: -2.15, y: -0.35, z: -0.50, tam: 1.02, desfoque: 0, camada: 1, inclina:  0.18, bal: 0.9 },
      { x:  1.70, y:  1.15, z: -0.70, tam: 0.94, desfoque: 0, camada: 1, inclina: -0.40, bal: 1.4, movel: true },
      { x: -0.30, y:  1.95, z: -1.20, tam: 0.78, desfoque: 0, camada: 1, inclina:  0.52, bal: 0.6 },

      { x: -2.75, y: -0.20, z: -2.40, tam: 0.70, desfoque: 1, camada: 1, inclina: -0.14, bal: 1.1, movel: true },
      { x:  2.80, y:  0.60, z: -2.60, tam: 0.62, desfoque: 1, camada: 1, inclina:  0.62, bal: 1.7 },
      { x:  1.35, y: -2.25, z: -2.10, tam: 0.66, desfoque: 1, camada: 1, inclina: -0.46, bal: 1.3, movel: true },
    ];

    // Em pixels da imagem original. O desfoque é feito uma vez, no arranque,
    // e não por fotograma: sai de graça depois disso.
    const DESFOQUES = [0, 2.0, 4.5];

    const quadrado = new THREE.PlaneGeometry(1, 1);
    let variantes = null;   // variantes[ficheiro][nivel] = { t, w, h }

    SEMENTE.forEach((s, i) => {
      const material = new THREE.MeshStandardMaterial({
        roughness: 0.8,
        metalness: 0,
        envMapIntensity: 0.18,
        // A fotografia já traz a luz dela: esta parcela constante impede que
        // o bocado escureça quando a cena o apanha de lado.
        emissive: 0xffffff,
        emissiveIntensity: 0.38,
        transparent: true,
        // Corta os pixels quase vazios do recorte, para os bocados não se
        // atrapalharem uns aos outros na ordem de desenho. Baixo, senão
        // comia as pontas desfocadas.
        alphaTest: 0.04,
        depthWrite: false,
      });
      const malha = new THREE.Mesh(quadrado, material);
      malha.position.set(s.x, s.y, s.z);
      malha.layers.set(s.camada);
      malha.renderOrder = 10 - i;
      malha.visible = false;         // só aparece quando a imagem chegar
      grupoFruta.add(malha);
      pedacos.push({ malha, material, ...s, fase: i * 1.7, ordem: i, largura: s.tam, altura: s.tam });
    });

    vestirFruta = (sabor) => {
      if (!variantes) return;
      const lista = FRUTAS[sabor];
      const encolhe = innerWidth < 760 ? 0.82 : 1;
      pedacos.forEach((p, i) => {
        const { f } = lista[i % lista.length];
        const v = variantes[f][p.desfoque];
        p.material.map = v.t;
        p.material.emissiveMap = v.t;
        p.material.needsUpdate = true;
        // A margem do desfoque mudou a forma da imagem: a escala usa as
        // medidas da variante, não as da fotografia original.
        // Guardadas, não aplicadas: quem mexe na escala é o desenho, que lhe
        // junta a entrada.
        p.altura = p.tam * encolhe;
        p.largura = p.altura * (v.w / v.h);
        p.vestida = true;
      });
    };
    addEventListener('resize', () => vestirFruta?.(texturaAtual));

    // Carregar as fotografias e cozer as três variantes de cada uma.
    (async () => {
      const feitas = {};
      for (const lista of Object.values(FRUTAS)) {
        for (const { f } of lista) {
          if (feitas[f]) continue;
          const im = new Image();
          im.src = 'imagens/' + f;
          await im.decode();
          feitas[f] = DESFOQUES.map((px) => {
            const margem = Math.ceil(px * 3);   // espaço para o desfoque não ser cortado
            const c = document.createElement('canvas');
            c.width = im.naturalWidth + margem * 2;
            c.height = im.naturalHeight + margem * 2;
            const g = c.getContext('2d');
            if (px > 0) g.filter = `blur(${px}px)`;
            g.drawImage(im, margem, margem);
            const t = new THREE.CanvasTexture(c);
            t.colorSpace = THREE.SRGBColorSpace;
            t.anisotropy = renderer.capabilities.getMaxAnisotropy();
            return { t, w: c.width, h: c.height };
          });
        }
      }
      variantes = feitas;
      vestirFruta(texturaAtual);
    })();
  }

  /* --- medidas do ecrã --- */
  let larguraMundo = 1;
  function medir() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    rendererFruta?.setSize(w, h, false);
    camara.aspect = w / h;
    camara.updateProjectionMatrix();
    const alturaVisivel = 2 * Math.tan((camara.fov * Math.PI / 180) / 2) * camara.position.z;
    larguraMundo = alturaVisivel * camara.aspect;
    // Em ecrãs estreitos e altos a lata ainda assim não pode encher tudo.
    escalaBase = Math.min(1, (h / w) > 1.6 ? 0.92 : 1);
  }
  let escalaBase = 1;
  addEventListener('resize', medir);
  medir();

  /* --- onde está cada secção --- */
  const secoes = PARAGENS
    .map(p => ({ ...p, el: document.getElementById(p.id) }))
    .filter(p => p.el);

  function centros() {
    return secoes.map(s => {
      const r = s.el.getBoundingClientRect();
      return r.top + scrollY + r.height / 2 - innerHeight / 2;
    });
  }
  let pontos = centros();
  addEventListener('resize', () => { pontos = centros(); });

  const mistura = (a, b, t) => a + (b - a) * t;
  const suave = t => t * t * (3 - 2 * t);
  function misturaCor(a, b, t) {
    const n = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
    const [r1, g1, b1] = n(a), [r2, g2, b2] = n(b);
    return `rgb(${Math.round(mistura(r1, r2, t))} ${Math.round(mistura(g1, g2, t))} ${Math.round(mistura(b1, b2, t))})`;
  }

  const alvo = { x: 0, y: 0, tam: 1 };
  const atual = { x: 0, y: 0, tam: 1 };
  let rotacaoAlvo = 0, rotacao = 0, opacidade = 1, texturaAtual = 'raspberry';
  let alvoFruta = 0, frutaAgora = 0;

  function lerPagina() {
    const y = scrollY;
    let i = 0;
    while (i < pontos.length - 2 && y > pontos[i + 1]) i++;
    const a = secoes[i], b = secoes[Math.min(i + 1, secoes.length - 1)];
    const span = Math.max(1, pontos[Math.min(i + 1, pontos.length - 1)] - pontos[i]);
    const u = Math.max(0, Math.min(1, (y - pontos[i]) / span));

    const estreito = innerWidth < 760;
    const pa = estreito && a.movel ? { ...a, ...a.movel } : a;
    const pb = estreito && b.movel ? { ...b, ...b.movel } : b;

    alvo.x = mistura(pa.x, pb.x, u) * larguraMundo;
    alvo.y = mistura(pa.y, pb.y, u) * larguraMundo * 0.4;
    alvo.tam = mistura(pa.tam, pb.tam, u) * escalaBase;

    // A cor muda depressa à volta do meio da passagem: assim não há um troço
    // longo com um tom intermédio lamacento e o texto nunca perde contraste.
    const uc = suave(Math.max(0, Math.min(1, (u - 0.38) / 0.24)));
    corpo.style.setProperty('--fundo', misturaCor(a.fundo, b.fundo, uc));
    corpo.style.setProperty('--frente', misturaCor(a.frente, b.frente, uc));

    // Quando o sabor muda, a lata apaga-se no meio da passagem e volta com o
    // rótulo novo — em vez de trocar a textura à frente de toda a gente.
    const troca = a.lata !== b.lata;
    const querida = troca ? (u < 0.5 ? a.lata : b.lata) : a.lata;
    opacidade = troca ? Math.max(0, Math.min(1, (Math.abs(u - 0.5) - 0.012) / 0.05)) : 1;

    // A fruta não espera pela passagem toda: fica quieta na primeira metade e
    // só entra quando a secção do sabor já vem a chegar. Ao sair, o mesmo ao
    // contrário. Por isso no hero não há fruta nenhuma — a lata vem sozinha.
    const af = a.fruta ?? 0, bf = b.fruta ?? 0;
    alvoFruta = af === bf ? af : suave(Math.max(0, Math.min(1, (u - 0.46) / 0.34))) * (bf - af) + af;

    // Troca o rótulo enquanto a lata está apagada. Se o leitor saltou de uma
    // secção para a outra (âncora, barra do scroll), a passagem não aconteceu:
    // nesse caso troca já, que estamos bem dentro da secção nova.
    // Se o rótulo que está posto não é de nenhuma das duas paragens à volta,
    // está velho de certeza — foi um salto (uma âncora, a barra do scroll) que
    // nos trouxe para aqui sem passarmos pelo meio. Nesse caso troca já, sem
    // esperar por uma passagem que não vai acontecer.
    const velho = texturaAtual !== a.lata && texturaAtual !== b.lata;
    if (querida !== texturaAtual && (velho || opacidade < 0.1 || Math.abs(u - 0.5) > 0.25 || !troca)) {
      texturaAtual = querida;
      materialRotulo.map = texturas[querida];
      materialRotulo.needsUpdate = true;
      vestirFruta?.(querida);   // a fruta muda ao mesmo tempo que o rótulo
    }

    rotacaoAlvo = y * 0.0024;
  }

  let relogio = 0;
  function desenhar(t) {
    requestAnimationFrame(desenhar);
    const dt = Math.min(0.05, (t - relogio) / 1000) || 0.016;
    relogio = t;
    lerPagina();

    const k = SEM_MOVIMENTO ? 1 : 1 - Math.pow(0.0015, dt);
    atual.x = mistura(atual.x, alvo.x, k);
    atual.y = mistura(atual.y, alvo.y, k);
    atual.tam = mistura(atual.tam, alvo.tam, k);
    rotacao = SEM_MOVIMENTO ? rotacaoAlvo : mistura(rotacao, rotacaoAlvo + t / 26000, k);

    grupo.position.set(atual.x, atual.y, 0);
    grupo.scale.setScalar(Math.max(0.0001, atual.tam));
    grupo.rotation.y = rotacao;
    grupo.rotation.x = Math.sin(rotacao * 0.5) * 0.03;

    for (const m of [materialRotulo, aluminio, aluminioEscuro]) m.opacity = opacidade;
    grupo.visible = atual.tam > 0.01 && opacidade > 0.01;

    // A fruta anda com a lata, mas um pouco atrás: move-se menos de lado, o
    // que dá a sensação de estar mais longe. Cada bocado roda e baloiça
    // ao seu ritmo, para nenhum par parecer igual.
    if (pedacos.length) {
      const segundos = t / 1000;
      frutaAgora = SEM_MOVIMENTO ? alvoFruta : mistura(frutaAgora, alvoFruta, k);
      // Acompanha a lata só por metade: assim a fruta fica espalhada pelo
      // ecrã em vez de se juntar toda a um canto quando a lata se desloca.
      grupoFruta.position.set(atual.x * 0.5, atual.y * 0.5, 0);
      grupoFruta.scale.setScalar(Math.max(0.0001, atual.tam));
      for (const p of pedacos) {
        const m = p.malha;
        // Não entram todos ao mesmo tempo: cada um espera um bocadinho mais
        // do que o anterior, por isso a fruta chega aos poucos em vez de
        // aparecer de repente toda feita.
        const atraso = p.ordem * 0.055;
        const entrada = suave(Math.max(0, Math.min(1, (frutaAgora - atraso) / (1 - atraso))));
        if (entrada < 0.004) { m.visible = false; continue; }
        // Quase não rodam. São fotografias planas: se girassem a sério via-se
        // logo que são cartões, porque uma foto não tem outro lado para mostrar.
        // O que as faz parecer vivas é o baloiço e a deriva, não a rotação.
        // As posições foram escolhidas num ecrã largo. Num ecrã estreito o
        // mundo visível é muito mais apertado, e sem isto a fruta ficava toda
        // fora do enquadramento. Num telemóvel ficam só quatro, senão era
        // uma salada em cima do texto.
        const espalha = larguraMundo / 6.4;
        const estreito = innerWidth < 760;
        if (estreito && !p.movel) { m.visible = false; continue; }
        m.visible = p.vestida === true;

        // Ao entrar, cada bocado vem um pouco de baixo e ainda pequeno, e
        // assenta no lugar. Não é só aparecer: é chegar.
        const sobe = (1 - entrada) * 0.55;

        if (!SEM_MOVIMENTO) {
          m.rotation.z = p.inclina + Math.sin(segundos * 0.21 * p.bal + p.fase) * 0.085;
          m.rotation.y = Math.sin(segundos * 0.16 * p.bal + p.fase * 0.7) * 0.16;
          m.rotation.x = Math.sin(segundos * 0.13 * p.bal + p.fase * 1.3) * 0.10;
          m.position.y = p.y - sobe + Math.sin(segundos * 0.19 * p.bal + p.fase) * 0.11;
          m.position.x = p.x * espalha + Math.cos(segundos * 0.14 * p.bal + p.fase * 0.5) * 0.07;
        } else {
          m.rotation.z = p.inclina;
          m.position.set(p.x * espalha, p.y, p.z);
        }

        const cresce = 0.72 + 0.28 * entrada;
        m.scale.set(p.largura * cresce, p.altura * cresce, 1);
        p.material.opacity = opacidade * entrada;
      }
      grupoFruta.visible = grupo.visible && frutaAgora > 0.004;
    }

    // Duas passagens com a mesma câmara: muda-se a camada entre elas.
    camara.layers.set(0);
    renderer.render(cena, camara);
    if (rendererFruta) {
      camara.layers.set(1);
      rendererFruta.render(cena, camara);
    }
  }
  requestAnimationFrame(desenhar);
}

/* ------------------------------------------------------------------
   O estúdio, pintado num canvas.

   É uma imagem equirectangular: a largura é a volta inteira à nossa roda,
   a altura vai do chão ao tecto. O three.js pega nela e calcula sozinho os
   reflexos — não é preciso PMREMGenerator, que só serve para ambientes
   feitos a partir de uma cena 3D.

   O que está pintado é o que um fotógrafo poria à volta de uma lata:
   tecto claro, chão escuro, e dois softboxes. São esses dois que dão as
   duas faixas de luz que se vêem a deslizar no alumínio quando a lata roda.
------------------------------------------------------------------- */
function ambienteEstudio() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d');

  const vertical = g.createLinearGradient(0, 0, 0, 256);
  vertical.addColorStop(0.00, '#ffffff');   // tecto
  vertical.addColorStop(0.40, '#9d9d9d');
  vertical.addColorStop(0.56, '#454545');   // linha do horizonte
  vertical.addColorStop(1.00, '#191919');   // chão
  g.fillStyle = vertical;
  g.fillRect(0, 0, 512, 256);

  // Dois softboxes, um largo e um estreito, para o reflexo não ser simétrico.
  for (const [cx, raio] of [[104, 132], [338, 92]]) {
    const luz = g.createRadialGradient(cx, 92, 0, cx, 92, raio);
    luz.addColorStop(0.0, 'rgba(255,255,255,1)');
    luz.addColorStop(0.5, 'rgba(255,255,255,0.45)');
    luz.addColorStop(1.0, 'rgba(255,255,255,0)');
    g.fillStyle = luz;
    g.fillRect(cx - raio, 0, raio * 2, 92 + raio);
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}
