# Canta Aí

Karaokê de festa: a TV mostra o QR code, os convidados entram pelo celular sem cadastro.

## Colocar no ar
1. Crie um projeto grátis em supabase.com. Não precisa criar tabela.
2. Em Project Settings > API Keys, copie a URL do projeto e a chave publishable (ou anon).
3. Cole as duas no `config.js`.
4. Suba a pasta para um repositório no GitHub e importe na Vercel (sem build; framework "Other").
5. Abra o endereço na TV (ou no notebook ligado na TV por HDMI) e aperte OK.

## Como funciona
- A TV é quem guarda a fila e o ranking. Deixe a aba dela aberta.
- Nota: 60% microfone do cantor + 40% votos. Sem um deles, vale só o outro.
  O microfone mede presença e variação de voz, não afinação, e pode captar o som da TV.
- Vídeos que bloqueiam reprodução fora do YouTube são pulados.
- Quem tem o código da sala consegue entrar. Compartilhe só com os convidados.
- Câmera e microfone só funcionam em HTTPS (a Vercel já entrega assim).
