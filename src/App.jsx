/* eslint-disable */
import { useState, useEffect, useRef, useCallback } from "react";

// - CONSTANTS -

const SK_EVENTS  = "agd_events_v3";
const SK_TASKS   = "agd_tasks_v3";
const SK_NOTES   = "agd_notes_v3";

const CATS = [
  { id:"trabalho",   label:"Trabalho",   color:"#6366f1", bg:"#eef2ff" },
  { id:"saude",      label:"Saude",      color:"#10b981", bg:"#ecfdf5" },
  { id:"pessoal",    label:"Pessoal",    color:"#f59e0b", bg:"#fffbeb" },
  { id:"familia",    label:"Familia",    color:"#ef4444", bg:"#fef2f2" },
  { id:"financeiro", label:"Financeiro", color:"#8b5cf6", bg:"#f5f3ff" },
  { id:"outro",      label:"Outro",      color:"#64748b", bg:"#f8fafc" },
];
const PRIS = [
  { id:"alta",  label:"Alta",  color:"#ef4444", num:1 },
  { id:"media", label:"Media", color:"#f59e0b", num:2 },
  { id:"baixa", label:"Baixa", color:"#10b981", num:3 },
];
const RECS = [
  { id:"none",    label:"Sem recorrencia" },
  { id:"daily",   label:"Diario" },
  { id:"weekly",  label:"Semanal" },
  { id:"monthly", label:"Mensal" },
];
const WD = ["Dom","Seg","Ter","Qua","Qui","Sex","Sab"];
const MN = ["Janeiro","Fevereiro","Marco","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];

// - UTILS -

const genId  = () => Date.now().toString(36) + Math.random().toString(36).slice(2);
const toDS   = (d) => d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
const fmtDate = (s) => { const d=new Date(s+"T12:00:00"); return String(d.getDate()).padStart(2,"0")+"/"+String(d.getMonth()+1).padStart(2,"0")+"/"+d.getFullYear(); };
const getCat = (id) => CATS.find(c=>c.id===id)||CATS[5];
const getPri = (id) => PRIS.find(p=>p.id===id)||PRIS[1];

const store = {
  load: (key) => { try { return JSON.parse(localStorage.getItem(key))||[]; } catch(e) { return []; } },
  save: (key,data) => { try { localStorage.setItem(key,JSON.stringify(data)); } catch(e) {} },
};

function expand(events, from, to) {
  const res=[], f=new Date(from+"T00:00:00"), t=new Date(to+"T23:59:59");
  events.forEach(ev => {
    const ed=new Date(ev.date+"T00:00:00");
    if (!ev.recurrence||ev.recurrence==="none") {
      if (ed>=f&&ed<=t) res.push({...ev});
    } else {
      let cur=new Date(ed), lim=0;
      while(cur<=t&&lim<400){ lim++;
        if(cur>=f) res.push({...ev,date:toDS(cur)});
        if(ev.recurrence==="daily") cur.setDate(cur.getDate()+1);
        else if(ev.recurrence==="weekly") cur.setDate(cur.getDate()+7);
        else if(ev.recurrence==="monthly") cur.setMonth(cur.getMonth()+1);
        else break;
      }
    }
  });
  return res;
}

async function callAI(system, user) {
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method:"POST", headers:{"Content-Type":"application/json"},
      body: JSON.stringify({ model:"claude-sonnet-4-20250514", max_tokens:1000, system, messages:[{role:"user",content:user}] })
    });
    const d = await res.json();
    return d.content&&d.content[0] ? d.content[0].text : "";
  } catch(e) { return ""; }
}

async function parseVoiceCmd(text, snap, today) {
  const sys = "Voce e um assistente de agenda em portugues. Hoje e "+today+". Retorne APENAS JSON valido sem markdown. "
    +"Acoes: criar, concluir, reagendar, anotar, outro. "
    +"criar: {\"acao\":\"criar\",\"titulo\":\"X\",\"data\":\"YYYY-MM-DD\",\"hora\":\"HH:MM\",\"categoria\":\"trabalho\",\"prioridade\":\"media\",\"notas\":\"\"} "
    +"concluir: {\"acao\":\"concluir\",\"busca\":\"X\"} "
    +"reagendar: {\"acao\":\"reagendar\",\"busca\":\"X\",\"nova_data\":\"YYYY-MM-DD\"} "
    +"outro: {\"acao\":\"outro\",\"resposta\":\"X\"}";
  const raw = await callAI(sys, "Comando: "+text+" | Agenda: "+snap);
  try { const m=raw.match(/\{[\s\S]*\}/); return m?JSON.parse(m[0]):{acao:"outro",resposta:"Nao entendi."}; }
  catch(e) { return {acao:"outro",resposta:"Tente: Criar reuniao amanha as 10h"}; }
}

// - SHARED STYLES -

const LSt = { fontSize:11, fontWeight:700, color:"#94a3b8", letterSpacing:"0.08em", textTransform:"uppercase" };
const ISt = { width:"100%", padding:"10px 12px", borderRadius:10, border:"2px solid #e2e8f0", background:"#f8fafc", fontSize:14, color:"#1e293b", outline:"none", fontFamily:"inherit", boxSizing:"border-box", marginTop:6 };
const NSt = { background:"#f1f5f9", border:"none", borderRadius:12, width:36, height:36, fontSize:16, cursor:"pointer", color:"#64748b", display:"flex", alignItems:"center", justifyContent:"center", fontWeight:900 };

// - MODAL -

function Modal({ open, onClose, children }) {
  if (!open) return null;
  return (
    <div onClick={e=>e.target===e.currentTarget&&onClose()} style={{position:"fixed",inset:0,zIndex:1000,background:"rgba(0,0,0,0.55)",backdropFilter:"blur(4px)",display:"flex",alignItems:"flex-end",justifyContent:"center"}}>
      <div style={{width:"100%",maxWidth:480,background:"#fff",borderRadius:"24px 24px 0 0",maxHeight:"92vh",overflowY:"auto",boxShadow:"0 -8px 40px rgba(0,0,0,0.18)",animation:"slideUp 0.28s ease"}}>
        {children}
      </div>
    </div>
  );
}

// - VOICE BTN -

function VoiceBtn({ onResult, size, color }) {
  const sz=size||44, cl=color||"#6366f1";
  const [rec,setRec]=useState(false);
  const [err,setErr]=useState("");

  const start=async()=>{
    setErr("");
    // Tenta plugin nativo do Capacitor primeiro (APK)
    try {
      const { SpeechRecognition } = await import("@capacitor-community/speech-recognition");
      const perm = await SpeechRecognition.requestPermissions();
      if (perm.speechRecognition !== "granted") { setErr("Permissao de microfone negada."); return; }
      setRec(true);
      await SpeechRecognition.start({ language:"pt-BR", maxResults:1, popup:false });
      SpeechRecognition.addListener("partialResults", (data) => {
        if (data.matches && data.matches.length > 0) {
          SpeechRecognition.stop();
          setRec(false);
          onResult(data.matches[0]);
        }
      });
      setTimeout(() => { SpeechRecognition.stop(); setRec(false); }, 8000);
      return;
    } catch(e) {}

    // Fallback: Web Speech API (browser/web)
    try {
      const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
      if(!SR){ setErr("Voz nao disponivel."); return; }
      const r=new SR(); r.lang="pt-BR"; r.continuous=false; r.interimResults=false;
      setRec(true); r.start();
      r.onresult=e=>{setRec(false);onResult(e.results[0][0].transcript);};
      r.onerror=()=>{setRec(false);setErr("Erro no microfone.");};
      r.onend=()=>setRec(false);
    } catch(e) { setErr("Voz nao disponivel."); }
  };

  return (
    <div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:2}}>
      <button onClick={start} style={{width:sz,height:sz,borderRadius:sz/2,border:"none",cursor:"pointer",background:rec?"linear-gradient(135deg,#ef4444,#f97316)":"linear-gradient(135deg,"+cl+","+cl+"bb)",color:"#fff",fontSize:Math.round(sz*0.36),display:"flex",alignItems:"center",justifyContent:"center",boxShadow:rec?"0 0 0 6px rgba(239,68,68,0.25)":"0 2px 8px "+cl+"44",transition:"all 0.2s",flexShrink:0}}>
        {rec?"||":"()"}
      </button>
      {err&&<span style={{fontSize:9,color:"#ef4444",textAlign:"center",maxWidth:80}}>{err}</span>}
    </div>
  );
}

// -
// AGENDA TAB
// -

