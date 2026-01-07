
import { SITE } from './config.js';

const $ = (s, el=document)=> el.querySelector(s);
const $$ = (s, el=document)=> [...el.querySelectorAll(s)];

const SERVICES = [
  { nome: 'Corte Premium', duracao: 40 },
  { nome: 'Barba Clássica', duracao: 30 },
  { nome: 'Corte + Barba', duracao: 70 },
  { nome: 'Sobrancelha', duracao: 15 }
];

const BARBERS = [
  { nome: 'João Silva', id:'joao' },
  { nome: 'Marcos Lima', id:'marcos' },
  { nome: 'Pedro Santos', id:'pedro' }
];

function toMinutes(t){
  const [h,m] = t.split(':').map(Number);
  return h*60+m;
}
function minutesToHHMM(min){
  const h = Math.floor(min/60).toString().padStart(2,'0');
  const m = (min%60).toString().padStart(2,'0');
  return `${h}:${m}`;
}

function getSlots(dateStr, serviceDur){
  const day = new Date(dateStr+'T00:00:00');
  const weekday = day.getDay(); // 0..6
  const abertos = SITE.horarioFuncionamento.diasAbertos;
  if(!abertos.includes(weekday)) return [];
  const start = toMinutes(SITE.horarioFuncionamento.abertura);
  const end = toMinutes(SITE.horarioFuncionamento.fechamento);
  const step = SITE.horarioFuncionamento.duracaoSlotMin;
  let slots = [];
  for(let t=start; t+serviceDur<=end; t+=step){
    slots.push(minutesToHHMM(t));
  }
  return slots;
}

function storageKey(dateStr, barberId){ return `bookings:${dateStr}:${barberId}`; }

function isBooked(dateStr, barberId, startHHMM, serviceDur){
  const key = storageKey(dateStr, barberId);
  const dayBookings = JSON.parse(localStorage.getItem(key) || '[]');
  const start = toMinutes(startHHMM);
  const end = start + serviceDur;
  return dayBookings.some(b => {
    const bs = toMinutes(b.inicio);
    const be = bs + b.duracao;
    return Math.max(start, bs) < Math.min(end, be);
  });
}

function book(dateStr, barberId, inicio, duracao, nome, telefone, email, servico){
  const key = storageKey(dateStr, barberId);
  const arr = JSON.parse(localStorage.getItem(key) || '[]');
  const item = { inicio, duracao, nome, telefone, email, servico, createdAt: new Date().toISOString() };
  arr.push(item);
  localStorage.setItem(key, JSON.stringify(arr));
  return item;
}

function buildICS(dateStr, timeHHMM, duracaoMin, summary){
  const [Y,M,D] = dateStr.split('-').map(Number);
  const [h,m] = timeHHMM.split(':').map(Number);
  const start = new Date(Y, M-1, D, h, m);
  const end = new Date(start.getTime() + duracaoMin*60000);
  function fmt(dt){
    const pad = n=> n.toString().padStart(2,'0');
    const y = dt.getFullYear();
    const mo = pad(dt.getMonth()+1);
    const d = pad(dt.getDate());
    const hh = pad(dt.getHours());
    const mm = pad(dt.getMinutes());
    const ss = '00';
    return `${y}${mo}${d}T${hh}${mm}${ss}`;
  }
  const uid = Math.random().toString(36).slice(2) + '@barbeariapremium';
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Barbearia Premium//PT-BR',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${fmt(new Date())}Z`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${summary}`,
    `LOCATION:${SITE.endereco}`,
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');
  return ics;
}

function downloadFile(filename, content, mime='text/calendar'){
  const blob = new Blob([content], {type: mime});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click();
  a.remove(); URL.revokeObjectURL(url);
}

function fillSelects(){
  const sSel = $('#servico');
  SERVICES.forEach(s=>{
    const opt = document.createElement('option');
    opt.value = s.nome; opt.textContent = `${s.nome}`;
    sSel.appendChild(opt);
  });
  const bSel = $('#barbeiro');
  BARBERS.forEach(b=>{
    const opt = document.createElement('option');
    opt.value = b.id; opt.textContent = b.nome;
    bSel.appendChild(opt);
  });
}

