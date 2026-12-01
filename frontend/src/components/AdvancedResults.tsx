import { useEffect, useMemo, useState } from 'react';
import { ReactFlow, Background, Controls, MiniMap, MarkerType } from '@xyflow/react';
import type { Node, Edge } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { ArrowUpRight, Maximize2, Minimize2, GitBranch, Fingerprint, Copy, Check, Archive, Trash2, RefreshCw, Activity } from 'lucide-react';
import InvestigationResults from './InvestigationResults';
import type { Investigation } from '../services/autopsy';
import { accountToken } from '../services/accounts';
import { listHistory, loadHistory, removeHistory } from '../services/advanced';
import type { AdvancedInvestigation, HistoryItem, Progress } from '../services/advanced';
import './AdvancedResults.css';

const score = (n?: number | null) => typeof n === 'number' ? n.toFixed(2) : '--';
const signed = (n?: number | null) => typeof n === 'number' ? `${n>0?'+':''}${n.toFixed(2)}` : '--';

export function LiveProgress() {
  const [p,setP] = useState<Progress>({status:'queued',stage:'Connecting to Gemini',completed_replays:0,total_replays:0});
  useEffect(() => {
    const receive = (e: Event) => setP((e as CustomEvent<Progress>).detail);
    window.addEventListener('autopsy-progress',receive);
    return () => window.removeEventListener('autopsy-progress',receive);
  },[]);
  return <div className="advanced-progress" role="status" aria-live="polite">
    <Activity size={28}/><h3>{p.stage}</h3>
    <progress value={p.total_replays ? p.completed_replays : undefined} max={p.total_replays || 1}/>
    <p>{p.completed_replays} / {p.total_replays || '…'} prompt replays</p>
    <small>Semantic analysis, reconstruction and scoring also require model requests. Replay completion is not total job completion.</small>
  </div>;
}

export function HistoryArchive({onOpen, busy, revision}: {onOpen:(r:Investigation)=>void;busy:boolean;revision:string}) {
  const [open,setOpen] = useState(false);
  const [items,setItems] = useState<HistoryItem[]>([]);
  const [error,setError] = useState('');
  const [working,setWorking] = useState(false);
  async function refresh() {
    setWorking(true); setError('');
    try {setItems(await listHistory());} catch(e) {setError(e instanceof Error?e.message:'Could not load archive.');} finally {setWorking(false);}
  }
  useEffect(()=>{if(open) void refresh();},[open,revision]);
  async function openCase(id:string) {
    setWorking(true);setError('');
    const token = accountToken();
    try {const report = await loadHistory(id); if (accountToken() !== token) return; onOpen(report);setOpen(false);}catch(e){setError(e instanceof Error?e.message:'Could not open case.');}finally{setWorking(false);}
  }
  async function erase(id:string) {
    if(!window.confirm('Delete this stored investigation?')) return;
    setWorking(true);
    try {await removeHistory(id);await refresh();}catch(e){setError(e instanceof Error?e.message:'Could not delete case.');}finally{setWorking(false);}
  }
  return <div className="advanced-archive">
    <button className="advanced-archive-toggle" onClick={()=>setOpen(v=>!v)} aria-expanded={open}><Archive size={17}/> Evidence archive <span>{open?'Close':'Open'} <ArrowUpRight size={14}/></span></button>
    {open && <div className="archive-body"><div className="archive-tools"><small>LOCAL DATABASE / LAST 50 COMPLETED CASES</small><button disabled={working} onClick={()=>void refresh()} aria-label="Refresh history"><RefreshCw size={16}/></button></div>
      {error && <p role="alert">{error}</p>}
      {!items.length && <p>{working?'Loading…':'No saved cases yet.'}</p>}
      {items.map(item=><div className="archive-item" key={item.case_id}><button disabled={busy||working} onClick={()=>void openCase(item.case_id)}><strong>{item.original_prompt}</strong><small>{new Date(item.created_at).toLocaleString()} · {score(item.baseline_score)} → {score(item.best_score)}</small></button><button disabled={busy||working} aria-label="Delete case" onClick={()=>void erase(item.case_id)}><Trash2 size={16}/></button></div>)}
    </div>}
  </div>;
}