function EventForm({ initial, onSave, onClose, onDelete }) {
  const isEdit=!!(initial&&initial.id);
  const [title,setTitle]=useState(initial?initial.title||"":"");
  const [date,setDate]=useState(initial?initial.date||toDS(new Date()):toDS(new Date()));
  const [time,setTime]=useState(initial?initial.time||"":"");
  const [cat,setCat]=useState(initial?initial.category||"trabalho":"trabalho");
  const [pri,setPri]=useState(initial?initial.priority||"media":"media");
  const [rec,setRec]=useState(initial?initial.recurrence||"none":"none");
  const [notes,setNotes]=useState(initial?initial.notes||"":"");
  const [reminder,setReminder]=useState(initial?initial.reminder||"":"");
  const [image,setImage]=useState(initial?initial.image||null:null);
  const imgRef=useRef();
  const c=getCat(cat);

  const handleImg=e=>{const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=ev=>setImage(ev.target.result);r.readAsDataURL(f);};
  const handleSave=()=>{
    if(!title.trim())return;
    onSave({id:isEdit?initial.id:genId(),title:title.trim(),date,time,category:cat,priority:pri,recurrence:rec,notes,reminder,image,done:initial?initial.done||false:false});
  };

  return (
    <div>
      <div style={{padding:"20px 20px 16px",background:c.color+"18",borderBottom:"1px solid #f1f5f9",borderRadius:"24px 24px 0 0"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
          <span style={{fontSize:17,fontWeight:700,color:"#1e293b"}}>{isEdit?"Editar":"Novo compromisso"}</span>
          <button onClick={onClose} style={{background:"none",border:"none",fontSize:22,cursor:"pointer",color:"#94a3b8"}}>X</button>
        </div>
        <div style={{display:"flex",alignItems:"center",gap:10}}>
          <input value={title} onChange={e=>setTitle(e.target.value)} placeholder="Titulo..." style={{flex:1,fontSize:16,fontWeight:600,border:"none",background:"transparent",outline:"none",color:"#1e293b",fontFamily:"inherit"}}/>
          <VoiceBtn size={32} color={c.color} onResult={t=>setTitle(p=>p?p+" "+t:t)}/>
        </div>
      </div>
      <div style={{padding:"16px 20px",display:"flex",flexDirection:"column",gap:14}}>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
          <div><label style={LSt}>Data</label><input type="date" value={date} onChange={e=>setDate(e.target.value)} style={ISt}/></div>
          <div><label style={LSt}>Hora</label><input type="time" value={time} onChange={e=>setTime(e.target.value)} style={ISt}/></div>
        </div>
        <div>
          <label style={LSt}>Categoria</label>
          <div style={{display:"flex",flexWrap:"wrap",gap:7,marginTop:6}}>
            {CATS.map(c2=>(
              <button key={c2.id} onClick={()=>setCat(c2.id)} style={{padding:"5px 12px",borderRadius:20,border:"2px solid "+(cat===c2.id?c2.color:"#e2e8f0"),background:cat===c2.id?c2.color:"#fff",color:cat===c2.id?"#fff":"#64748b",fontSize:12,fontWeight:600,cursor:"pointer"}}>{c2.label}</button>
            ))}
          </div>
        </div>
        <div>
          <label style={LSt}>Prioridade</label>
          <div style={{display:"flex",gap:8,marginTop:6}}>
            {PRIS.map(p2=>(
              <button key={p2.id} onClick={()=>setPri(p2.id)} style={{flex:1,padding:"8px 4px",borderRadius:12,border:"2px solid "+(pri===p2.id?p2.color:"#e2e8f0"),background:pri===p2.id?p2.color+"18":"#fff",color:pri===p2.id?p2.color:"#94a3b8",fontSize:12,fontWeight:700,cursor:"pointer"}}>{p2.label}</button>
            ))}
          </div>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
          <div><label style={LSt}>Recorrencia</label><select value={rec} onChange={e=>setRec(e.target.value)} style={ISt}>{RECS.map(r2=><option key={r2.id} value={r2.id}>{r2.label}</option>)}</select></div>
          <div><label style={LSt}>Lembrete</label><select value={reminder} onChange={e=>setReminder(e.target.value)} style={ISt}><option value="">Nenhum</option><option value="5">5 min</option><option value="15">15 min</option><option value="30">30 min</option><option value="60">1 hora</option><option value="1440">1 dia</option></select></div>
        </div>
        <div>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <label style={LSt}>Observacoes</label>
            <VoiceBtn size={26} color={c.color} onResult={t=>setNotes(p=>p?p+" "+t:t)}/>
          </div>
          <textarea value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Notas, links, detalhes..." rows={3} style={{...ISt,resize:"vertical",lineHeight:1.5}}/>
        </div>
        <div>
          <label style={LSt}>Imagem</label>
          <div style={{marginTop:6}}>
            {image?(
              <div style={{position:"relative"}}>
                <img src={image} alt="" style={{width:"100%",maxHeight:160,objectFit:"cover",borderRadius:12}}/>
                <button onClick={()=>setImage(null)} style={{position:"absolute",top:6,right:6,background:"rgba(0,0,0,0.6)",color:"#fff",border:"none",borderRadius:20,width:26,height:26,cursor:"pointer"}}>X</button>
              </div>
            ):(
              <button onClick={()=>imgRef.current.click()} style={{width:"100%",padding:12,borderRadius:12,border:"2px dashed #cbd5e1",background:"#f8fafc",color:"#94a3b8",cursor:"pointer",fontSize:13}}>+ Adicionar imagem</button>
            )}
            <input ref={imgRef} type="file" accept="image/*" onChange={handleImg} style={{display:"none"}}/>
          </div>
        </div>
        <div style={{display:"flex",gap:10,marginTop:4}}>
          {onDelete&&<button onClick={onDelete} style={{flex:1,padding:13,borderRadius:14,border:"2px solid #fee2e2",background:"#fff",color:"#ef4444",fontWeight:700,fontSize:13,cursor:"pointer"}}>Excluir</button>}
          <button onClick={handleSave} style={{flex:2,padding:13,borderRadius:14,border:"none",background:c.color,color:"#fff",fontWeight:700,fontSize:14,cursor:"pointer"}}>{isEdit?"Salvar":"Criar"}</button>
        </div>
      </div>
    </div>
  );
}

function EvCard({ ev, onTap, onToggle }) {
  const c=getCat(ev.category), p=getPri(ev.priority);
  return (
    <div onClick={()=>onTap(ev)} style={{background:"#fff",borderRadius:16,padding:"12px 14px",marginBottom:10,display:"flex",alignItems:"center",gap:12,boxShadow:"0 2px 12px rgba(0,0,0,0.06)",borderLeft:"4px solid "+c.color,opacity:ev.done?0.55:1,cursor:"pointer",position:"relative",overflow:"hidden"}}>
      {ev.image&&<div style={{position:"absolute",right:0,top:0,bottom:0,width:60,backgroundImage:"url("+ev.image+")",backgroundSize:"cover",backgroundPosition:"center",opacity:0.15}}/>}
      <button onClick={e=>{e.stopPropagation();onToggle(ev.id);}} style={{width:26,height:26,borderRadius:13,border:"2.5px solid "+(ev.done?c.color:"#cbd5e1"),background:ev.done?c.color:"#fff",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,cursor:"pointer",color:"#fff",fontSize:11,fontWeight:900}}>{ev.done?"v":""}</button>
      <div style={{flex:1,minWidth:0}}>
        <div style={{fontSize:14,fontWeight:700,color:"#1e293b",textDecoration:ev.done?"line-through":"none",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{ev.title}</div>
        <div style={{display:"flex",alignItems:"center",gap:8,marginTop:4,flexWrap:"wrap"}}>
          {ev.time&&<span style={{fontSize:11,color:"#64748b",fontWeight:600}}>{ev.time}</span>}
          <span style={{fontSize:10,fontWeight:700,color:c.color,background:c.bg,padding:"2px 7px",borderRadius:8}}>{c.label}</span>
          <span style={{fontSize:10,color:p.color,fontWeight:700}}>{p.label}</span>
          {ev.recurrence&&ev.recurrence!=="none"&&<span style={{fontSize:10,color:"#94a3b8"}}>rep</span>}
        </div>
      </div>
    </div>
  );
}

function DayView({ events,onTap,onToggle,selDate,setSelDate }) {
  const evs=expand(events,selDate,selDate).sort((a,b)=>(a.time||"99:99").localeCompare(b.time||"99:99"));
  const prev=()=>{const d=new Date(selDate+"T12:00:00");d.setDate(d.getDate()-1);setSelDate(toDS(d));};
  const next=()=>{const d=new Date(selDate+"T12:00:00");d.setDate(d.getDate()+1);setSelDate(toDS(d));};
  const d=new Date(selDate+"T12:00:00");
  return (
    <div>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"0 4px 16px"}}>
        <button onClick={prev} style={NSt}>{"<"}</button>
        <div style={{textAlign:"center"}}>
          <div style={{fontSize:22,fontWeight:800,color:"#1e293b"}}>{selDate===toDS(new Date())?"Hoje":WD[d.getDay()]+" "+d.getDate()}</div>
          <div style={{fontSize:13,color:"#94a3b8"}}>{MN[d.getMonth()]} {d.getFullYear()}</div>
        </div>
        <button onClick={next} style={NSt}>{">"}</button>
      </div>
      {evs.length===0?<div style={{textAlign:"center",padding:"40px 0",color:"#cbd5e1",fontSize:14}}>Nenhum compromisso</div>:evs.map(ev=><EvCard key={ev.id+ev.date} ev={ev} onTap={onTap} onToggle={onToggle}/>)}
    </div>
  );
}

function WeekView({ events,onTap,onToggle,selDate,setSelDate }) {
  const d=new Date(selDate+"T12:00:00"), start=new Date(d);
  start.setDate(d.getDate()-d.getDay());
  const days=Array.from({length:7},(_,i)=>{const dd=new Date(start);dd.setDate(start.getDate()+i);return dd;});
  const wEvs=expand(events,toDS(days[0]),toDS(days[6]));
  const today=toDS(new Date());
  const prev=()=>{const dd=new Date(selDate+"T12:00:00");dd.setDate(dd.getDate()-7);setSelDate(toDS(dd));};
  const next=()=>{const dd=new Date(selDate+"T12:00:00");dd.setDate(dd.getDate()+7);setSelDate(toDS(dd));};
  return (
    <div>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"0 4px 14px"}}>
        <button onClick={prev} style={NSt}>{"<"}</button>
        <span style={{fontSize:15,fontWeight:700,color:"#1e293b"}}>{days[0].getDate()} a {days[6].getDate()} de {MN[days[6].getMonth()]}</span>
        <button onClick={next} style={NSt}>{">"}</button>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",gap:4,marginBottom:16}}>
        {days.map(day=>{
          const ds=toDS(day),cnt=wEvs.filter(e=>e.date===ds).length,isSel=ds===selDate,isTod=ds===today;
          return (
            <button key={ds} onClick={()=>setSelDate(ds)} style={{display:"flex",flexDirection:"column",alignItems:"center",padding:"8px 4px",borderRadius:14,border:"none",background:isSel?"#6366f1":isTod?"#eef2ff":"#fff",cursor:"pointer"}}>
              <span style={{fontSize:10,fontWeight:600,color:isSel?"#c7d2fe":"#94a3b8"}}>{WD[day.getDay()]}</span>
              <span style={{fontSize:16,fontWeight:800,color:isSel?"#fff":isTod?"#6366f1":"#1e293b",marginTop:2}}>{day.getDate()}</span>
              {cnt>0&&<div style={{width:5,height:5,borderRadius:3,background:isSel?"#c7d2fe":"#6366f1",marginTop:4}}/>}
            </button>
          );
        })}
      </div>
      {wEvs.filter(e=>e.date===selDate).sort((a,b)=>(a.time||"99:99").localeCompare(b.time||"99:99")).map(ev=><EvCard key={ev.id+ev.date} ev={ev} onTap={onTap} onToggle={onToggle}/>)}
      {wEvs.filter(e=>e.date===selDate).length===0&&<div style={{textAlign:"center",padding:"32px 0",color:"#cbd5e1",fontSize:13}}>Nenhum compromisso</div>}
    </div>
  );
}

