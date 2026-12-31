const MAX_POR_PESSOA = 3;
let E = ler('cantaai-tv', null) || { sala: uid(6), fila: [], ranking: [], atual: null, fase: 'espera', semMidia: false };
// Se a página recarregar no meio de uma música, ela volta pro começo da fila
if (E.atual && E.fase !== 'resultado') E.fila.unshift(E.atual);
E.atual = null; E.fase = 'espera';

let aberto = false, player = null, timer = null, votos = {}, notaMic = null, pedacos = {}, filaMidia = [], mostrando = false;

const enviar = conectar(E.sala, receber, ok => {
  $('#status').textContent = !ok ? 'Sem conexão. Confira o config.js e a internet.' : ONLINE ? 'Online' : 'Modo teste (só este navegador)';
  if (ok) publicar();
});

function publicar() {
  gravar('cantaai-tv', E);
  enviar({ t: 'estado', fase: E.fase, atual: E.atual, fila: E.fila, ranking: E.ranking, semMidia: E.semMidia });
  desenhar();
}

function desenhar() {
  $('#fila').innerHTML = E.fila.map((m, i) => `<li class="ticket"><b>${i + 1}</b><div>${esc(m.titulo)}<small>${esc(m.nome)}</small></div><button class="claro" data-tirar="${esc(m.id)}" aria-label="Tirar da fila">✕</button></li>`).join('') || '<li class="ticket">Ninguém esperando</li>';
  $('#ranking').innerHTML = E.ranking.slice(0, 5).map((r, i) => `<li class="ticket"><b>${i + 1}</b><div>${esc(r.nome)}<small>${esc(r.titulo)}</small></div><strong>${r.nota}</strong></li>`).join('') || '<li class="ticket">Sem notas ainda</li>';
  for (const f of ['espera', 'intro', 'votacao', 'resultado']) $('#' + f).hidden = E.fase !== f;
  $('#video').hidden = E.fase !== 'cantando';
  $('#pular').hidden = !['intro', 'cantando'].includes(E.fase);
  $('#pausaMidia').textContent = 'Selfies: ' + (E.semMidia ? 'pausadas' : 'ligadas');
}

function proxima() {
  clearTimeout(timer); clearInterval(timer);
  E.atual = null; E.fase = 'espera';
  if (aberto && E.fila.length) {
    E.atual = E.fila.shift(); E.fase = 'intro'; votos = {}; notaMic = null;
    $('#introNome').textContent = E.atual.nome;
    $('#introMusica').textContent = E.atual.titulo;
    timer = setTimeout(tocar, 10000);
  }
  publicar();
}

function tocar() {
  clearTimeout(timer);
  if (E.fase !== 'intro') return;
  E.fase = 'cantando'; publicar();
  if (!window.YT?.Player) return falha('O YouTube não carregou. Confira a internet.');
  if (player) return player.loadVideoById(E.atual.video);
  player = new YT.Player('player', {
    videoId: E.atual.video, width: '100%', height: '100%',
    playerVars: { autoplay: 1, rel: 0, playsinline: 1 },
    events: {
      onReady: e => { if (E.fase === 'cantando') { e.target.loadVideoById(E.atual.video); } else e.target.stopVideo(); },
      onStateChange: e => { if (e.data === YT.PlayerState.ENDED) votar(); },
      onError: () => falha('Esse vídeo não deixa tocar fora do YouTube. Escolha outra versão.')
    }
  });
}

function falha(texto) {
  if (E.fase !== 'cantando') return;
  player?.stopVideo?.();
  E.fase = 'resultado';
  $('#resNome').textContent = E.atual.titulo; $('#resNota').textContent = '😕'; $('#resFrase').textContent = texto;
  publicar(); timer = setTimeout(proxima, 7000);
}

function votar() {
  if (E.fase !== 'cantando') return;
  player?.stopVideo?.();
  E.fase = 'votacao'; publicar();
  let s = 15;
  $('#contagem').textContent = s + ' s';
  timer = setInterval(() => { $('#contagem').textContent = --s + ' s'; if (s <= 0) resultado(); }, 1000);
}

function resultado() {
  clearInterval(timer);
  const v = Object.values(votos);
  const publico = v.length ? v.reduce((a, b) => a + b, 0) / v.length * 20 : null;
  const nota = publico != null && notaMic != null ? Math.round(notaMic * .6 + publico * .4)
             : publico != null ? Math.round(publico) : notaMic;
  E.fase = 'resultado';
  $('#resNome').textContent = `${E.atual.nome} · ${E.atual.titulo}`;
  $('#resNota').textContent = nota ?? '—';
  $('#resFrase').textContent = nota == null ? 'Sem nota: ninguém votou e o microfone ficou desligado.'
    : nota >= 90 ? 'Artista! Pode lançar o DVD 🎤' : nota >= 70 ? 'Mandou muito bem! 👏' : nota >= 50 ? 'Foi com o coração ❤️' : 'O importante é a coragem 😅';
  if (nota != null) {
    E.ranking.push({ nome: E.atual.nome, titulo: E.atual.titulo, nota });
    E.ranking.sort((a, b) => b.nota - a.nota); E.ranking.length = Math.min(E.ranking.length, 30);
  }
  publicar(); timer = setTimeout(proxima, 8000);
}

