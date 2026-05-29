import { useState, useEffect, useMemo } from "react";
import { db } from "./firebase";
import { collection, doc, setDoc, deleteDoc, onSnapshot, query, orderBy } from "firebase/firestore";

const C = {
  sky: "#7EC8E3", skyDark: "#5BA8C4",
  mint: "#A8DCC5",
  nap: "#C5A8E0", napDark: "#9B76C8",
  yellow: "#FFD166",
  bg: "#F7F3EF", card: "#FFFFFF",
  text: "#3A3A4A", sub: "#8A8A9A", border: "#E8E4DF",
};

// ── helpers ───────────────────────────────────────────────
function toMin(t) {
  if (!t) return null;
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}
function calcDurMin(s, e) {
  if (!s || !e) return null;
  let sm = toMin(s), em = toMin(e);
  if (em < sm) em += 1440;
  return em - sm;
}
function minsToLabel(m) {
  if (m == null) return "--";
  const h = Math.floor(m / 60), mn = m % 60;
  return h > 0 ? `${h}時間${mn > 0 ? mn + "分" : ""}` : `${mn}分`;
}
function calcDur(s, e) { const d = calcDurMin(s, e); return d == null ? null : minsToLabel(d); }
function formatDate(ds) {
  const d = new Date(ds), now = new Date();
  if (d.toDateString() === now.toDateString()) return "今日";
  if (d.toDateString() === new Date(now - 86400000).toDateString()) return "昨日";
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}
function fmt(t) { return t || "--:--"; }
function getMondayStr(ds) {
  const d = new Date(ds), day = d.getDay();
  d.setDate(d.getDate() + (day === 0 ? -6 : 1 - day));
  return d.toISOString().split("T")[0];
}
function getWeekLabel(mon) {
  const m = new Date(mon), s = new Date(m); s.setDate(s.getDate() + 6);
  return `${m.getMonth()+1}/${m.getDate()} 〜 ${s.getMonth()+1}/${s.getDate()}`;
}
function computeWeekStats(records) {
  const wakes = records.map(r => toMin(r.wakeTime)).filter(Boolean);
  const sleeps = records.map(r => toMin(r.sleepTime)).filter(Boolean);
  const awakes = records.map(r => calcDurMin(r.wakeTime, r.sleepTime)).filter(Boolean);
  const napDurs = records.flatMap(r => (r.naps||[]).map(n => calcDurMin(n.start,n.end)).filter(Boolean));
  const avg = a => a.length ? Math.round(a.reduce((x,y)=>x+y,0)/a.length) : null;
  const toTS = m => {
    if (m == null) return "--:--";
    const h = Math.floor(((m%1440)+1440)%1440/60), mn = Math.round(m%60);
    return `${String(h).padStart(2,"0")}:${String(mn).padStart(2,"0")}`;
  };
  return {
    days: records.length,
    avgWake: toTS(avg(wakes)), avgSleep: toTS(avg(sleeps)),
    avgAwake: minsToLabel(avg(awakes)),
    totalNaps: records.reduce((s,r)=>s+(r.naps?.length||0),0),
    avgNapDur: napDurs.length ? minsToLabel(avg(napDurs)) : null,
    dayBars: records.slice(0,7).map(r=>({
      label: formatDate(r.date).replace("今日","今").replace("昨日","昨"),
      awake: calcDurMin(r.wakeTime, r.sleepTime),
      naps: (r.naps||[]).reduce((s,n)=>s+(calcDurMin(n.start,n.end)||0),0),
    })),
  };
}