function updateSlots(){
  const servicoNome = $('#servico').value;
  const servico = SERVICES.find(s=>s.nome===servicoNome) || SERVICES[0];
  const barbeiro = $('#barbeiro').value;
  const data = $('#data').value;
  const grid = $('#slotsGrid');
  grid.innerHTML = '';
  if(!data) return;
  const slots = getSlots(data, servico.duracao);
  if(!slots.length){
    grid.innerHTML = '<p class="muted">Fechado neste dia.</p>';
    return;
  }
  slots.forEach(hhmm=>{
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'slot';
    btn.textContent = hhmm;
    if(isBooked(data, barbeiro, hhmm, servico.duracao)){
      btn.disabled = true;
      btn.title = 'Indisponível';
    }
    btn.addEventListener('click', ()=>{
      $$('.slot').forEach(s=>s.classList.remove('selected'));
      btn.classList.add('selected');
      btn.dataset.value = hhmm;
    });
    grid.appendChild(btn);
  });
}

function prefillFromQuery(){
  const url = new URL(location.href);
  const serv = url.searchParams.get('servico');
  if(serv){
    const found = SERVICES.find(s=>s.nome===serv);
    if(found){ $('#servico').value = serv; }
  }
}

document.addEventListener('DOMContentLoaded', ()=>{
  fillSelects();
  prefillFromQuery();
  const today = new Date(); today.setDate(today.getDate()+1);
  $('#data').min = today.toISOString().slice(0,10);
  ['change','input'].forEach(ev=>{
    $('#servico').addEventListener(ev, updateSlots);
    $('#barbeiro').addEventListener(ev, updateSlots);
    $('#data').addEventListener(ev, updateSlots);
  });
  updateSlots();

  $('#bookingForm').addEventListener('submit', (e)=>{
    e.preventDefault();
    const servicoNome = $('#servico').value;
    const servico = SERVICES.find(s=>s.nome===servicoNome) || SERVICES[0];
    const barbeiroId = $('#barbeiro').value;
    const barbeiroNome = BARBERS.find(b=>b.id===barbeiroId)?.nome || '';
    const data = $('#data').value;
    const slotEl = $('.slot.selected');
    const inicio = slotEl?.dataset.value;
    const nome = $('#nome').value.trim();
    const telefone = $('#telefone').value.trim();
    const email = $('#email').value.trim();
    const aceite = $('#aceite').checked;
    const fb = $('#feedback');

    if(!inicio){ fb.className='feedback error'; fb.textContent='Selecione um horário.'; return; }
    if(!aceite){ fb.className='feedback error'; fb.textContent='É necessário aceitar os termos.'; return; }

    if(isBooked(data, barbeiroId, inicio, servico.duracao)){
      fb.className='feedback error'; fb.textContent='Ops! O horário acabou de ficar indisponível.'; updateSlots(); return;
    }

    // Salva no "banco" local (LocalStorage)
    book(data, barbeiroId, inicio, servico.duracao, nome, telefone, email, servicoNome);

    // Gera arquivo ICS
    const resumo = `${servicoNome} com ${barbeiroNome}`;
    const ics = buildICS(data, inicio, servico.duracao, resumo);
    downloadFile('agendamento.ics', ics);

    // Abre WhatsApp com confirmação (opcional)
    const msg = encodeURIComponent(
      `Olá! Sou ${nome}. Agendei ${servicoNome} com ${barbeiroNome} para ${data} às ${inicio}. Meu contato: ${telefone} (${email||'sem e-mail'}).`
    );
    const phone = SITE.telefoneWhatsApp.replace(/[^\d]/g,'');
    const wa = `https://wa.me/${phone}?text=${msg}`;

    fb.className='feedback success';
    fb.innerHTML = `Agendamento confirmado! <a class="btn btn-primary" href="${wa}" target="_blank" rel="noopener">Confirmar no WhatsApp</a>`;

    updateSlots(); // reflete indisponibilidade imediata
  });
});
