const eu = ler('cantaai-eu', null) || { id: uid(), nome: '' };
let enviar, E = null, visto = 0, mic = null, votou = null;

$('#nome').value = eu.nome;
$('#sala').value = new URLSearchParams(location.search).get('s') || '';
if ($('#sala').value) $('#sala').hidden = true;

$('#entrar').onsubmit = ev => {
  ev.preventDefault();
  eu.nome = $('#nome').value.trim(); if (!eu.nome) return;
  gravar('cantaai-eu', eu);
  $('#entrar').hidden = true; $('#festa').hidden = false;
  enviar = conectar($('#sala').value.trim().toLowerCase(), receber, ok => ok && enviar?.({ t: 'ola' }));
  setInterval(() => {
    if (Date.now() - visto > 12000) { $('#status').textContent = 'Sem sinal da TV. Confira o código e se ela está aberta.'; enviar({ t: 'ola' }); }
  }, 3000);
};

function receber(m) {
  if (m.t !== 'estado') return;
  E = m; visto = Date.now();
  $('#status').textContent = `Você está na festa, ${eu.nome}!`;
  const a = E.atual, minha = a?.dono === eu.id;
  $('#agora').textContent = a ? (minha ? '🎤 É a sua vez!' : `🎤 ${a.nome}`) : 'Palco livre';
  $('#agoraMusica').textContent = a?.titulo || '';
  const noPalco = ['intro', 'cantando'].includes(E.fase);
  $('#micArea').hidden = !(minha && (noPalco || mic));
  if (mic && (!minha || E.fase !== 'cantando' && E.fase !== 'intro')) desligarMic();
  $('#votoArea').hidden = !(a && !minha && ['cantando', 'votacao'].includes(E.fase) && votou !== a.id);
  const meus = E.fila.filter(x => x.dono === eu.id).length;
  $('#conta').textContent = `(${meus} de 3 na fila)`;
  $('#fila').innerHTML = E.fila.map((x, i) => `<li class="ticket"><b>${i + 1}</b><div>${esc(x.titulo)}<small>${esc(x.nome)}</small></div>${x.dono === eu.id ? `<button class="claro" data-tirar="${esc(x.id)}" aria-label="Sair da fila">✕</button>` : ''}</li>`).join('') || '<li class="ticket">Ninguém esperando</li>';
  $('#ranking').innerHTML = E.ranking.slice(0, 10).map((r, i) => `<li class="ticket"><b>${i + 1}</b><div>${esc(r.nome)}<small>${esc(r.titulo)}</small></div><strong>${r.nota}</strong></li>`).join('') || '<li class="ticket">Sem notas ainda</li>';
  $('#selfie').hidden = E.semMidia;
}

$('#procurar').onclick = () => window.open('https://www.youtube.com/results?search_query=' + encodeURIComponent($('#busca').value + ' karaoke'), '_blank');

$('#pedir').onsubmit = ev => {
  ev.preventDefault();
  const video = idYoutube($('#link').value);
  const aviso = t => $('#aviso').textContent = t;
  if (!video) return aviso('Link inválido. Copie o link do vídeo no YouTube.');
  if (Date.now() - visto > 12000) return aviso('A TV não está respondendo.');
  if (E.fila.filter(x => x.dono === eu.id).length >= 3) return aviso('Você já tem 3 músicas na fila.');
  enviar({ t: 'add', dono: eu.id, nome: eu.nome, video, titulo: '' });
  $('#link').value = $('#busca').value = ''; aviso('Pedido enviado! 🎶');
};

$('#fila').onclick = e => { const id = e.target.dataset.tirar; if (id) enviar({ t: 'tirar', id, dono: eu.id }); };
$('#votoArea').onclick = e => {
  const n = +e.target.dataset.n; if (!n || !E.atual) return;
  votou = E.atual.id; enviar({ t: 'voto', dono: eu.id, n }); $('#votoArea').hidden = true;
};