// ── Icons ──────────────────────────────────────────────────
const SunIcon = ({size=26}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <circle cx="12" cy="12" r="5" fill={C.yellow}/>
    {[0,45,90,135,180,225,270,315].map((deg,i)=>(
      <line key={i} x1="12" y1="3" x2="12" y2="5.5" stroke={C.yellow} strokeWidth="2" strokeLinecap="round" transform={`rotate(${deg} 12 12)`}/>
    ))}
  </svg>
);
const MoonIcon = ({size=24}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" fill={C.sky}/>
  </svg>
);
const PlusIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
    <line x1="12" y1="5" x2="12" y2="19" stroke="white" strokeWidth="2.5" strokeLinecap="round"/>
    <line x1="5" y1="12" x2="19" y2="12" stroke="white" strokeWidth="2.5" strokeLinecap="round"/>
  </svg>
);
const TrashIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ccc" strokeWidth="2" strokeLinecap="round">
    <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/>
    <path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/>
  </svg>
);
const EditIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke={C.skyDark} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
  </svg>
);
const StarIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill={C.yellow}>
    <polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26"/>
  </svg>
);
const SmallPlusIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
    <line x1="12" y1="5" x2="12" y2="19" stroke={C.napDark} strokeWidth="2.5" strokeLinecap="round"/>
    <line x1="5" y1="12" x2="19" y2="12" stroke={C.napDark} strokeWidth="2.5" strokeLinecap="round"/>
  </svg>
);
const ChevronIcon = ({dir="right"}) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
    {dir==="right" ? <polyline points="9 18 15 12 9 6"/> : <polyline points="15 18 9 12 15 6"/>}
  </svg>
);

// ── Shared styles ─────────────────────────────────────────
const labelSt = { display:"block", fontSize:11, fontWeight:700, color:C.sub, marginBottom:5, letterSpacing:0.5 };
const inputSt = {
  width:"100%", padding:"10px 12px", borderRadius:12,
  border:`1.5px solid ${C.border}`, fontSize:15, color:C.text,
  background:C.bg, boxSizing:"border-box", outline:"none", fontFamily:"inherit",
};

// ── NapInput ───────────────────────────────────────────────
function NapInput({ nap, index, onChange, onRemove }) {
  const dur = calcDur(nap.start, nap.end);
  return (
    <div style={{ background:"#F3ECFC", borderRadius:14, padding:"12px 14px", border:`1.5px solid ${C.nap}`, marginBottom:10 }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:10 }}>
        <span style={{ fontSize:12, fontWeight:700, color:C.napDark }}>😴 昼寝 {index+1}</span>
        <button onClick={()=>onRemove(index)} style={{ background:"#E6D8F8", border:"none", borderRadius:8, fontSize:11, color:C.napDark, cursor:"pointer", padding:"3px 10px", fontWeight:600 }}>削除</button>
      </div>
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>
        <div>
          <label style={{...labelSt, color:C.napDark}}>寝た時間</label>
          <input type="time" value={nap.start} onChange={e=>onChange(index,"start",e.target.value)}
            style={{...inputSt, background:"#EDE5FA", border:`1.5px solid ${C.nap}`, fontSize:14}}/>
        </div>
        <div>
          <label style={{...labelSt, color:C.napDark}}>起きた時間</label>
          <input type="time" value={nap.end} onChange={e=>onChange(index,"end",e.target.value)}
            style={{...inputSt, background:"#EDE5FA", border:`1.5px solid ${C.nap}`, fontSize:14}}/>
        </div>
      </div>
      {dur && <div style={{ marginTop:8, fontSize:11, color:C.napDark, textAlign:"center", fontWeight:600 }}>⏱ {dur}の昼寝</div>}
    </div>
  );
}