async function adicionar(m) {
  if (!/^[\w-]{11}$/.test(m.video) || E.fila.filter(x => x.dono === m.dono).length >= MAX_POR_PESSOA || E.fila.length >= 100) return;
  const item = { id: uid(), dono: String(m.dono), nome: String(m.nome).slice(0, 20), video: m.video, titulo: String(m.titulo || 'Música do YouTube').slice(0, 90) };
  E.fila.push(item);
  if (E.fase === 'espera') proxima(); else publicar();
  if (m.titulo) return;
  try {
    const d = await (await fetch('https://noembed.com/embed?url=https://www.youtube.com/watch?v=' + item.video)).json();
    if (d.title) {
      item.titulo = d.title.slice(0, 90);
      if (E.atual?.id === item.id) $('#introMusica').textContent = item.titulo;
      publicar();
    }
  } catch {}
}

function receber(m) {
  if (m.t === 'ola') publicar();
  else if (m.t === 'add') adicionar(m);
  else if (m.t === 'tirar') { E.fila = E.fila.filter(x => !(x.id === m.id && x.dono === m.dono)); publicar(); }
  else if (m.t === 'voto' && ['cantando', 'votacao'].includes(E.fase) && m.dono !== E.atual.dono) votos[m.dono] = Math.min(5, Math.max(1, +m.n || 1));
  else if (m.t === 'mic' && ['cantando', 'votacao'].includes(E.fase) && m.dono === E.atual.dono) notaMic = Math.min(100, Math.max(0, Math.round(+m.nota || 0)));
  else if (m.t === 'midia' && !E.semMidia) juntar(m);
}

// Selfies chegam em pedaços para caber no limite de mensagem
function juntar({ id, i, total, parte, tipo, nome }) {
  if (!(total > 0 && total <= 30 && i >= 0 && i < total) || String(parte).length > 110000) return;
  const p = pedacos[id] ||= { partes: [], n: 0 };
  if (p.partes[i] == null) { p.partes[i] = parte; p.n++; }
  if (p.n < total) return;
  delete pedacos[id];
  if (filaMidia.length < 10) filaMidia.push({ tipo, nome, dado: p.partes.join('') });
  mostrar();
}

function mostrar() {
  if (mostrando || !filaMidia.length) return;
  const { tipo, nome, dado } = filaMidia.shift();
  let d; try { d = tipo === 'quadros' ? JSON.parse(dado) : dado; } catch { return mostrar(); }
  const ok = x => typeof x === 'string' && /^data:(image|video)\/[\w.+-]+[;,]/.test(x);
  if (!(tipo === 'quadros' ? Array.isArray(d) && d.length && d.every(ok) : ok(d))) return mostrar();
  mostrando = true;
  const el = document.createElement(tipo === 'video' ? 'video' : 'img');
  let anim;
  if (tipo === 'video') Object.assign(el, { autoplay: true, loop: true, muted: true, playsInline: true, src: d });
  else if (tipo === 'quadros') {
    const seq = d.concat(d.slice(1, -1).reverse()); let k = 0; el.src = seq[0];
    anim = setInterval(() => el.src = seq[++k % seq.length], 130);
  } else el.src = d;
  const rotulo = document.createElement('b'); rotulo.textContent = String(nome).slice(0, 20);
  $('#midia').replaceChildren(el, rotulo); $('#midia').hidden = false;
  setTimeout(() => { clearInterval(anim); $('#midia').hidden = true; $('#midia').replaceChildren(); mostrando = false; mostrar(); }, 7000);
}

$('#ok').onclick = () => {
  aberto = true; $('#abrir').hidden = true;
  document.documentElement.requestFullscreen?.().catch(() => {});
  if (E.fase === 'espera') proxima();
};
$('#ja').onclick = tocar;
$('#pular').onclick = () => E.fase === 'cantando' ? votar() : proxima();
$('#pausaMidia').onclick = () => { E.semMidia = !E.semMidia; if (E.semMidia) filaMidia = []; publicar(); };
$('#encerrar').onclick = () => {
  if (!confirm('Encerrar a festa e apagar fila e ranking?')) return;
  try { localStorage.removeItem('cantaai-tv'); } catch {}
  location.reload();
};
$('#fila').onclick = e => { const id = e.target.dataset.tirar; if (id) { E.fila = E.fila.filter(x => x.id !== id); publicar(); } };

const link = new URL('cel.html?s=' + E.sala, location.href).href;
$('#codigo').textContent = E.sala;
if (window.QRCode) new QRCode($('#qr'), { text: link, width: 300, height: 300 });
else $('#qr').textContent = link;
setInterval(publicar, 5000);
publicar();