// Pontuação: quanto do tempo há voz perto do celular e com que variação de volume
$('#mic').onclick = async () => {
  if (mic) return;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false } });
    const ctx = new AudioContext(), an = ctx.createAnalyser(); an.fftSize = 2048;
    ctx.createMediaStreamSource(stream).connect(an);
    const buf = new Float32Array(an.fftSize), niveis = [];
    let k = 0;
    mic = { stream, ctx, timer: setInterval(() => {
      if (E.fase !== 'cantando') return;
      an.getFloatTimeDomainData(buf);
      niveis.push(Math.sqrt(buf.reduce((s, v) => s + v * v, 0) / buf.length));
      if (++k % 20) return;
      const voz = niveis.filter(v => v > .025);
      const media = voz.reduce((s, v) => s + v, 0) / (voz.length || 1);
      const variacao = Math.sqrt(voz.reduce((s, v) => s + (v - media) ** 2, 0) / (voz.length || 1)) / (media || 1);
      const nota = Math.min(100, voz.length / niveis.length * 80 + Math.min(media / .12, 1) * 10 + Math.min(variacao / .6, 1) * 10);
      enviar({ t: 'mic', dono: eu.id, nota: Math.round(nota) });
    }, 100) };
    $('#micInfo').textContent = 'Microfone ligado. Cante perto do celular!';
  } catch { $('#micInfo').textContent = 'Não consegui usar o microfone. Libere a permissão no navegador.'; }
};
function desligarMic() {
  clearInterval(mic.timer); mic.stream.getTracks().forEach(t => t.stop()); mic.ctx.close(); mic = null;
  $('#micInfo').textContent = '';
}

// Selfie
const espera = ms => new Promise(r => setTimeout(r, ms));
const comoURL = blob => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob); });
let ocupado = false, ultimo = 0;
const avisoMidia = t => $('#avisoMidia').textContent = t;

async function mandar(tipo, dado) {
  const TAM = 100000, total = Math.ceil(dado.length / TAM), id = uid();
  if (total > 30) return avisoMidia('Arquivo grande demais (máx. 2 MB).');
  for (let i = 0; i < total; i++) {
    enviar({ t: 'midia', id, i, total, tipo, nome: eu.nome, parte: dado.slice(i * TAM, (i + 1) * TAM) });
    await espera(200);
  }
  ultimo = Date.now(); avisoMidia('Enviado pra TV! 🎉');
}
const podeMandar = () => !ocupado && Date.now() - ultimo > 15000 || (avisoMidia('Espere alguns segundos.'), false);

document.querySelectorAll('[data-gravar]').forEach(b => b.onclick = async () => {
  if (!podeMandar()) return;
  ocupado = true; let stream; const v = $('#previa');
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 320, height: 320 } });
    v.srcObject = stream; v.hidden = false; await v.play();
    for (let s = 3; s; s--) { avisoMidia(`Prepara… ${s}`); await espera(700); }
    avisoMidia('Gravando! 🔴');
    if (b.dataset.gravar === 'video') {
      const rec = new MediaRecorder(stream, { videoBitsPerSecond: 300000 }), partes = [];
      rec.ondataavailable = e => partes.push(e.data);
      const fim = new Promise(r => rec.onstop = r);
      rec.start(); await espera(3000); rec.stop(); await fim;
      await mandar('video', await comoURL(new Blob(partes, { type: rec.mimeType.split(';')[0] })));
    } else {
      const c = document.createElement('canvas'); c.width = c.height = 240;
      const x = c.getContext('2d'), quadros = [];
      x.translate(240, 0); x.scale(-1, 1);
      for (let i = 0; i < 12; i++) {
        const l = Math.min(v.videoWidth, v.videoHeight);
        x.drawImage(v, (v.videoWidth - l) / 2, (v.videoHeight - l) / 2, l, l, 0, 0, 240, 240);
        quadros.push(c.toDataURL('image/jpeg', .6)); await espera(130);
      }
      await mandar('quadros', JSON.stringify(quadros));
    }
  } catch { avisoMidia('Não consegui usar a câmera. Libere a permissão.'); }
  stream?.getTracks().forEach(t => t.stop()); v.hidden = true; ocupado = false;
});

$('#arquivo').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f || !podeMandar()) return;
  if (f.size > 2e6) return avisoMidia('Arquivo grande demais (máx. 2 MB).');
  ocupado = true; await mandar('imagem', await comoURL(f)); ocupado = false;
};
