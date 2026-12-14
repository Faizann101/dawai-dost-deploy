import {useState,useEffect} from 'react'
import {motion} from 'framer-motion'
import {L,Lang,speak,beep,sentence,slotsOf} from './data'
import type {Store} from './main'
const fresh={i:0,left:20,on:false,paused:false,done:false,pick:[] as number[],food:'',res:{} as Record<number,boolean>,fb:''}
export default function Mission({meds}:Store){
 const [l,setL]=useState<Lang>('en'),[g,set]=useState(fresh),T=L[l],m=meds[g.i]
 const up=(p:Partial<typeof fresh>)=>set(s=>({...s,...p}))
 const ask=(i=g.i)=>speak(meds[i].name+'. '+T.q+' '+T.fq,l)
 useEffect(()=>{if(!g.on||g.paused)return;const t=setTimeout(()=>up(g.left<=1?{left:0,on:false,done:true}:{left:g.left-1}),1000);return()=>clearTimeout(t)},[g.on,g.paused,g.left])
 const go=(i:number)=>{if(i<0||i>=meds.length)return;up({i,pick:[],food:'',fb:''});ask(i)}
 useEffect(()=>{if(!g.fb||!g.on||g.paused)return;const t=setTimeout(()=>{const n=meds.findIndex((_,k)=>!(k in g.res));n<0?up({on:false,done:true}):go(n)},1500);return()=>clearTimeout(t)},[g.fb,g.paused])
 const answer=()=>{const ok=slotsOf(m).every((v,t)=>(v>0)===g.pick.includes(t))&&g.food===m.food;beep(ok?880:330);speak(ok?T.yes:T.no,l);up({res:{...g.res,[g.i]:ok},fb:ok?'★ '+T.yes:'↻ '+T.no})}
 const locked=g.i in g.res||g.paused,score=Object.values(g.res).filter(Boolean).length
 return <div className="mm"><div className="win">
  <div className="row"><select aria-label="Language" value={l} onChange={e=>{setL(e.target.value as Lang);speechSynthesis?.cancel();set(fresh)}}>{(Object.keys(L) as Lang[]).map(k=><option key={k} value={k}>{L[k].label}</option>)}</select><b>✚ MEDICINE MISSION</b></div>
  <div className="scr">{g.done?<><div className="big">🏆</div><h2>Mission complete: {score} / {meds.length}</h2>{meds.map((x,k)=>!g.res[k]&&<div key={k}>{sentence(x,l)} <button aria-label="Listen" onClick={()=>speak(sentence(x,l),l)}>🔊</button></div>)}{Array.from({length:30},(_,k)=><motion.i key={k} className="spark" style={{left:`${k*37%100}%`,background:['#e58fa6','#ace1e4','#ffd84d'][k%3]}} initial={{y:0}} animate={{y:380,rotate:400,opacity:0}} transition={{duration:1.4,delay:k%5*.08}}/>)}</>
   :!g.on?<><div className="big">💊</div><h2>20-second medicine mission</h2><p>Press ▶ Start</p></>
   :g.paused?<div className="big">❚❚</div>
   :<><div className="big">💊</div><h2>{m.name} {m.strength}</h2><p>{T.q}</p><div className="row">{['🌅','☀️','🌇','🌙'].map((e,t)=><button key={e} disabled={locked} className={g.pick.includes(t)?'sel':''} onClick={()=>{beep(440);up({pick:g.pick.includes(t)?g.pick.filter(x=>x!==t):[...g.pick,t]})}}>{e}<br/>{T.times[t]}</button>)}</div>
    <p>{T.fq}</p><div className="row">{(['before','after','with','any'] as const).map(f=><button key={f} disabled={locked} className={g.food===f?'sel':''} onClick={()=>up({food:f})}>{T.food[f]}</button>)}<button disabled={locked||(!g.pick.length&&!m.asNeeded)||!g.food} onClick={answer}>✔ OK</button></div><p aria-live="polite">{g.fb}</p></>}</div>
  <div className="meter"><i style={{width:g.left*5+'%'}}/></div>
  <div className="row"><button onClick={()=>{set({...fresh,on:true});ask(0)}}>{g.done?'↺ Play again':'▶ Start'}</button><button aria-label="Pause" disabled={!g.on} onClick={()=>{speechSynthesis?.cancel();up({paused:!g.paused})}}>❚❚</button><button aria-label="Previous" disabled={!g.on||g.paused} onClick={()=>go(g.i-1)}>⏮</button><button aria-label="Next" disabled={!g.on||g.paused} onClick={()=>go(g.i+1)}>⏭</button><button aria-label="Replay" disabled={!g.on} onClick={()=>ask()}>↻ 🔊</button><b>{g.left}s · ★ {Object.keys(g.res).length}/{meds.length}</b></div></div></div>
}