// ── RecordForm (shared by Add & Edit) ─────────────────────
function RecordForm({ initial, onSave, onClose, title }) {
  const [date, setDate] = useState(initial?.date || new Date().toISOString().split("T")[0]);
  const [wakeTime, setWakeTime] = useState(initial?.wakeTime || "");
  const [sleepTime, setSleepTime] = useState(initial?.sleepTime || "");
  const [wakeNote, setWakeNote] = useState(initial?.wakeNote || "");
  const [sleepNote, setSleepNote] = useState(initial?.sleepNote || "");
  const [naps, setNaps] = useState(initial?.naps ? JSON.parse(JSON.stringify(initial.naps)) : []);

  const addNap = () => setNaps(p=>[...p,{start:"",end:""}]);
  const updateNap = (i,f,v) => setNaps(p=>p.map((n,idx)=>idx===i?{...n,[f]:v}:n));
  const removeNap = (i) => setNaps(p=>p.filter((_,idx)=>idx!==i));

  return (
    <div style={{ position:"fixed", inset:0, background:"rgba(0,0,0,0.45)", display:"flex", alignItems:"flex-end", zIndex:100 }}>
      <div style={{
        background:C.card, borderRadius:"24px 24px 0 0",
        padding:"24px 20px 40px", width:"100%", boxSizing:"border-box",
        maxHeight:"90vh", overflowY:"auto", animation:"slideUp 0.3s ease",
      }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:20 }}>
          <h2 style={{ margin:0, fontSize:17, fontWeight:800, color:C.text }}>{title}</h2>
          <button onClick={onClose} style={{
            background:C.bg, border:"none", borderRadius:"50%", width:30, height:30,
            fontSize:14, cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center",
          }}>✕</button>
        </div>

        <label style={labelSt}>📅 日付</label>
        <input type="date" value={date} onChange={e=>setDate(e.target.value)} style={inputSt}/>

        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12, marginTop:16 }}>
          <div>
            <label style={{...labelSt, color:"#8A6A00"}}>☀️ おきた時間</label>
            <input type="time" value={wakeTime} onChange={e=>setWakeTime(e.target.value)}
              style={{...inputSt, background:"#FFF8E0", border:"1.5px solid #FFD166"}}/>
            <input type="text" value={wakeNote} onChange={e=>setWakeNote(e.target.value)}
              placeholder="メモ（任意）" style={{...inputSt, marginTop:8, fontSize:12}}/>
          </div>
          <div>
            <label style={{...labelSt, color:"#2A5A7A"}}>🌙 ねた時間</label>
            <input type="time" value={sleepTime} onChange={e=>setSleepTime(e.target.value)}
              style={{...inputSt, background:"#EEF6FB", border:`1.5px solid ${C.sky}`}}/>
            <input type="text" value={sleepNote} onChange={e=>setSleepNote(e.target.value)}
              placeholder="メモ（任意）" style={{...inputSt, marginTop:8, fontSize:12}}/>
          </div>
        </div>

        <div style={{ marginTop:20 }}>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:12 }}>
            <span style={{ fontSize:13, fontWeight:700, color:C.napDark }}>😴 昼寝の記録</span>
            <button onClick={addNap} style={{
              display:"flex", alignItems:"center", gap:5,
              background:"#EDE5FA", border:`1.5px solid ${C.nap}`,
              borderRadius:20, padding:"5px 14px", cursor:"pointer", fontSize:12, fontWeight:700, color:C.napDark,
            }}><SmallPlusIcon/> 昼寝を追加</button>
          </div>
          {naps.length===0 ? (
            <div style={{ textAlign:"center", padding:"14px", background:"#FAF6FF", borderRadius:14, border:`1.5px dashed ${C.nap}`, fontSize:12, color:C.sub }}>
              昼寝があれば上のボタンから追加してね
            </div>
          ) : naps.map((nap,i)=>(
            <NapInput key={i} nap={nap} index={i} onChange={updateNap} onRemove={removeNap}/>
          ))}
        </div>

        <button
          onClick={()=>{ if(date){ onSave({date,wakeTime,sleepTime,wakeNote,sleepNote,naps}); onClose(); }}}
          style={{
            width:"100%", marginTop:22, padding:"15px", borderRadius:16, border:"none",
            background:`linear-gradient(135deg,${C.sky} 0%,${C.skyDark} 100%)`,
            color:"white", fontSize:16, fontWeight:800, cursor:"pointer", letterSpacing:1,
          }}>💾 保存する</button>
      </div>
    </div>
  );
}

// ── NapRow ─────────────────────────────────────────────────
function NapRow({ nap, index }) {
  const dur = calcDur(nap.start, nap.end);
  return (
    <div style={{ display:"flex", alignItems:"center", gap:10, padding:"10px 16px", background:"linear-gradient(90deg,#F3ECFC,#EDE5FA)", borderTop:`1px solid ${C.border}` }}>
      <span style={{ fontSize:18 }}>😴</span>
      <div style={{ fontSize:12, fontWeight:700, color:C.napDark, minWidth:38 }}>昼寝{index+1}</div>
      <div style={{ display:"flex", alignItems:"center", gap:6, flex:1 }}>
        <span style={{ fontSize:16, fontWeight:800, color:"#5A3A8A" }}>{fmt(nap.start)}</span>
        <span style={{ fontSize:11, color:C.sub }}>〜</span>
        <span style={{ fontSize:16, fontWeight:800, color:"#5A3A8A" }}>{fmt(nap.end)}</span>
      </div>
      {dur && <span style={{ fontSize:11, color:C.napDark, background:"#E6D8F8", borderRadius:8, padding:"2px 8px", fontWeight:600 }}>{dur}</span>}
    </div>
  );
}