function MonthView({ events,selDate,setSelDate,onTap,onToggle }) {
  const d=new Date(selDate+"T12:00:00"),year=d.getFullYear(),month=d.getMonth();
  const firstDay=new Date(year,month,1).getDay(), dim=new Date(year,month+1,0).getDate();
  const today=toDS(new Date());
  const from=year+"-"+String(month+1).padStart(2,"0")+"-01";
  const to=year+"-"+String(month+1).padStart(2,"0")+"-"+String(dim).padStart(2,"0");
  const mEvs=expand(events,from,to);
  const prev=()=>{setSelDate(toDS(new Date(year,month-1,1)));};
  const next=()=>{setSelDate(toDS(new Date(year,month+1,1)));};
  const cells=Array(firstDay).fill(null).concat(Array.from({length:dim},(_,i)=>i+1));
  const selEvs=mEvs.filter(e=>e.date===selDate).sort((a,b)=>(a.time||"99:99").localeCompare(b.time||"99:99"));
  return (
    <div>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"0 4px 14px"}}>
        <button onClick={prev} style={NSt}>{"<"}</button>
        <span style={{fontSize:16,fontWeight:800,color:"#1e293b"}}>{MN[month]} {year}</span>
        <button onClick={next} style={NSt}>{">"}</button>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",gap:2,marginBottom:4}}>
        {WD.map(w=><div key={w} style={{textAlign:"center",fontSize:10,fontWeight:700,color:"#94a3b8",padding:"4px 0"}}>{w}</div>)}
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",gap:2,marginBottom:16}}>
        {cells.map((day,i)=>{
          if(!day) return <div key={"e"+i}/>;
          const ds=year+"-"+String(month+1).padStart(2,"0")+"-"+String(day).padStart(2,"0");
          const evs2=mEvs.filter(e=>e.date===ds),isSel=ds===selDate,isTod=ds===today;
          const colors=Array.from(new Set(evs2.map(e=>e.category))).slice(0,3);
          return (
            <button key={ds} onClick={()=>setSelDate(ds)} style={{padding:"6px 2px",borderRadius:10,border:"none",background:isSel?"#6366f1":isTod?"#eef2ff":"transparent",cursor:"pointer",display:"flex",flexDirection:"column",alignItems:"center",minHeight:44}}>
              <span style={{fontSize:13,fontWeight:700,color:isSel?"#fff":isTod?"#6366f1":"#374151"}}>{day}</span>
              <div style={{display:"flex",gap:2,marginTop:3}}>{colors.map(cid=><div key={cid} style={{width:5,height:5,borderRadius:3,background:getCat(cid).color}}/>)}</div>
            </button>
          );
        })}
      </div>
      <div style={{fontSize:12,fontWeight:700,color:"#94a3b8",marginBottom:10,textTransform:"uppercase",letterSpacing:"0.08em"}}>{selEvs.length} compromisso{selEvs.length!==1?"s":""} - {fmtDate(selDate)}</div>
      {selEvs.map(ev=><EvCard key={ev.id+ev.date} ev={ev} onTap={onTap} onToggle={onToggle}/>)}
      {selEvs.length===0&&<div style={{textAlign:"center",padding:"24px 0",color:"#e2e8f0",fontSize:13}}>Nenhum compromisso</div>}
    </div>
  );
}

// -
// TAREFAS TAB
// -

