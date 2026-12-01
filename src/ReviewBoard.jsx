import React,{useId,useState} from 'react';
import {Chess} from 'chess.js';
import {Eye,EyeOff,ArrowRight} from 'lucide-react';

const quality={
  best:{label:'Best',symbol:'★',color:'#79b84c',description:'One of the best moves according to Stockfish.'},
  excellent:{label:'Excellent',symbol:'!',color:'#94bd57',description:'A very strong decision with minimal loss of advantage.'},
  good:{label:'Good',symbol:'✓',color:'#8da581',description:'A solid move, although the engine may prefer another option.'},
  inaccuracy:{label:'Inaccuracy',symbol:'?!',color:'#d8ac46',description:'You missed an opportunity to improve your position.'},
  mistake:{label:'Mistake',symbol:'?',color:'#e18a43',description:'This move significantly reduced your chances in the game.'},
  blunder:{label:'Blunder',symbol:'??',color:'#dc6268',description:'A serious mistake that significantly compromised your position.'},
};
const names={p:'Pawn',n:'Knight',b:'Bishop',r:'Rook',q:'Queen',k:'King'};
function info(tag){return quality[tag?.key]||{label:tag?.label||'Analyzed',symbol:tag?.symbol||'•',color:'#8da581',description:'Engine evaluation.'};}
export function QualityIcon({tag,large=false}){if(!tag)return null;const q=info(tag);return <span className={'quality-icon'+(large?' large':'')} style={{'--quality':q.color}} title={`${q.label} · estimated loss ${tag.loss}%`} aria-label={q.label}>{q.symbol}</span>}
function bestSan(last,tag){if(!last?.before||!tag?.best||! /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(tag.best))return null;try{const c=new Chess(last.before);return c.move({from:tag.best.slice(0,2),to:tag.best.slice(2,4),...(tag.best[4]?{promotion:tag.best[4]}:{})}).san}catch{return null}}
export function ReviewBoard({board,flip,last,tag}){
 const [showArrow,setShowArrow]=useState(false);const marker=useId().replace(/[^a-zA-Z0-9_-]/g,'');const q=info(tag);
 const center=s=>{const f='abcdefgh'.indexOf(s[0]),r=Number(s[1])-1;return [ (flip?7-f:f)+.5,(flip?r:7-r)+.5]};
 const best=bestSan(last,tag);const different=tag?.best && (tag.best!==`${last?.from}${last?.to}${last?.promotion||''}`);
 const preview=showArrow&&best&&different;const displayBoard=preview?new Chess(last.before):board;let arrow=null;if(preview){const [x1,y1]=center(tag.best.slice(0,2)),[x2,y2]=center(tag.best.slice(2,4));const len=Math.hypot(x2-x1,y2-y1);if(len>0)arrow={x1,y1,x2:x2-(x2-x1)/len*.2,y2:y2-(y2-y1)/len*.2};}
 return <div className="board-wrap"><div className="board" role="img" aria-label={`Review board, ${last?.san||'starting position'}`}>
 {Array.from({length:64},(_,i)=>{const row=Math.floor(i/8),col=i%8,file=flip?7-col:col,rank=flip?row:7-row,square='abcdefgh'[file]+(rank+1),piece=displayBoard.get(square),highlight=!preview&&last&&(last.from===square||last.to===square),destination=!preview&&tag&&last?.to===square;return <div key={square} className={'square '+((row+col)%2?'dark':'light')+(highlight?' highlight':'')} title={`${square}${piece?' · '+names[piece.type]+' '+(piece.color==='w'?'White':'Black'):''}${destination?' · '+q.label:''}`}>
 {piece&&<img className="board-piece" src={`${import.meta.env.BASE_URL}pieces/${piece.color}${piece.type}.svg`} alt="" draggable={false}/>}
 {col===0&&<small className="rank">{rank+1}</small>}{row===7&&<small className="file">{'abcdefgh'[file]}</small>}
 {destination&&<div className="board-quality" key={`${last.san}-${tag.ply}`}><QualityIcon tag={tag} large/></div>}</div>})}
 {arrow&&<svg className="best-arrow" viewBox="0 0 8 8" aria-hidden="true"><defs><marker id={marker} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="3.4" markerHeight="3.4" orient="auto-start-reverse"><path d="M0 0L10 5L0 10Z" fill="#3caa75"/></marker></defs><line {...arrow} stroke="#3caa75" strokeWidth=".16" strokeLinecap="round" markerEnd={`url(#${marker})`} opacity=".88"/></svg>}
 </div><div className="board-tools"><span>{preview?'Previous position · engine alternative':'← → Navigate through moves'}</span><button className={'arrow-toggle '+(showArrow?'enabled':'')} disabled={!best||!different} onClick={()=>setShowArrow(v=>!v)} aria-pressed={!!preview}>{preview?<EyeOff size={15}/>:<Eye size={15}/>} {preview?'Return to move':'Best move'}</button></div></div>
}
export function MoveFeedback({tag,last,analyzing}){
 if(!tag)return <div className="feedback-placeholder">{analyzing?'Stockfish is analyzing the game…':last?'Analyze the game to classify this move.':'Advance one move to start the review.'}</div>;
 const q=info(tag),best=bestSan(last,tag);const same=tag.best===`${last?.from}${last?.to}${last?.promotion||''}`;
 return <div key={tag.ply} className="quality-popup" style={{'--quality':q.color}} role="status"><QualityIcon tag={tag} large/><div className="quality-copy"><div className="quality-heading"><strong>{q.label}</strong><span>{tag.san}</span></div><p>{q.description}</p><div className="quality-details">{best&&!same&&<span><ArrowRight size={13}/> Best alternative: <b>{best}</b></span>}<span>Estimated loss: <b>{tag.loss} pp</b></span>{Number.isFinite(tag.eval)&&<span>Evaluation (White): <b>{tag.eval>0?'+':''}{tag.eval.toFixed(2)}</b></span>}</div></div></div>
}
export function QualityLegend({moves}){if(!moves)return null;return <div className="quality-summary"><div className="tiny">MOVE CLASSIFICATION</div><div className="quality-summary-grid">{Object.entries(quality).map(([key,q])=><div key={key}><QualityIcon tag={{key,loss:'—'}}/><span>{q.label}</span><b>{moves.filter(m=>m.key===key).length}</b></div>)}</div></div>}