// ── RecordCard ─────────────────────────────────────────────
function RecordCard({ record, onDelete, onEdit }) {
  const awake = calcDur(record.wakeTime, record.sleepTime);
  return (
    <div style={{
      background:C.card, borderRadius:20, marginBottom:14,
      overflow:"hidden", boxShadow:"0 2px 14px rgba(0,0,0,0.07)",
      border:`1px solid ${C.border}`, animation:"fadeIn 0.3s ease",
    }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"10px 14px 8px", borderBottom:`1px solid ${C.border}` }}>
        <div style={{ display:"flex", alignItems:"center", gap:6 }}>
          <StarIcon/>
          <span style={{ fontSize:14, fontWeight:800, color:C.text }}>{formatDate(record.date)}</span>
        </div>
        <div style={{ display:"flex", alignItems:"center", gap:6 }}>
          {awake && <span style={{ fontSize:11, color:C.sub, background:C.bg, borderRadius:8, padding:"2px 8px" }}>活動 {awake}</span>}
          {record.naps?.length>0 && (
            <span style={{ fontSize:11, color:C.napDark, background:"#EDE5FA", borderRadius:8, padding:"2px 8px", fontWeight:600 }}>昼寝×{record.naps.length}</span>
          )}
          <button onClick={()=>onEdit(record)} style={{
            background:"#EEF6FB", border:`1px solid ${C.sky}`, borderRadius:8,
            cursor:"pointer", padding:"5px 9px", display:"flex", alignItems:"center", gap:4,
          }}>
            <EditIcon/>
            <span style={{ fontSize:11, color:C.skyDark, fontWeight:700 }}>編集</span>
          </button>
          <button onClick={()=>onDelete(record.id)} style={{ background:"none", border:"none", cursor:"pointer", padding:2, display:"flex" }}>
            <TrashIcon/>
          </button>
        </div>
      </div>

      <div style={{ display:"flex" }}>
        <div style={{ flex:1, background:"linear-gradient(135deg,#FFF3C0,#FFE080)", padding:"16px 10px", display:"flex", flexDirection:"column", alignItems:"center", gap:6 }}>
          <SunIcon/>
          <div style={{ fontSize:10, color:"#7A5A00", fontWeight:700, letterSpacing:1 }}>おきた</div>
          <div style={{ fontSize:26, fontWeight:800, color:"#5A4000", letterSpacing:-1 }}>{fmt(record.wakeTime)}</div>
          {record.wakeNote && <div style={{ fontSize:10, color:"#7A6000", textAlign:"center" }}>{record.wakeNote}</div>}
        </div>
        <div style={{ width:40, display:"flex", alignItems:"center", justifyContent:"center", background:C.card }}>
          <div style={{ width:32, height:32, borderRadius:"50%", background:C.card, boxShadow:"0 2px 8px rgba(0,0,0,0.1)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:14 }}>💤</div>
        </div>
        <div style={{ flex:1, background:`linear-gradient(135deg,#C8E8F6,${C.sky})`, padding:"16px 10px", display:"flex", flexDirection:"column", alignItems:"center", gap:6 }}>
          <MoonIcon/>
          <div style={{ fontSize:10, color:"#1A4A6A", fontWeight:700, letterSpacing:1 }}>ねた</div>
          <div style={{ fontSize:26, fontWeight:800, color:"#0A2A4A", letterSpacing:-1 }}>{fmt(record.sleepTime)}</div>
          {record.sleepNote && <div style={{ fontSize:10, color:"#2A4A6A", textAlign:"center" }}>{record.sleepNote}</div>}
        </div>
      </div>

      {record.naps?.map((nap,i)=><NapRow key={i} nap={nap} index={i}/>)}
    </div>
  );
}

// ── Mini Bar Chart ─────────────────────────────────────────
function MiniBarChart({ bars }) {
  const maxVal = Math.max(...bars.map(b=>(b.awake||0)+(b.naps||0)),1);
  return (
    <div style={{ display:"flex", alignItems:"flex-end", gap:6, height:72, padding:"0 4px" }}>
      {bars.map((b,i)=>{
        const total=(b.awake||0)+(b.naps||0);
        const h=Math.round((total/maxVal)*60);
        const napH=b.naps?Math.round((b.naps/maxVal)*60):0;
        const awakeH=h-napH;
        return (
          <div key={i} style={{ flex:1, display:"flex", flexDirection:"column", alignItems:"center", gap:3 }}>
            <div style={{ width:"100%", display:"flex", flexDirection:"column", height:60, justifyContent:"flex-end" }}>
              {awakeH>0 && <div style={{ width:"100%", height:awakeH, borderRadius:napH>0?"0":"4px 4px 0 0", background:`linear-gradient(180deg,#FFE080,${C.yellow})` }}/>}
              {napH>0 && <div style={{ width:"100%", height:napH, borderRadius:"0 0 4px 4px", background:`linear-gradient(180deg,${C.nap},${C.napDark})` }}/>}
              {h===0 && <div style={{ width:"100%", height:4, borderRadius:4, background:C.border }}/>}
            </div>
            <div style={{ fontSize:9, color:C.sub, fontWeight:600 }}>{b.label}</div>
          </div>
        );
      })}
    </div>
  );
}

// ── Week Summary Card ──────────────────────────────────────
function WeekSummaryCard({ weekLabel, stats, isCurrentWeek }) {
  const [open, setOpen] = useState(isCurrentWeek);
  return (
    <div style={{
      background:C.card, borderRadius:20, marginBottom:14,
      overflow:"hidden", boxShadow:"0 2px 14px rgba(0,0,0,0.07)",
      border: isCurrentWeek ? `2px solid ${C.skyDark}` : `1px solid ${C.border}`,
    }}>
      <button onClick={()=>setOpen(o=>!o)} style={{
        width:"100%", background:"none", border:"none", cursor:"pointer",
        padding:"12px 16px", display:"flex", justifyContent:"space-between", alignItems:"center", textAlign:"left",
      }}>
        <div style={{ display:"flex", alignItems:"center", gap:8 }}>
          {isCurrentWeek && <span style={{ fontSize:10, fontWeight:800, background:C.skyDark, color:"white", borderRadius:6, padding:"2px 7px" }}>今週</span>}
          <span style={{ fontSize:14, fontWeight:800, color:C.text }}>{weekLabel}</span>
          <span style={{ fontSize:12, color:C.sub }}>（{stats.days}日分）</span>
        </div>
        <span style={{ color:C.sub, display:"flex" }}><ChevronIcon dir={open?"left":"right"}/></span>
      </button>
      <div style={{ display:"flex", borderTop:`1px solid ${C.border}`, borderBottom:open?`1px solid ${C.border}`:"none" }}>
        {[
          {emoji:"☀️",label:"平均起床",val:stats.avgWake,bg:"#FFFBEE"},
          {emoji:"🌙",label:"平均就寝",val:stats.avgSleep,bg:"#EEF6FB"},
          {emoji:"⏱",label:"平均活動",val:stats.avgAwake,bg:"#F7F3EF"},
        ].map(({emoji,label,val,bg},i,arr)=>(
          <div key={label} style={{ flex:1, padding:"10px 6px", textAlign:"center", background:bg, borderRight:i<arr.length-1?`1px solid ${C.border}`:"none" }}>
            <div style={{ fontSize:15 }}>{emoji}</div>
            <div style={{ fontSize:9, color:C.sub, fontWeight:600, marginTop:2 }}>{label}</div>
            <div style={{ fontSize:13, fontWeight:800, color:C.text, marginTop:2 }}>{val}</div>
          </div>
        ))}
      </div>
      {open && (
        <div style={{ padding:"14px 16px 16px", animation:"fadeIn 0.2s ease" }}>
          <div style={{ display:"flex", gap:10, marginBottom:16 }}>
            <div style={{ flex:1, background:"#F3ECFC", borderRadius:12, padding:"10px 12px", display:"flex", alignItems:"center", gap:8 }}>
              <span style={{ fontSize:20 }}>😴</span>
              <div>
                <div style={{ fontSize:10, color:C.napDark, fontWeight:700 }}>昼寝合計</div>
                <div style={{ fontSize:18, fontWeight:900, color:"#5A3A8A" }}>{stats.totalNaps}回</div>
              </div>
            </div>
            {stats.avgNapDur && (
              <div style={{ flex:1, background:"#F3ECFC", borderRadius:12, padding:"10px 12px", display:"flex", alignItems:"center", gap:8 }}>
                <span style={{ fontSize:20 }}>⏱</span>
                <div>
                  <div style={{ fontSize:10, color:C.napDark, fontWeight:700 }}>平均昼寝時間</div>
                  <div style={{ fontSize:18, fontWeight:900, color:"#5A3A8A" }}>{stats.avgNapDur}</div>
                </div>
              </div>
            )}
          </div>
          {stats.dayBars.length>0 && (
            <div>
              <div style={{ fontSize:11, color:C.sub, fontWeight:700, marginBottom:8 }}>📊 日別 活動時間バー</div>
              <MiniBarChart bars={stats.dayBars}/>
              <div style={{ display:"flex", gap:12, marginTop:8, justifyContent:"center" }}>
                <div style={{ display:"flex", alignItems:"center", gap:4, fontSize:10, color:C.sub }}>
                  <div style={{ width:10, height:10, borderRadius:2, background:C.yellow }}/>活動時間
                </div>
                <div style={{ display:"flex", alignItems:"center", gap:4, fontSize:10, color:C.sub }}>
                  <div style={{ width:10, height:10, borderRadius:2, background:C.napDark }}/>昼寝時間
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Tab Bar ────────────────────────────────────────────────
function TabBar({ tab, onChange }) {
  return (
    <div style={{ display:"flex", background:"rgba(255,255,255,0.2)", borderRadius:14, padding:4, marginTop:16, gap:4 }}>
      {[{id:"log",label:"📋 記録一覧"},{id:"week",label:"📊 週次サマリー"}].map(({id,label})=>(
        <button key={id} onClick={()=>onChange(id)} style={{
          flex:1, padding:"8px 12px", borderRadius:11, border:"none", cursor:"pointer",
          fontSize:12, fontWeight:800,
          background: tab===id ? "rgba(255,255,255,0.9)" : "transparent",
          color: tab===id ? C.skyDark : "rgba(255,255,255,0.8)",
          transition:"all 0.2s ease",
        }}>{label}</button>
      ))}
    </div>
  );
}

// ── App ────────────────────────────────────────────────────
export default function App() {
  const [records, setRecords] = useState([]);
  const [tab, setTab] = useState("log");
  const [showAdd, setShowAdd] = useState(false);
  const [editTarget, setEditTarget] = useState(null);

  useEffect(() => {
    const q = query(collection(db, "records"), orderBy("date", "desc"));
    const unsub = onSnapshot(q, snap => {
      setRecords(snap.docs.map(d => d.data()));
    });
    return unsub;
  }, []);

  const handleAdd = async rec => {
    const id = Date.now();
    await setDoc(doc(db, "records", String(id)), { ...rec, id });
  };

  const handleEdit = async rec => {
    await setDoc(doc(db, "records", String(editTarget.id)), { ...rec, id: editTarget.id });
    setEditTarget(null);
  };

  const handleDelete = async id => {
    if (confirm("この記録を削除しますか？"))
      await deleteDoc(doc(db, "records", String(id)));
  };

  const weekGroups = useMemo(()=>{
    const map = {};
    records.forEach(r=>{ const mon=getMondayStr(r.date); if(!map[mon]) map[mon]=[]; map[mon].push(r); });
    return Object.entries(map)
      .sort(([a],[b])=>b.localeCompare(a))
      .map(([mon,recs])=>({
        mon, label:getWeekLabel(mon), stats:computeWeekStats(recs),
        isCurrentWeek: getMondayStr(new Date().toISOString().split("T")[0])===mon,
      }));
  }, [records]);

  const totalNaps = records.reduce((s,r)=>s+(r.naps?.length||0),0);

  return (
    <div style={{ minHeight:"100vh", background:C.bg, fontFamily:"'Hiragino Maru Gothic Pro','BIZ UDPGothic',sans-serif", maxWidth:430, margin:"0 auto" }}>
      <style>{`
        @keyframes fadeIn{from{opacity:0}to{opacity:1}}
        @keyframes slideUp{from{transform:translateY(60px);opacity:0}to{transform:translateY(0);opacity:1}}
        input:focus{outline:none;border-color:${C.sky} !important;}
        ::-webkit-scrollbar{width:4px}::-webkit-scrollbar-thumb{background:#ddd;border-radius:4px}
        button:active{opacity:0.8}
      `}</style>

      {/* Header */}
      <div style={{ background:`linear-gradient(135deg,${C.skyDark} 0%,${C.sky} 55%,${C.mint} 100%)`, padding:"50px 20px 20px", color:"white", position:"relative", overflow:"hidden" }}>
        <div style={{ position:"absolute", top:-24, right:-24, width:130, height:130, borderRadius:"50%", background:"rgba(255,255,255,0.08)" }}/>
        <div style={{ position:"absolute", top:28, right:36, width:64, height:64, borderRadius:"50%", background:"rgba(255,255,255,0.1)" }}/>
        <div style={{ fontSize:12, fontWeight:600, opacity:0.85, letterSpacing:1, marginBottom:4 }}>👶 すやすや日記</div>
        <h1 style={{ margin:0, fontSize:24, fontWeight:900, letterSpacing:-0.5 }}>ゆきちゃんの<br/>ねむり記録</h1>
        {records.length>0 && (
          <div style={{ marginTop:10, display:"flex", gap:8, flexWrap:"wrap" }}>
            {[{emoji:"📋",label:"記録",val:`${records.length}件`},{emoji:"😴",label:"昼寝合計",val:`${totalNaps}回`}].map(({emoji,label,val})=>(
              <div key={label} style={{ background:"rgba(255,255,255,0.18)", borderRadius:10, padding:"4px 12px", fontSize:11, fontWeight:700 }}>
                {emoji} {label} <span style={{ fontWeight:900 }}>{val}</span>
              </div>
            ))}
          </div>
        )}
        <TabBar tab={tab} onChange={setTab}/>
      </div>

      {/* Content */}
      <div style={{ padding:"18px 14px 100px" }}>
        {tab==="log" && (
          records.length===0 ? (
            <div style={{ textAlign:"center", marginTop:64, color:C.sub }}>
              <div style={{ fontSize:52 }}>🌙</div>
              <div style={{ marginTop:12, fontWeight:700, fontSize:16 }}>記録がありません</div>
              <div style={{ marginTop:6, fontSize:13 }}>下のボタンから追加してね</div>
            </div>
          ) : records.map(rec=>(
            <RecordCard key={rec.id} record={rec} onDelete={handleDelete} onEdit={setEditTarget}/>
          ))
        )}
        {tab==="week" && (
          weekGroups.length===0 ? (
            <div style={{ textAlign:"center", marginTop:64, color:C.sub }}>
              <div style={{ fontSize:52 }}>📊</div>
              <div style={{ marginTop:12, fontWeight:700, fontSize:16 }}>まだデータがありません</div>
              <div style={{ marginTop:6, fontSize:13 }}>記録を追加するとサマリーが表示されます</div>
            </div>
          ) : (
            <>
              <div style={{ fontSize:11, color:C.sub, fontWeight:700, marginBottom:12 }}>週をタップすると詳細が開きます</div>
              {weekGroups.map(w=>(
                <WeekSummaryCard key={w.mon} weekLabel={w.label} stats={w.stats} isCurrentWeek={w.isCurrentWeek}/>
              ))}
            </>
          )
        )}
      </div>

      {/* FAB */}
      <button onClick={()=>setShowAdd(true)} style={{
        position:"fixed", bottom:26, right:"50%", transform:"translateX(50%)",
        maxWidth:"calc(430px - 40px)", width:"calc(100% - 80px)",
        padding:"15px 24px", borderRadius:50, border:"none",
        background:`linear-gradient(135deg,${C.skyDark},${C.sky})`,
        color:"white", fontSize:16, fontWeight:800, cursor:"pointer",
        boxShadow:"0 6px 20px rgba(91,168,196,0.5)",
        display:"flex", alignItems:"center", justifyContent:"center", gap:8,
      }}>
        <PlusIcon/> 記録を追加する
      </button>

      {showAdd && (
        <RecordForm title="📝 記録を追加" initial={null} onSave={handleAdd} onClose={()=>setShowAdd(false)}/>
      )}
      {editTarget && (
        <RecordForm title="✏️ 記録を編集" initial={editTarget} onSave={handleEdit} onClose={()=>setEditTarget(null)}/>
      )}
    </div>
  );
}