function TaskForm({ initial, onSave, onClose, onDelete }) {
  const isEdit=!!(initial&&initial.id);
  const [text, setText] = useState(initial?initial.text||"":"");
  const [pri,  setPri]  = useState(initial?initial.priority||"media":"media");
  const [notes,setNotes]= useState(initial?initial.notes||"":"");
  const [due,  setDue]  = useState(initial?initial.due||"":"");

  const handleSave = () => {
    if (!text.trim()) return;
    onSave({ id:isEdit?initial.id:genId(), text:text.trim(), priority:pri, notes, due, done:initial?initial.done||false:false, createdAt:initial?initial.createdAt:toDS(new Date()) });
  };

  return (
    <div>
      <div style={{padding:"20px 20px 16px",background:"#f0fdf4",borderBottom:"1px solid #f1f5f9",borderRadius:"24px 24px 0 0"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
          <span style={{fontSize:17,fontWeight:700,color:"#1e293b"}}>{isEdit?"Editar tarefa":"Nova tarefa"}</span>
          <button onClick={onClose} style={{background:"none",border:"none",fontSize:22,cursor:"pointer",color:"#94a3b8"}}>X</button>
        </div>
        <div style={{display:"flex",alignItems:"center",gap:10}}>
          <input value={text} onChange={e=>setText(e.target.value)} placeholder="O que precisa ser feito?" style={{flex:1,fontSize:16,fontWeight:600,border:"none",background:"transparent",outline:"none",color:"#1e293b",fontFamily:"inherit"}}/>
          <VoiceBtn size={32} color="#10b981" onResult={t=>setText(p2=>p2?p2+" "+t:t)}/>
        </div>
      </div>
      <div style={{padding:"16px 20px",display:"flex",flexDirection:"column",gap:14}}>
        <div>
          <label style={LSt}>Prioridade</label>
          <div style={{display:"flex",gap:8,marginTop:6}}>
            {PRIS.map(p2=>(
              <button key={p2.id} onClick={()=>setPri(p2.id)} style={{flex:1,padding:"10px 4px",borderRadius:12,border:"2px solid "+(pri===p2.id?p2.color:"#e2e8f0"),background:pri===p2.id?p2.color+"18":"#fff",color:pri===p2.id?p2.color:"#94a3b8",fontSize:13,fontWeight:700,cursor:"pointer"}}>
                {p2.id==="alta"?"!!! "+p2.label:p2.id==="media"?"!! "+p2.label:"! "+p2.label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label style={LSt}>Prazo (opcional)</label>
          <input type="date" value={due} onChange={e=>setDue(e.target.value)} style={ISt}/>
        </div>
        <div>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <label style={LSt}>Observacoes</label>
            <VoiceBtn size={26} color="#10b981" onResult={t=>setNotes(p2=>p2?p2+" "+t:t)}/>
          </div>
          <textarea value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Detalhes adicionais..." rows={3} style={{...ISt,resize:"vertical",lineHeight:1.5}}/>
        </div>
        <div style={{display:"flex",gap:10,marginTop:4}}>
          {onDelete&&<button onClick={onDelete} style={{flex:1,padding:13,borderRadius:14,border:"2px solid #fee2e2",background:"#fff",color:"#ef4444",fontWeight:700,fontSize:13,cursor:"pointer"}}>Excluir</button>}
          <button onClick={handleSave} style={{flex:2,padding:13,borderRadius:14,border:"none",background:"#10b981",color:"#fff",fontWeight:700,fontSize:14,cursor:"pointer"}}>{isEdit?"Salvar":"Criar tarefa"}</button>
        </div>
      </div>
    </div>
  );
}

function TaskCard({ task, onTap, onToggle }) {
  const p = getPri(task.priority);
  const isOverdue = task.due && !task.done && task.due < toDS(new Date());
  return (
    <div onClick={()=>onTap(task)} style={{background:"#fff",borderRadius:16,padding:"13px 14px",marginBottom:10,display:"flex",alignItems:"flex-start",gap:12,boxShadow:"0 2px 12px rgba(0,0,0,0.06)",borderLeft:"4px solid "+p.color,opacity:task.done?0.5:1,cursor:"pointer"}}>
      <button onClick={e=>{e.stopPropagation();onToggle(task.id);}} style={{width:24,height:24,borderRadius:12,border:"2.5px solid "+(task.done?p.color:"#cbd5e1"),background:task.done?p.color:"#fff",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,cursor:"pointer",color:"#fff",fontSize:11,fontWeight:900,marginTop:1}}>
        {task.done?"v":""}
      </button>
      <div style={{flex:1,minWidth:0}}>
        <div style={{fontSize:14,fontWeight:700,color:"#1e293b",textDecoration:task.done?"line-through":"none",lineHeight:1.4}}>{task.text}</div>
        <div style={{display:"flex",alignItems:"center",gap:8,marginTop:5,flexWrap:"wrap"}}>
          <span style={{fontSize:10,fontWeight:800,color:p.color,background:p.color+"15",padding:"2px 8px",borderRadius:8}}>
            {task.priority==="alta"?"!!! "+p.label:task.priority==="media"?"!! "+p.label:"! "+p.label}
          </span>
          {task.due&&<span style={{fontSize:10,fontWeight:600,color:isOverdue?"#ef4444":"#64748b"}}>{isOverdue?"Atrasada: ":""}{fmtDate(task.due)}</span>}
          {task.notes&&<span style={{fontSize:10,color:"#94a3b8"}}>nota</span>}
        </div>
      </div>
    </div>
  );
}

function TasksTab({ tasks, setTasks, showToast }) {
  const [formOpen, setFormOpen] = useState(false);
  const [editTask, setEditTask] = useState(null);
  const [filter, setFilter]     = useState("pendente"); // pendente | concluida | todas
  const [detailTask, setDetailTask] = useState(null);

  const doSave = (t) => {
    setTasks(prev => prev.find(x=>x.id===t.id) ? prev.map(x=>x.id===t.id?t:x) : [...prev,t]);
    setFormOpen(false); setEditTask(null); setDetailTask(null);
    showToast(t.text);
  };
  const doDelete = (id) => {
    setTasks(prev=>prev.filter(x=>x.id!==id));
    setFormOpen(false); setEditTask(null); setDetailTask(null);
    showToast("Tarefa excluida","#ef4444");
  };
  const doToggle = (id) => setTasks(prev=>prev.map(t=>t.id===id?{...t,done:!t.done,doneAt:!t.done?toDS(new Date()):null}:t));

  const sorted = [...tasks].sort((a,b)=>{
    if (a.done!==b.done) return a.done?1:-1;
    return (getPri(a.priority).num||2)-(getPri(b.priority).num||2);
  });
  const visible = sorted.filter(t => filter==="todas" ? true : filter==="pendente" ? !t.done : t.done);
  const pending = tasks.filter(t=>!t.done).length;
  const done    = tasks.filter(t=>t.done).length;

  return (
    <div>
      {/* Stats */}
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:10,marginBottom:16}}>
        {[
          {label:"Pendentes", val:pending, color:"#f59e0b"},
          {label:"Concluidas",val:done,    color:"#10b981"},
          {label:"Total",     val:tasks.length, color:"#6366f1"},
        ].map(s=>(
          <div key={s.label} style={{background:"#fff",borderRadius:14,padding:"12px 10px",textAlign:"center",boxShadow:"0 2px 8px rgba(0,0,0,0.05)"}}>
            <div style={{fontSize:22,fontWeight:900,color:s.color}}>{s.val}</div>
            <div style={{fontSize:10,fontWeight:700,color:"#94a3b8",textTransform:"uppercase",marginTop:2}}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Filter */}
      <div style={{display:"flex",gap:6,marginBottom:16,background:"#f1f5f9",borderRadius:12,padding:3}}>
        {[["pendente","Pendentes"],["concluida","Concluidas"],["todas","Todas"]].map(([k,l])=>(
          <button key={k} onClick={()=>setFilter(k)} style={{flex:1,padding:"7px 4px",borderRadius:9,border:"none",background:filter===k?"#fff":"transparent",color:filter===k?"#1e293b":"#94a3b8",fontWeight:700,fontSize:12,cursor:"pointer",transition:"all 0.15s"}}>{l}</button>
        ))}
      </div>

      {visible.length===0 && (
        <div style={{textAlign:"center",padding:"40px 0",color:"#cbd5e1"}}>
          <div style={{fontSize:36,marginBottom:8}}>-</div>
          <div style={{fontSize:13}}>{filter==="pendente"?"Nenhuma tarefa pendente":"Nenhuma tarefa aqui"}</div>
        </div>
      )}
      {visible.map(t=><TaskCard key={t.id} task={t} onTap={setDetailTask} onToggle={doToggle}/>)}

      {/* FAB */}
      <button onClick={()=>{setEditTask(null);setFormOpen(true);}} style={{position:"fixed",bottom:28,right:20,width:58,height:58,borderRadius:29,background:"linear-gradient(135deg,#10b981,#059669)",border:"none",color:"#fff",fontSize:28,cursor:"pointer",boxShadow:"0 8px 28px rgba(16,185,129,0.5)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:100}}>+</button>

      {/* Create/Edit Modal */}
      <Modal open={formOpen||!!editTask} onClose={()=>{setFormOpen(false);setEditTask(null);}}>
        <TaskForm initial={editTask||{}} onSave={doSave} onDelete={editTask?()=>doDelete(editTask.id):undefined} onClose={()=>{setFormOpen(false);setEditTask(null);}}/>
      </Modal>

      {/* Detail Modal */}
      <Modal open={!!detailTask&&!editTask} onClose={()=>setDetailTask(null)}>
        {detailTask&&(()=>{
          const p=getPri(detailTask.priority);
          const isOverdue=detailTask.due&&!detailTask.done&&detailTask.due<toDS(new Date());
          return (
            <div>
              <div style={{padding:"20px 20px 16px",background:p.color+"18",borderRadius:"24px 24px 0 0",borderBottom:"1px solid #f1f5f9"}}>
                <div style={{display:"flex",justifyContent:"space-between"}}>
                  <div style={{flex:1}}>
                    <div style={{fontSize:17,fontWeight:800,color:"#1e293b",lineHeight:1.3}}>{detailTask.text}</div>
                    <div style={{display:"flex",gap:8,marginTop:8,flexWrap:"wrap"}}>
                      <span style={{background:p.color,color:"#fff",fontSize:11,fontWeight:700,padding:"3px 9px",borderRadius:8}}>{p.label}</span>
                      {detailTask.due&&<span style={{fontSize:11,color:isOverdue?"#ef4444":"#64748b",fontWeight:600}}>Prazo: {fmtDate(detailTask.due)}</span>}
                    </div>
                  </div>
                  <button onClick={()=>setDetailTask(null)} style={{background:"none",border:"none",fontSize:20,cursor:"pointer",color:"#94a3b8"}}>X</button>
                </div>
              </div>
              <div style={{padding:"16px 20px 24px",display:"flex",flexDirection:"column",gap:12}}>
                {detailTask.notes&&<div style={{background:"#f8fafc",borderRadius:12,padding:12}}><div style={{fontSize:11,fontWeight:700,color:"#94a3b8",marginBottom:6,textTransform:"uppercase"}}>Observacoes</div><div style={{fontSize:13,color:"#374151",lineHeight:1.6,whiteSpace:"pre-wrap"}}>{detailTask.notes}</div></div>}
                {detailTask.doneAt&&<div style={{fontSize:12,color:"#94a3b8"}}>Concluida em: {fmtDate(detailTask.doneAt)}</div>}
                <button onClick={()=>doToggle(detailTask.id)} style={{padding:13,borderRadius:12,border:"2px solid "+p.color,background:detailTask.done?"#fff":p.color,color:detailTask.done?p.color:"#fff",fontWeight:700,fontSize:14,cursor:"pointer"}}>{detailTask.done?"Reabrir tarefa":"Marcar como feita"}</button>
                <button onClick={()=>{setEditTask(detailTask);setDetailTask(null);}} style={{padding:13,borderRadius:12,border:"2px solid #e2e8f0",background:"#fff",color:"#374151",fontWeight:700,fontSize:13,cursor:"pointer"}}>Editar</button>
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}

// -
// REUNIOES TAB
// -

function NoteForm({ initial, onSave, onClose, onDelete }) {
  const isEdit=!!(initial&&initial.id);
  const [title, setTitle]   = useState(initial?initial.title||"":"");
  const [date,  setDate]    = useState(initial?initial.date||toDS(new Date()):toDS(new Date()));
  const [body,  setBody]    = useState(initial?initial.body||"":"");
  const [actions, setActions] = useState(initial?initial.actions||[]:[]);
  const [newAction, setNewAction] = useState("");
  const [newActionPri, setNewActionPri] = useState("media");

  const addAction = () => {
    if (!newAction.trim()) return;
    setActions(prev=>[...prev,{id:genId(),text:newAction.trim(),priority:newActionPri,done:false}]);
    setNewAction(""); setNewActionPri("media");
  };
  const removeAction = (id) => setActions(prev=>prev.filter(a=>a.id!==id));
  const toggleAction = (id) => setActions(prev=>prev.map(a=>a.id===id?{...a,done:!a.done}:a));

  const handleSave = () => {
    if (!title.trim()) return;
    onSave({id:isEdit?initial.id:genId(),title:title.trim(),date,body,actions,createdAt:initial?initial.createdAt:toDS(new Date())});
  };

  return (
    <div>
      <div style={{padding:"20px 20px 16px",background:"#faf5ff",borderBottom:"1px solid #f1f5f9",borderRadius:"24px 24px 0 0"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
          <span style={{fontSize:17,fontWeight:700,color:"#1e293b"}}>{isEdit?"Editar reuniao":"Nova reuniao"}</span>
          <button onClick={onClose} style={{background:"none",border:"none",fontSize:22,cursor:"pointer",color:"#94a3b8"}}>X</button>
        </div>
        <div style={{display:"flex",alignItems:"center",gap:10}}>
          <input value={title} onChange={e=>setTitle(e.target.value)} placeholder="Titulo da reuniao..." style={{flex:1,fontSize:16,fontWeight:600,border:"none",background:"transparent",outline:"none",color:"#1e293b",fontFamily:"inherit"}}/>
          <VoiceBtn size={32} color="#8b5cf6" onResult={t=>setTitle(p=>p?p+" "+t:t)}/>
        </div>
      </div>
      <div style={{padding:"16px 20px",display:"flex",flexDirection:"column",gap:14}}>
        <div><label style={LSt}>Data</label><input type="date" value={date} onChange={e=>setDate(e.target.value)} style={ISt}/></div>

        <div>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <label style={LSt}>Anotacoes da reuniao</label>
            <VoiceBtn size={26} color="#8b5cf6" onResult={t=>setBody(p=>p?p+"\n"+t:t)}/>
          </div>
          <textarea value={body} onChange={e=>setBody(e.target.value)} placeholder="O que foi discutido, decisoes, pontos importantes..." rows={5} style={{...ISt,resize:"vertical",lineHeight:1.6}}/>
        </div>

        <div>
          <label style={LSt}>Acoes / Follow-ups</label>
          <div style={{marginTop:8,display:"flex",flexDirection:"column",gap:6}}>
            {actions.map(a=>{
              const p2=getPri(a.priority);
              return (
                <div key={a.id} style={{display:"flex",alignItems:"center",gap:8,background:a.done?"#f8fafc":"#fff",borderRadius:10,padding:"8px 10px",border:"1px solid #e2e8f0"}}>
                  <button onClick={()=>toggleAction(a.id)} style={{width:20,height:20,borderRadius:10,border:"2px solid "+(a.done?p2.color:"#cbd5e1"),background:a.done?p2.color:"#fff",flexShrink:0,cursor:"pointer",color:"#fff",fontSize:10,fontWeight:900,display:"flex",alignItems:"center",justifyContent:"center"}}>{a.done?"v":""}</button>
                  <span style={{flex:1,fontSize:13,color:"#1e293b",textDecoration:a.done?"line-through":"none",lineHeight:1.3}}>{a.text}</span>
                  <span style={{fontSize:10,fontWeight:700,color:p2.color,background:p2.color+"15",padding:"2px 7px",borderRadius:6}}>{p2.label}</span>
                  <button onClick={()=>removeAction(a.id)} style={{background:"none",border:"none",color:"#cbd5e1",fontSize:16,cursor:"pointer",lineHeight:1,padding:0}}>x</button>
                </div>
              );
            })}
            {/* Add action */}
            <div style={{display:"flex",gap:8,marginTop:4}}>
              <input value={newAction} onChange={e=>setNewAction(e.target.value)} onKeyDown={e=>e.key==="Enter"&&addAction()} placeholder="+ Adicionar acao..." style={{flex:1,padding:"8px 12px",borderRadius:10,border:"2px solid #e2e8f0",background:"#f8fafc",fontSize:13,color:"#1e293b",outline:"none",fontFamily:"inherit"}}/>
              <select value={newActionPri} onChange={e=>setNewActionPri(e.target.value)} style={{padding:"8px 8px",borderRadius:10,border:"2px solid #e2e8f0",background:"#f8fafc",fontSize:12,color:"#64748b",outline:"none",fontFamily:"inherit"}}>
                {PRIS.map(p2=><option key={p2.id} value={p2.id}>{p2.label}</option>)}
              </select>
              <button onClick={addAction} style={{padding:"8px 14px",borderRadius:10,border:"none",background:"#8b5cf6",color:"#fff",fontWeight:700,fontSize:13,cursor:"pointer"}}>+</button>
            </div>
          </div>
        </div>

        <div style={{display:"flex",gap:10,marginTop:4}}>
          {onDelete&&<button onClick={onDelete} style={{flex:1,padding:13,borderRadius:14,border:"2px solid #fee2e2",background:"#fff",color:"#ef4444",fontWeight:700,fontSize:13,cursor:"pointer"}}>Excluir</button>}
          <button onClick={handleSave} style={{flex:2,padding:13,borderRadius:14,border:"none",background:"#8b5cf6",color:"#fff",fontWeight:700,fontSize:14,cursor:"pointer"}}>{isEdit?"Salvar":"Registrar reuniao"}</button>
        </div>
      </div>
    </div>
  );
}

function NoteCard({ note, onTap }) {
  const pendingActions = note.actions.filter(a=>!a.done).length;
  return (
    <div onClick={()=>onTap(note)} style={{background:"#fff",borderRadius:16,padding:"14px 16px",marginBottom:10,boxShadow:"0 2px 12px rgba(0,0,0,0.06)",borderLeft:"4px solid #8b5cf6",cursor:"pointer"}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:8}}>
        <div style={{flex:1}}>
          <div style={{fontSize:14,fontWeight:700,color:"#1e293b",lineHeight:1.3}}>{note.title}</div>
          <div style={{fontSize:12,color:"#94a3b8",marginTop:4}}>{fmtDate(note.date)}</div>
        </div>
        {pendingActions>0&&(
          <div style={{background:"#8b5cf6",color:"#fff",fontSize:10,fontWeight:800,padding:"3px 8px",borderRadius:10,flexShrink:0}}>{pendingActions} pendente{pendingActions!==1?"s":""}</div>
        )}
      </div>
      {note.body&&<div style={{fontSize:12,color:"#64748b",marginTop:8,lineHeight:1.5,overflow:"hidden",display:"-webkit-box",WebkitLineClamp:2,WebkitBoxOrient:"vertical"}}>{note.body}</div>}
      {note.actions.length>0&&(
        <div style={{display:"flex",gap:6,marginTop:10,flexWrap:"wrap"}}>
          {note.actions.slice(0,4).map(a=>(
            <span key={a.id} style={{fontSize:10,padding:"2px 8px",borderRadius:8,background:a.done?"#f1f5f9":"#faf5ff",color:a.done?"#94a3b8":"#8b5cf6",fontWeight:600,textDecoration:a.done?"line-through":"none"}}>{a.text}</span>
          ))}
          {note.actions.length>4&&<span style={{fontSize:10,color:"#94a3b8"}}>+{note.actions.length-4}</span>}
        </div>
      )}
    </div>
  );
}

function NotesTab({ notes, setNotes, showToast }) {
  const [formOpen, setFormOpen]     = useState(false);
  const [editNote, setEditNote]     = useState(null);
  const [detailNote, setDetailNote] = useState(null);
  const [search, setSearch]         = useState("");

  const doSave = (n) => {
    setNotes(prev=>prev.find(x=>x.id===n.id)?prev.map(x=>x.id===n.id?n:x):[...prev,n]);
    setFormOpen(false); setEditNote(null); setDetailNote(null);
    showToast("Reuniao salva: "+n.title,"#8b5cf6");
  };
  const doDelete = (id) => {
    setNotes(prev=>prev.filter(x=>x.id!==id));
    setFormOpen(false); setEditNote(null); setDetailNote(null);
    showToast("Reuniao excluida","#ef4444");
  };
  const toggleAction = (noteId, actionId) => {
    setNotes(prev=>prev.map(n=>n.id===noteId?{...n,actions:n.actions.map(a=>a.id===actionId?{...a,done:!a.done}:a)}:n));
  };

  const sorted = [...notes].sort((a,b)=>b.date.localeCompare(a.date));
  const filtered = sorted.filter(n=>!search||n.title.toLowerCase().includes(search.toLowerCase())||n.body.toLowerCase().includes(search.toLowerCase()));

  return (
    <div>
      {/* Search */}
      <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar reunioes..." style={{...ISt,marginBottom:16,marginTop:0,background:"#fff",border:"2px solid #e2e8f0"}}/>

      {filtered.length===0&&(
        <div style={{textAlign:"center",padding:"40px 0",color:"#cbd5e1"}}>
          <div style={{fontSize:36,marginBottom:8}}>-</div>
          <div style={{fontSize:13}}>Nenhuma reuniao registrada</div>
        </div>
      )}
      {filtered.map(n=><NoteCard key={n.id} note={n} onTap={setDetailNote}/>)}

      {/* FAB */}
      <button onClick={()=>{setEditNote(null);setFormOpen(true);}} style={{position:"fixed",bottom:28,right:20,width:58,height:58,borderRadius:29,background:"linear-gradient(135deg,#8b5cf6,#7c3aed)",border:"none",color:"#fff",fontSize:28,cursor:"pointer",boxShadow:"0 8px 28px rgba(139,92,246,0.5)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:100}}>+</button>

      {/* Create/Edit Modal */}
      <Modal open={formOpen||!!editNote} onClose={()=>{setFormOpen(false);setEditNote(null);}}>
        <NoteForm initial={editNote||{}} onSave={doSave} onDelete={editNote?()=>doDelete(editNote.id):undefined} onClose={()=>{setFormOpen(false);setEditNote(null);}}/>
      </Modal>

      {/* Detail Modal */}
      <Modal open={!!detailNote&&!editNote} onClose={()=>setDetailNote(null)}>
        {detailNote&&(()=>{
          const n=notes.find(x=>x.id===detailNote.id)||detailNote;
          const pending=n.actions.filter(a=>!a.done).length;
          return (
            <div>
              <div style={{padding:"20px 20px 16px",background:"#faf5ff",borderRadius:"24px 24px 0 0",borderBottom:"1px solid #f1f5f9"}}>
                <div style={{display:"flex",justifyContent:"space-between"}}>
                  <div style={{flex:1}}>
                    <div style={{fontSize:18,fontWeight:800,color:"#1e293b"}}>{n.title}</div>
                    <div style={{display:"flex",gap:10,marginTop:6,alignItems:"center"}}>
                      <span style={{fontSize:12,color:"#94a3b8"}}>{fmtDate(n.date)}</span>
                      {pending>0&&<span style={{background:"#8b5cf6",color:"#fff",fontSize:10,fontWeight:800,padding:"2px 8px",borderRadius:10}}>{pending} pendente{pending!==1?"s":""}</span>}
                    </div>
                  </div>
                  <button onClick={()=>setDetailNote(null)} style={{background:"none",border:"none",fontSize:20,cursor:"pointer",color:"#94a3b8"}}>X</button>
                </div>
              </div>
              <div style={{padding:"16px 20px 28px",display:"flex",flexDirection:"column",gap:14}}>
                {n.body&&(
                  <div style={{background:"#f8fafc",borderRadius:12,padding:14}}>
                    <div style={{fontSize:11,fontWeight:700,color:"#94a3b8",marginBottom:8,textTransform:"uppercase"}}>Anotacoes</div>
                    <div style={{fontSize:13,color:"#374151",lineHeight:1.7,whiteSpace:"pre-wrap"}}>{n.body}</div>
                  </div>
                )}
                {n.actions.length>0&&(
                  <div>
                    <div style={{fontSize:11,fontWeight:700,color:"#94a3b8",textTransform:"uppercase",marginBottom:10}}>Acoes / Follow-ups</div>
                    {[...n.actions].sort((a,b)=>{if(a.done!==b.done)return a.done?1:-1;return(getPri(a.priority).num||2)-(getPri(b.priority).num||2);}).map(a=>{
                      const p2=getPri(a.priority);
                      return (
                        <div key={a.id} style={{display:"flex",alignItems:"center",gap:10,padding:"10px 12px",marginBottom:8,background:a.done?"#f8fafc":"#fff",borderRadius:12,border:"1px solid "+(a.done?"#e2e8f0":p2.color+"44")}}>
                          <button onClick={()=>toggleAction(n.id,a.id)} style={{width:22,height:22,borderRadius:11,border:"2px solid "+(a.done?p2.color:"#cbd5e1"),background:a.done?p2.color:"#fff",flexShrink:0,cursor:"pointer",color:"#fff",fontSize:11,fontWeight:900,display:"flex",alignItems:"center",justifyContent:"center"}}>{a.done?"v":""}</button>
                          <span style={{flex:1,fontSize:13,color:"#1e293b",textDecoration:a.done?"line-through":"none",lineHeight:1.3}}>{a.text}</span>
                          <span style={{fontSize:10,fontWeight:700,color:p2.color,background:p2.color+"18",padding:"2px 7px",borderRadius:6}}>{p2.label}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
                <button onClick={()=>{setEditNote(n);setDetailNote(null);}} style={{padding:13,borderRadius:12,border:"2px solid #e2e8f0",background:"#fff",color:"#374151",fontWeight:700,fontSize:13,cursor:"pointer"}}>Editar reuniao</button>
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}

// -
// VOICE PANEL
// -

function VoicePanel({ open, onClose, events, onAction }) {
  const [log,setLog]=useState([]);
  const [typing,setTyping]=useState("");
  const [busy,setBusy]=useState(false);
  const logRef=useRef(null);
  useEffect(()=>{if(logRef.current)logRef.current.scrollTop=logRef.current.scrollHeight;},[log]);
  const addLog=(role,text)=>setLog(prev=>[...prev,{role,text,id:genId()}]);

  const handle=async(text)=>{
    if(!text.trim())return;
    addLog("user",text); setBusy(true);
    try {
      const snap=JSON.stringify(events.slice(0,15).map(e=>({id:e.id,title:e.title,date:e.date,done:e.done})));
      const cmd=await parseVoiceCmd(text,snap,toDS(new Date()));
      if(cmd.acao==="criar"){
        const ev={id:genId(),title:cmd.titulo||"Sem titulo",date:cmd.data||toDS(new Date()),time:cmd.hora||"",category:cmd.categoria||"pessoal",priority:cmd.prioridade||"media",recurrence:"none",notes:cmd.notas||"",reminder:"",image:null,done:false};
        onAction({type:"criar",event:ev});
        addLog("bot","Criado: "+ev.title+" para "+fmtDate(ev.date)+(ev.time?" as "+ev.time:""));
      } else if(cmd.acao==="concluir"){
        const m=events.find(e=>e.title.toLowerCase().includes((cmd.busca||"").toLowerCase()));
        if(m){onAction({type:"concluir",id:m.id});addLog("bot","Concluido: "+m.title);}
        else addLog("bot","Compromisso nao encontrado.");
      } else if(cmd.acao==="reagendar"){
        const m=events.find(e=>e.title.toLowerCase().includes((cmd.busca||"").toLowerCase()));
        if(m){onAction({type:"reagendar",id:m.id,newDate:cmd.nova_data});addLog("bot","Reagendado: "+m.title+" para "+fmtDate(cmd.nova_data));}
        else addLog("bot","Compromisso nao encontrado.");
      } else {
        addLog("bot",cmd.resposta||"Tente: Criar reuniao amanha as 10h");
      }
    } catch(e){addLog("bot","Erro. Tente novamente.");}
    setBusy(false);
  };

  if(!open)return null;
  return (
    <div style={{position:"fixed",inset:0,zIndex:2000,background:"rgba(0,0,0,0.7)",backdropFilter:"blur(8px)",display:"flex",alignItems:"flex-end",justifyContent:"center"}}>
      <div style={{width:"100%",maxWidth:480,background:"linear-gradient(180deg,#0f172a,#1e1b4b)",borderRadius:"28px 28px 0 0",maxHeight:"88vh",display:"flex",flexDirection:"column",boxShadow:"0 -8px 60px rgba(99,102,241,0.4)",animation:"slideUp 0.3s ease"}}>
        <div style={{padding:"20px 20px 16px",borderBottom:"1px solid rgba(255,255,255,0.08)",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div>
            <div style={{fontSize:16,fontWeight:800,color:"#fff"}}>Assistente de Voz</div>
            <div style={{fontSize:11,color:"#818cf8",marginTop:2}}>Toque no microfone e fale</div>
          </div>
          <button onClick={onClose} style={{background:"rgba(255,255,255,0.1)",border:"none",borderRadius:10,width:34,height:34,color:"#fff",fontSize:16,cursor:"pointer"}}>X</button>
        </div>
        <div ref={logRef} style={{flex:1,overflowY:"auto",padding:"16px 20px",display:"flex",flexDirection:"column",gap:10}}>
          {log.length===0&&(
            <div style={{textAlign:"center",padding:"20px 0",color:"rgba(255,255,255,0.3)",fontSize:13,lineHeight:1.8}}>
              Exemplos:<br/>
              <span style={{color:"#818cf8"}}>Criar consulta medica amanha as 14h</span><br/>
              <span style={{color:"#818cf8"}}>Concluir reuniao de trabalho</span><br/>
              <span style={{color:"#818cf8"}}>Reagendar academia para sexta</span>
            </div>
          )}
          {log.map(entry=>(
            <div key={entry.id} style={{display:"flex",justifyContent:entry.role==="user"?"flex-end":"flex-start"}}>
              <div style={{maxWidth:"80%",padding:"10px 14px",borderRadius:16,background:entry.role==="user"?"linear-gradient(135deg,#6366f1,#8b5cf6)":"rgba(255,255,255,0.08)",color:"#fff",fontSize:13,lineHeight:1.5}}>{entry.text}</div>
            </div>
          ))}
          {busy&&<div style={{display:"flex",justifyContent:"flex-start"}}><div style={{padding:"10px 14px",borderRadius:16,background:"rgba(255,255,255,0.08)",color:"#818cf8",fontSize:13}}>Processando...</div></div>}
        </div>
        <div style={{padding:"12px 20px 28px",borderTop:"1px solid rgba(255,255,255,0.08)"}}>
          <div style={{display:"flex",justifyContent:"center",marginBottom:14}}>
            <VoiceBtn size={64} color="#6366f1" onResult={handle}/>
          </div>
          <div style={{display:"flex",gap:8}}>
            <input value={typing} onChange={e=>setTyping(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&typing.trim()){handle(typing);setTyping("");}}} placeholder="Ou digite o comando..." style={{flex:1,padding:"10px 14px",borderRadius:12,border:"none",background:"rgba(255,255,255,0.1)",color:"#fff",fontSize:13,outline:"none",fontFamily:"inherit"}}/>
            <button onClick={()=>{if(typing.trim()){handle(typing);setTyping("");}}} style={{padding:"10px 16px",borderRadius:12,border:"none",background:"#6366f1",color:"#fff",fontWeight:700,fontSize:13,cursor:"pointer"}}>OK</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// -
// MAIN APP
// -

export default function App() {
  const [tab, setTab]         = useState("agenda");
  const [events, setEvents]   = useState(()=>{ try{return store.load(SK_EVENTS);}catch(e){return[];} });
  const [tasks,  setTasks]    = useState(()=>{ try{return store.load(SK_TASKS);}catch(e){return[];} });
  const [notes,  setNotes]    = useState(()=>{ try{return store.load(SK_NOTES);}catch(e){return[];} });

  const [view, setView]         = useState("day");
  const [selDate, setSelDate]   = useState(toDS(new Date()));
  const [formOpen, setFormOpen] = useState(false);
  const [editEv, setEditEv]     = useState(null);
  const [detailEv, setDetailEv] = useState(null);
  const [reschedEv, setReschedEv] = useState(null);
  const [filterCat, setFilterCat] = useState(null);
  const [search, setSearch]     = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [toast, setToast]       = useState(null);

  useEffect(()=>store.save(SK_EVENTS,events),[events]);
  useEffect(()=>store.save(SK_TASKS,tasks),[tasks]);
  useEffect(()=>store.save(SK_NOTES,notes),[notes]);

  const showToast=(msg,color)=>{setToast({msg,color:color||"#6366f1"});setTimeout(()=>setToast(null),3000);};

  // Agenda actions
  const filtered=events.filter(e=>{
    if(filterCat&&e.category!==filterCat)return false;
    if(search&&!e.title.toLowerCase().includes(search.toLowerCase()))return false;
    return true;
  });
  const doSave=ev=>{setEvents(prev=>prev.find(e=>e.id===ev.id)?prev.map(e=>e.id===ev.id?ev:e):[...prev,ev]);setFormOpen(false);setEditEv(null);setDetailEv(null);showToast("Salvo: "+ev.title);};
  const doDelete=id=>{setEvents(prev=>prev.filter(e=>e.id!==id));setFormOpen(false);setEditEv(null);setDetailEv(null);showToast("Excluido","#ef4444");};
  const doToggle=id=>setEvents(prev=>prev.map(e=>e.id===id?{...e,done:!e.done}:e));
  const doReschedule=(id,nd)=>{setEvents(prev=>prev.map(e=>e.id===id?{...e,date:nd}:e));setReschedEv(null);setDetailEv(null);showToast("Reagendado!");};
  const doVoiceAction=useCallback(action=>{
    if(action.type==="criar"){setEvents(prev=>[...prev,action.event]);showToast("Criado: "+action.event.title);}
    else if(action.type==="concluir"){setEvents(prev=>prev.map(e=>e.id===action.id?{...e,done:true}:e));showToast("Concluido!");}
    else if(action.type==="reagendar"){setEvents(prev=>prev.map(e=>e.id===action.id?{...e,date:action.newDate}:e));showToast("Reagendado!");}
  },[]);

  const todayEvs=expand(events,selDate,selDate);
  const doneCount=todayEvs.filter(e=>e.done).length, totalCount=todayEvs.length;
  const pendingTasks=tasks.filter(t=>!t.done).length;
  const pendingActions=notes.reduce((acc,n)=>acc+n.actions.filter(a=>!a.done).length,0);

  const TAB_CFG = [
    { id:"agenda",   label:"Agenda",  color:"#6366f1", badge:null },
    { id:"tarefas",  label:"Tarefas", color:"#10b981", badge:pendingTasks||null },
    { id:"reunioes", label:"Reunioes",color:"#8b5cf6", badge:pendingActions||null },
  ];
  const activeColor = TAB_CFG.find(t=>t.id===tab)?.color || "#6366f1";

  return (
    <div style={{minHeight:"100vh",background:"linear-gradient(160deg,#f0f4ff,#fafafa 60%,#fff7ed)",fontFamily:"system-ui,sans-serif",maxWidth:480,margin:"0 auto",position:"relative"}}>
      <style>{`
        *{box-sizing:border-box;}
        button,input,textarea,select{font-family:inherit;}
        @keyframes slideUp{from{transform:translateY(100%);opacity:0;}to{transform:translateY(0);opacity:1;}}
        @keyframes toastIn{from{transform:translateX(-50%) translateY(20px);opacity:0;}to{transform:translateX(-50%) translateY(0);opacity:1;}}
        ::-webkit-scrollbar{width:4px;}
        ::-webkit-scrollbar-thumb{background:#e2e8f0;border-radius:4px;}
      `}</style>

      {toast&&(
        <div style={{position:"fixed",bottom:100,left:"50%",zIndex:9999,background:toast.color,color:"#fff",padding:"11px 22px",borderRadius:20,fontWeight:700,fontSize:13,boxShadow:"0 4px 20px rgba(0,0,0,0.2)",animation:"toastIn 0.3s ease",whiteSpace:"nowrap",transform:"translateX(-50%)"}}>
          {toast.msg}
        </div>
      )}

      {/* HEADER */}
      <div style={{padding:"52px 20px 20px",background:"linear-gradient(135deg,"+activeColor+","+activeColor+"bb)",borderRadius:"0 0 28px 28px",boxShadow:"0 8px 32px "+activeColor+"44",transition:"background 0.3s"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
          <div>
            <div style={{fontSize:12,fontWeight:700,color:"rgba(255,255,255,0.7)",letterSpacing:"0.1em",textTransform:"uppercase"}}>Minha Agenda</div>
            <div style={{fontSize:22,fontWeight:900,color:"#fff",marginTop:2}}>
              {new Date().toLocaleDateString("pt-BR",{weekday:"long"}).replace(/^\w/,ch=>ch.toUpperCase())}
            </div>
            <div style={{fontSize:12,color:"rgba(255,255,255,0.75)",marginTop:2}}>
              {new Date().toLocaleDateString("pt-BR",{day:"numeric",month:"long",year:"numeric"})}
            </div>
          </div>
          <div style={{display:"flex",gap:8}}>
            {tab==="agenda"&&(
              <>
                <button onClick={()=>setSearchOpen(s=>!s)} style={{background:"rgba(255,255,255,0.18)",border:"none",borderRadius:12,width:38,height:38,cursor:"pointer",color:"#fff",fontSize:13,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center"}}>Bus</button>
                <button onClick={()=>setVoiceOpen(true)} style={{background:"rgba(255,255,255,0.18)",border:"none",borderRadius:12,width:38,height:38,cursor:"pointer",color:"#fff",fontSize:13,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center"}}>Voz</button>
              </>
            )}
          </div>
        </div>

        {/* Agenda progress */}
        {tab==="agenda"&&totalCount>0&&(
          <div style={{marginTop:14}}>
            <div style={{display:"flex",justifyContent:"space-between",marginBottom:5}}>
              <span style={{fontSize:11,color:"rgba(255,255,255,0.7)",fontWeight:700}}>Progresso do dia</span>
              <span style={{fontSize:11,color:"#fff",fontWeight:800}}>{doneCount}/{totalCount}</span>
            </div>
            <div style={{background:"rgba(255,255,255,0.2)",borderRadius:8,height:6}}>
              <div style={{width:(totalCount?Math.round(doneCount/totalCount*100):0)+"%",background:"#fff",borderRadius:8,height:"100%",transition:"width 0.5s"}}/>
            </div>
          </div>
        )}

        {/* Tasks summary in header */}
        {tab==="tarefas"&&(
          <div style={{marginTop:12,display:"flex",gap:8}}>
            <div style={{background:"rgba(255,255,255,0.18)",borderRadius:12,padding:"6px 14px",fontSize:12,color:"#fff",fontWeight:700}}>{pendingTasks} pendente{pendingTasks!==1?"s":""}</div>
            <div style={{background:"rgba(255,255,255,0.18)",borderRadius:12,padding:"6px 14px",fontSize:12,color:"#fff",fontWeight:700}}>{tasks.filter(t=>t.done).length} feita{tasks.filter(t=>t.done).length!==1?"s":""}</div>
          </div>
        )}

        {/* Notes summary in header */}
        {tab==="reunioes"&&(
          <div style={{marginTop:12,display:"flex",gap:8}}>
            <div style={{background:"rgba(255,255,255,0.18)",borderRadius:12,padding:"6px 14px",fontSize:12,color:"#fff",fontWeight:700}}>{notes.length} reuniao{notes.length!==1?"es":""}</div>
            {pendingActions>0&&<div style={{background:"rgba(255,255,255,0.18)",borderRadius:12,padding:"6px 14px",fontSize:12,color:"#fff",fontWeight:700}}>{pendingActions} acao{pendingActions!==1?"es":""} pendente{pendingActions!==1?"s":""}</div>}
          </div>
        )}

        {searchOpen&&tab==="agenda"&&(
          <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar compromissos..." autoFocus style={{marginTop:12,width:"100%",padding:"10px 14px",borderRadius:12,border:"none",background:"rgba(255,255,255,0.92)",fontSize:14,color:"#1e293b",outline:"none"}}/>
        )}

        {/* Agenda sub-tabs */}
        {tab==="agenda"&&(
          <div style={{display:"flex",gap:6,marginTop:14,background:"rgba(255,255,255,0.15)",borderRadius:14,padding:4}}>
            {["day","week","month"].map(v=>(
              <button key={v} onClick={()=>setView(v)} style={{flex:1,padding:"7px 4px",borderRadius:10,border:"none",background:view===v?"#fff":"transparent",color:view===v?activeColor:"rgba(255,255,255,0.85)",fontWeight:700,fontSize:12,cursor:"pointer"}}>
                {v==="day"?"Dia":v==="week"?"Semana":"Mes"}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* CATEGORY FILTER - agenda only */}
      {tab==="agenda"&&(
        <div style={{padding:"12px 20px 0",overflowX:"auto",display:"flex",gap:6}}>
          <button onClick={()=>setFilterCat(null)} style={{padding:"5px 12px",borderRadius:20,border:"2px solid "+(!filterCat?"#6366f1":"#e2e8f0"),background:!filterCat?"#6366f1":"#fff",color:!filterCat?"#fff":"#94a3b8",fontSize:11,fontWeight:700,cursor:"pointer",whiteSpace:"nowrap",flexShrink:0}}>Todos</button>
          {CATS.map(c=>(
            <button key={c.id} onClick={()=>setFilterCat(filterCat===c.id?null:c.id)} style={{padding:"5px 12px",borderRadius:20,border:"2px solid "+(filterCat===c.id?c.color:"#e2e8f0"),background:filterCat===c.id?c.color:"#fff",color:filterCat===c.id?"#fff":"#94a3b8",fontSize:11,fontWeight:700,cursor:"pointer",whiteSpace:"nowrap",flexShrink:0}}>{c.label}</button>
          ))}
        </div>
      )}

      {/* CONTENT */}
      <div style={{padding:"16px 20px 120px"}}>
        {tab==="agenda"&&(
          <>
            {view==="day"  &&<DayView   events={filtered} onTap={ev=>setDetailEv(ev)} onToggle={doToggle} selDate={selDate} setSelDate={setSelDate}/>}
            {view==="week" &&<WeekView  events={filtered} onTap={ev=>setDetailEv(ev)} onToggle={doToggle} selDate={selDate} setSelDate={setSelDate}/>}
            {view==="month"&&<MonthView events={filtered} onTap={ev=>setDetailEv(ev)} onToggle={doToggle} selDate={selDate} setSelDate={setSelDate}/>}
          </>
        )}
        {tab==="tarefas"  && <TasksTab tasks={tasks} setTasks={setTasks} showToast={showToast}/>}
        {tab==="reunioes" && <NotesTab notes={notes} setNotes={setNotes} showToast={showToast}/>}
      </div>

      {/* BOTTOM NAV */}
      <div style={{position:"fixed",bottom:0,left:"50%",transform:"translateX(-50%)",width:"100%",maxWidth:480,background:"rgba(255,255,255,0.96)",backdropFilter:"blur(12px)",borderTop:"1px solid #f1f5f9",display:"flex",zIndex:200,paddingBottom:"env(safe-area-inset-bottom,8px)"}}>
        {TAB_CFG.map(t=>(
          <button key={t.id} onClick={()=>setTab(t.id)} style={{flex:1,padding:"12px 4px 8px",border:"none",background:"transparent",cursor:"pointer",display:"flex",flexDirection:"column",alignItems:"center",gap:4,position:"relative"}}>
            {t.badge&&<div style={{position:"absolute",top:8,right:"calc(50% - 14px)",width:16,height:16,borderRadius:8,background:"#ef4444",color:"#fff",fontSize:9,fontWeight:900,display:"flex",alignItems:"center",justifyContent:"center"}}>{t.badge>9?"9+":t.badge}</div>}
            <div style={{width:24,height:4,borderRadius:2,background:tab===t.id?t.color:"transparent",transition:"background 0.2s"}}/>
            <span style={{fontSize:11,fontWeight:700,color:tab===t.id?t.color:"#94a3b8",transition:"color 0.2s"}}>{t.label}</span>
          </button>
        ))}
      </div>

      {/* AGENDA FAB */}
      {tab==="agenda"&&(
        <div style={{position:"fixed",bottom:70,right:20,display:"flex",flexDirection:"column",gap:12,alignItems:"center",zIndex:100}}>
          <button onClick={()=>setVoiceOpen(true)} style={{width:44,height:44,borderRadius:22,background:"#1e1b4b",border:"none",color:"#fff",cursor:"pointer",boxShadow:"0 4px 20px rgba(99,102,241,0.5)",fontSize:11,fontWeight:700}}>VOZ</button>
          <button onClick={()=>{setEditEv(null);setFormOpen(true);}} style={{width:56,height:56,borderRadius:28,background:"linear-gradient(135deg,#6366f1,#8b5cf6)",border:"none",color:"#fff",fontSize:26,cursor:"pointer",boxShadow:"0 8px 28px rgba(99,102,241,0.5)",display:"flex",alignItems:"center",justifyContent:"center"}}>+</button>
        </div>
      )}

      {/* AGENDA MODALS */}
      <Modal open={formOpen||!!editEv} onClose={()=>{setFormOpen(false);setEditEv(null);}}>
        <EventForm initial={editEv?{...editEv,date:editEv.date||selDate}:{date:selDate}} onSave={doSave} onDelete={editEv?()=>doDelete(editEv.id):undefined} onClose={()=>{setFormOpen(false);setEditEv(null);}}/>
      </Modal>

      <Modal open={!!detailEv&&!editEv} onClose={()=>setDetailEv(null)}>
        {detailEv&&(()=>{
          const c=getCat(detailEv.category), p=getPri(detailEv.priority);
          return (
            <div>
              <div style={{padding:"20px 20px 16px",background:c.color+"22",borderRadius:"24px 24px 0 0",borderBottom:"1px solid #f1f5f9"}}>
                <div style={{display:"flex",justifyContent:"space-between"}}>
                  <div style={{flex:1}}>
                    <div style={{fontSize:18,fontWeight:800,color:"#1e293b"}}>{detailEv.title}</div>
                    <div style={{display:"flex",gap:8,marginTop:8,flexWrap:"wrap"}}>
                      <span style={{background:c.color,color:"#fff",fontSize:11,fontWeight:700,padding:"3px 9px",borderRadius:8}}>{c.label}</span>
                      <span style={{fontSize:12,color:p.color,fontWeight:700}}>{p.label}</span>
                    </div>
                  </div>
                  <button onClick={()=>setDetailEv(null)} style={{background:"none",border:"none",fontSize:20,cursor:"pointer",color:"#94a3b8"}}>X</button>
                </div>
              </div>
              <div style={{padding:"16px 20px 24px",display:"flex",flexDirection:"column",gap:12}}>
                <div style={{display:"flex",gap:16}}>
                  <span style={{fontSize:13,color:"#64748b"}}>{fmtDate(detailEv.date)}</span>
                  {detailEv.time&&<span style={{fontSize:13,color:"#64748b"}}>{detailEv.time}</span>}
                </div>
                {detailEv.notes&&<div style={{background:"#f8fafc",borderRadius:12,padding:12}}><div style={{fontSize:11,fontWeight:700,color:"#94a3b8",marginBottom:6,textTransform:"uppercase"}}>Observacoes</div><div style={{fontSize:13,color:"#374151",lineHeight:1.6,whiteSpace:"pre-wrap"}}>{detailEv.notes}</div></div>}
                {detailEv.image&&<img src={detailEv.image} alt="" style={{width:"100%",maxHeight:200,objectFit:"cover",borderRadius:12}}/>}
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
                  <button onClick={()=>doToggle(detailEv.id)} style={{padding:12,borderRadius:12,border:"2px solid "+c.color,background:detailEv.done?"#fff":c.color,color:detailEv.done?c.color:"#fff",fontWeight:700,fontSize:13,cursor:"pointer"}}>{detailEv.done?"Reabrir":"Concluir"}</button>
                  <button onClick={()=>setReschedEv(detailEv)} style={{padding:12,borderRadius:12,border:"2px solid #e2e8f0",background:"#fff",color:"#64748b",fontWeight:700,fontSize:13,cursor:"pointer"}}>Reagendar</button>
                </div>
                <button onClick={()=>{setEditEv(detailEv);setDetailEv(null);}} style={{width:"100%",padding:12,borderRadius:12,border:"2px solid #e2e8f0",background:"#fff",color:"#374151",fontWeight:700,fontSize:13,cursor:"pointer"}}>Editar</button>
              </div>
            </div>
          );
        })()}
      </Modal>

      {reschedEv&&(
        <Modal open onClose={()=>setReschedEv(null)}>
          <div style={{padding:24}}>
            <div style={{fontSize:17,fontWeight:700,color:"#1e293b",marginBottom:8}}>Reagendar</div>
            <p style={{fontSize:13,color:"#64748b",marginBottom:16}}>{reschedEv.title}</p>
            <label style={LSt}>Nova data</label>
            <input type="date" defaultValue={reschedEv.date} id="reschedDate" style={{...ISt,marginBottom:20}}/>
            <div style={{display:"flex",gap:10}}>
              <button onClick={()=>setReschedEv(null)} style={{flex:1,padding:13,borderRadius:14,border:"2px solid #e2e8f0",background:"#fff",color:"#64748b",fontWeight:700,cursor:"pointer"}}>Cancelar</button>
              <button onClick={()=>{const v=document.getElementById("reschedDate").value;if(v)doReschedule(reschedEv.id,v);}} style={{flex:1,padding:13,borderRadius:14,border:"none",background:"#6366f1",color:"#fff",fontWeight:700,cursor:"pointer"}}>Reagendar</button>
            </div>
          </div>
        </Modal>
      )}

      <VoicePanel open={voiceOpen} onClose={()=>setVoiceOpen(false)} events={events} onAction={doVoiceAction}/>
    </div>
  );
}