function ExperimentGraph({report}:{report:AdvancedInvestigation}) {
  const [full,setFull] = useState(false);
  const [chosen,setChosen] = useState(report.best_experiment_id||'BASELINE');
  useEffect(()=>{if(!full)return; const key=(e:KeyboardEvent)=>{if(e.key==='Escape')setFull(false);};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[full]);
  const {nodes,edges} = useMemo(()=>{
    const variants=report.experiments.filter(x=>x.id!=='BASELINE'&&x.id!=='RECONSTRUCTION');
    const reconstruction=report.experiments.find(x=>x.id==='RECONSTRUCTION');
    const center=Math.max(0,(variants.length-1)*125);
    const make=(exp:Investigation['experiments'][number],x:number,y:number):Node=>({id:exp.id,position:{x,y},data:{label:<div className="graph-node-content"><small>{exp.id}</small><strong>{exp.fragment|| (exp.id==='RECONSTRUCTION'?'Combined edits':'Original prompt')}</strong><span>{score(exp.average_score)} / 100</span></div>},style:{width:210,background:'#1d221b',color:'#f5f5f0',border:`2px solid ${exp.id===chosen?'#ccff00':exp.id==='RECONSTRUCTION'?'#bd9aff':exp.id==='BASELINE'?'#00ffcc':'#6a7461'}`,borderRadius:4,padding:10}});
    const baseline=report.experiments.find(x=>x.id==='BASELINE')||report.experiments[0];
    const ns:Node[]=[make(baseline,center,0),...variants.map((x,i)=>make(x,i*250,175))];
    const es:Edge[]=variants.map(x=>({id:`base-${x.id}`,source:baseline.id,target:x.id,animated:true,style:{stroke:'#00ffcc'},markerEnd:{type:MarkerType.ArrowClosed,color:'#00ffcc'}}));
    if(reconstruction){ns.push(make(reconstruction,center,350));es.push({id:'base-reconstruction',source:baseline.id,target:reconstruction.id,animated:true,style:{stroke:'#bd9aff',strokeDasharray:'5 5'},markerEnd:{type:MarkerType.ArrowClosed,color:'#bd9aff'}});}
    return {nodes:ns,edges:es};
  },[report,chosen]);
  const active=report.experiments.find(x=>x.id===chosen)||report.experiments[0];
  return <section className={`advanced-graph ${full?'graph-full':''}`}>
    <div className="advanced-heading"><span><GitBranch size={18}/> EXPERIMENT UNIVERSE</span><button onClick={()=>setFull(v=>!v)}>{full?<Minimize2 size={17}/>:<Maximize2 size={17}/>} {full?'Exit':'Expand'}</button></div>
    <h3>Trace every branch.</h3><p>Pan, zoom and select a tested prompt. Lines connect each variation to its baseline, not to causal dependencies.</p>
    <div className="graph-canvas"><ReactFlow nodes={nodes} edges={edges} onNodeClick={(_,n)=>setChosen(n.id)} nodesDraggable={false} nodesConnectable={false} fitView minZoom={0.15} maxZoom={2.5} ><Background gap={22} color="#3b4636"/><Controls showInteractive={false}/><MiniMap nodeColor="#91b900" maskColor="#10110eaa"/></ReactFlow></div>
    <div className="graph-inspector"><small>{active.id} / {score(active.average_score)} POINTS</small><p>{active.prompt}</p></div>
  </section>;
}

function exportResearch(report: AdvancedInvestigation) {
  const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c] || c));
  const experiments = report.experiments.map(e => `<section><h2>${esc(e.id)} · ${esc(e.fragment || e.type)} · ${score(e.average_score)}/100</h2><pre>${esc(e.prompt)}</pre>${(e.outputs||[]).map(r=>`<h3>Replay ${r.repeat} · ${score(r.score)}</h3><pre>${esc(r.output)}</pre><p>${esc(r.evaluation?.explanation)}</p>`).join('')}</section>`).join('');
  const edits = (report.reconstruction_edits||[]).map(e=>`<li><b>${esc(e.before)}</b> → ${esc(e.after||'(removed)')}<p>${esc(e.reason)}</p><small>Referenced experiments: ${esc(e.experiment_ids.join(', ')||'None; goal-based proposal')}</small></li>`).join('');
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>AUTOPSY evidence report</title><style>body{max-width:850px;margin:40px auto;padding:0 20px;font:15px/1.6 system-ui;color:#191b18}h1{font-size:48px;letter-spacing:-2px}h2{border-top:1px solid #bbb;padding-top:16px}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f1f3ef;padding:14px;font:13px/1.6 monospace}section{break-inside:auto}button{padding:10px}@media print{button{display:none}body{margin:0}}</style></head><body><button onclick="window.print()">Print / Save as PDF</button><h1>AUTOPSY / Evidence report</h1><p>Case ${esc(report.case_id)} · ${esc(report.created_at)} · ${esc(report.actual_model)} · ${esc(report.mutation_method)}</p><h2>Original prompt</h2><pre>${esc(report.original_prompt)}</pre><h2>Expected result</h2><pre>${esc(report.expected_result)}</pre><h2>Summary</h2><p>Baseline: ${score(report.baseline_score)} · Best tested: ${score(report.best_score)} · Difference: ${signed(report.improvement)}</p><h2>Best tested variation</h2><pre>${esc(report.best_tested_prompt)}</pre><h2>Reconstructed prompt</h2><pre>${esc(report.reconstructed_prompt||'No valid reconstruction')}</pre><p>Reconstruction score: ${score(report.reconstruction_score)} · Difference: ${signed(report.reconstruction_impact)}</p><ul>${edits}</ul>${experiments}<h2>Limitations</h2><p>${esc(report.limitations)}</p></body></html>`;
  const url=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=`autopsy-report-${report.case_id}.html`;a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export default function AdvancedResults({investigation}:{investigation:Investigation}) {
  const report=investigation as AdvancedInvestigation;
  const [copied,setCopied]=useState(false);
  const [copyError,setCopyError]=useState(false);
  const [shownScore,setShownScore]=useState(0);
  useEffect(()=>{
    if(typeof report.reconstruction_score!=='number')return;
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){setShownScore(report.reconstruction_score);return;}
    let frame=0; const start=performance.now(); const target=report.reconstruction_score;
    const step=(now:number)=>{const t=Math.min(1,(now-start)/650);setShownScore(target*(1-Math.pow(1-t,3)));if(t<1)frame=requestAnimationFrame(step);};
    frame=requestAnimationFrame(step);return()=>cancelAnimationFrame(frame);
  },[report.reconstruction_score]);
  async function copy(){try{await navigator.clipboard.writeText(report.reconstructed_prompt||'');setCopied(true);setCopyError(false);}catch{setCopyError(true);}}
  return <div className="advanced-results">
    <div className="advanced-method"><Fingerprint size={17}/><span>{report.mutation_method||'Legacy investigation'}</span><small>{report.auxiliary_calls??'--'} analysis requests</small><button className="research-export" onClick={()=>exportResearch(report)}>Research report ↗</button></div>
    <InvestigationResults investigation={report}/>
    <ExperimentGraph report={report}/>
    <section className="reconstruction-section">
      <div className="advanced-heading"><span><Fingerprint size={18}/> RECONSTRUCTION / RETESTED</span></div>
      <h3>Rebuild the instruction.</h3>
      {report.reconstructed_prompt ? <>
        <div className="reconstruction-score"><div><small>BASELINE</small><strong>{score(report.baseline_score)}</strong></div><ArrowUpRight size={24}/><div><small>RECONSTRUCTION</small><strong>{score(shownScore)}</strong></div><div><small>DIFFERENCE</small><strong>{signed(report.reconstruction_impact)}</strong></div></div>
        <div className="rewrite-comparison"><article><small>ORIGINAL</small><p>{report.original_prompt}</p></article><article><small>RECONSTRUCTED / TESTED</small><p>{report.reconstructed_prompt}</p></article></div>
        <button className="rewrite-copy" onClick={()=>void copy()}>{copied?'Copied':'Copy reconstructed prompt'} {copied?<Check size={17}/>:<Copy size={17}/>}</button>
        {copyError&&<p>Clipboard unavailable. Select the text manually.</p>}
        <h4>Why each change was proposed</h4>
        {(report.reconstruction_edits||[]).map((edit,i)=><article className="rewrite-edit" key={i}><small>EDIT / {String(i+1).padStart(2,'0')}</small><div className="edit-diff"><del>{edit.before}</del><ins>{edit.after||'(removed)'}</ins></div><p>{edit.reason}</p>{edit.experiment_ids.length?edit.experiment_ids.map(id=>{const preliminary=report.preliminary_evidence?.find(e=>e.experiment_id===id);const final=report.evidence.find(e=>e.experiment_id===id);return <div className="edit-evidence" key={id}>{id} · preliminary {signed(preliminary?.impact)} / final {signed(final?.impact)} pts</div>;}):<small>Goal-based proposal · no isolated experimental support</small>}</article>)}
        <p className="reconstruction-note">The combined rewrite was replayed and scored with all other outputs. Individual edits were not independently retested. {typeof report.reconstruction_impact==='number'&&report.reconstruction_impact<=0?'The rewrite did not outperform the baseline; prefer the best tested variation.':''}</p>
      </>:<p>No valid reconstructed prompt was produced in this investigation.</p>}
    </section>
  </div>;
}