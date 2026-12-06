/* WebPlotter v2: embeddable canvas graph, requires Math.js */
(()=>{"use strict";
const palette=["#0072B2","#D55E00","#009E73","#CC79A7","#E69F00"];
const allowed=new Set(["sin","cos","tan","asin","acos","atan","sinh","cosh","tanh","sqrt","cbrt","abs","exp","log","log10","floor","ceil","round","sign","min","max","pow"]);
function normalizeLatex(input){
 let s=String(input).trim().replace(/^\$+|\$+$/g,"").replace(/^y\s*=\s*/,"").replace(/\\left|\\right/g,"").replace(/\\,/g," ").replace(/\\(?:cdot|times)/g,"*").replace(/\\pi\b/g,"pi");
 function group(i){if(s[i]!=="{")throw Error("Expected LaTeX group");let depth=1,j=i+1;for(;j<s.length&&depth;j++){if(s[j]==="{")depth++;if(s[j]==="}")depth--}if(depth)throw Error("Unclosed LaTeX group");return [s.slice(i+1,j-1),j]}
 for(let i=0;i<s.length;){let cmd=s.startsWith("\\frac",i)?"frac":s.startsWith("\\sqrt",i)?"sqrt":null;if(!cmd){i++;continue}let j=i+5;while(/\s/.test(s[j]||"")&&j<s.length)j++;const [a,k]=group(j);let rep;if(cmd==="frac"){j=k;while(/\s/.test(s[j]||"")&&j<s.length)j++;const [b,end]=group(j);j=end;rep="(("+normalizeLatex(a)+")/("+normalizeLatex(b)+"))"}else{j=k;rep="sqrt("+normalizeLatex(a)+")"}s=s.slice(0,i)+rep+s.slice(j);i+=rep.length}
 s=s.replace(/\\(sin|cos|tan|log|ln|exp|arctan)\b/g,(_,f)=>f==="ln"?"log":f==="arctan"?"atan":f).replace(/\{/g,"(").replace(/\}/g,")");
 if(s.includes("\\"))throw Error("Unsupported LaTeX command");return s;
}
function compile(expr,names=[]){
 expr=normalizeLatex(expr);
 if(!window.math)throw Error("Math.js is required");
 const node=math.parse(expr);
 node.traverse((n,p,parent)=>{
 if(!["ConstantNode","SymbolNode","OperatorNode","FunctionNode","ParenthesisNode"].includes(n.type))throw Error("Unsupported expression: "+n.type);
 if(n.isConstantNode&&typeof n.value!=="number")throw Error("Numeric constants only");
 if(n.isOperatorNode&&!["+","-","*","/","^","%"].includes(n.op))throw Error("Unsupported operator");
 if(n.isFunctionNode&&(!n.fn.isSymbolNode||!allowed.has(n.fn.name)))throw Error("Unsupported function");
 if(n.isSymbolNode&&!["x","pi","e",...names].includes(n.name)&&!(parent&&parent.isFunctionNode&&parent.fn===n&&allowed.has(n.name)))throw Error("Unknown symbol: "+n.name);
 });
 const c=node.compile();return (x,params)=>{try{const y=c.evaluate({...params,x});return typeof y==="number"&&Number.isFinite(y)?y:NaN}catch{return NaN}};
}
function mount(root,config={}){
 const initial={xmin:0,xmax:10,ymin:-5,ymax:10,...config.bounds};
 if(!Object.values(initial).every(Number.isFinite)||initial.xmax<=initial.xmin||initial.ymax<=initial.ymin)throw Error("Invalid bounds");
 let view={...initial},params={},frame=0,w=0,h=0,dpr=1,svgParts=[];
 const specs=(config.functions||[]).map((f,i)=>typeof f==="string"?{expr:f,color:palette[i%palette.length]}:{color:palette[i%palette.length],...f});
 const definitions=config.parameters||{};
 for(const [k,p] of Object.entries(definitions)){if(!/^[a-zA-Z][a-zA-Z0-9_]*$/.test(k)||["x","e","pi","constructor","prototype","__proto__"].includes(k)||allowed.has(k))throw Error("Invalid parameter");params[k]=Number(p.value??p.min??0);}
 root.classList.add("wp2");root.replaceChildren();
 const toolbar=document.createElement("div");toolbar.className="wp2-tools";root.append(toolbar);
 const legend=document.createElement("div");legend.className="wp2-legend";root.append(legend);
 const canvas=document.createElement("canvas");canvas.tabIndex=0;canvas.setAttribute("aria-label",config.title||"Interactive function graph");canvas.style.height=Math.max(160,Math.min(1200,Number(config.height)||400))+"px";root.append(canvas);
 const ctx=canvas.getContext("2d"),status=document.createElement("div");status.className="wp2-status";status.setAttribute("role","status");root.append(status);
 const button=(label,fn)=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.addEventListener("click",fn);toolbar.append(b)};
 const models=specs.map(s=>{let fn=null,error="";try{fn=compile(s.expr,Object.keys(params))}catch(e){error=e.message}const label=document.createElement("span");label.style.color=s.color;label.textContent=(s.label||s.expr)+(error?" ("+error+")":"");legend.append(label);return {...s,fn,error}});
 function schedule(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;draw()})}
 function zoom(f,px=w/2,py=h/2){const x=view.xmin+px/w*(view.xmax-view.xmin),y=view.ymax-py/h*(view.ymax-view.ymin);const next={xmin:x+(view.xmin-x)*f,xmax:x+(view.xmax-x)*f,ymin:y+(view.ymin-y)*f,ymax:y+(view.ymax-y)*f};if(next.xmax-next.xmin>1e-8&&next.xmax-next.xmin<1e12&&next.ymax-next.ymin>1e-8&&next.ymax-next.ymin<1e12){view=next;schedule()}}
 button("+",()=>zoom(.8));button("−",()=>zoom(1.25));button("Reset",()=>{view={...initial};schedule()});
 button("PNG",()=>{const a=document.createElement("a");a.download="graph.png";a.href=canvas.toDataURL("image/png");a.click()});
 button("SVG",()=>{draw();const a=document.createElement("a"),blob=new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'">'+svgParts.join("")+'</svg>'],{type:"image/svg+xml"});const url=URL.createObjectURL(blob);a.href=url;a.download="graph.svg";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]));
 for(const [k,p] of Object.entries(definitions)){const label=document.createElement("label"),out=document.createElement("span"),input=document.createElement("input");input.type="range";input.min=p.min??0;input.max=p.max??10;input.step=p.step??.1;input.value=params[k];params[k]=Number(input.value);out.textContent=k+" = "+params[k];input.setAttribute("aria-label",k);input.addEventListener("input",()=>{params[k]=Number(input.value);out.textContent=k+" = "+params[k];schedule()});label.append(out,input);toolbar.append(label)}
 const nice=n=>{const p=10**Math.floor(Math.log10(n)),r=n/p;return (r<=1?1:r<=2?2:r<=5?5:10)*p};
 const fmt=n=>Number(n.toPrecision(5)).toString();
 function draw(){if(!w||!h)return;ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle="#fff";ctx.fillRect(0,0,w,h);svgParts=['<rect width="100%" height="100%" fill="white"/>'];
 const dx=view.xmax-view.xmin,dy=view.ymax-view.ymin,X=x=>(x-view.xmin)/dx*w,Y=y=>(view.ymax-y)/dy*h;
 const sx=nice(dx/Math.max(2,w/80)),sy=nice(dy/Math.max(2,h/55));ctx.font="11px system-ui";ctx.lineWidth=1;
 const labelAt=(t,x,y)=>{ctx.fillText(t,x,y);svgParts.push('<text x="'+x+'" y="'+y+'" font-size="11" font-family="sans-serif" fill="#374151">'+esc(t)+'</text>')};
 const line=(a,b,c,d,color)=>{ctx.strokeStyle=color;ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(c,d);ctx.stroke();svgParts.push('<line x1="'+a+'" y1="'+b+'" x2="'+c+'" y2="'+d+'" stroke="'+esc(color)+'"/>')};
 for(let i=Math.ceil(view.xmin/sx),end=Math.floor(view.xmax/sx);i<=end&&i<Math.ceil(view.xmin/sx)+200;i++){const v=i*sx,x=X(v);line(x,0,x,h,"#e5e7eb");ctx.fillStyle="#374151";labelAt(fmt(v),Math.min(w-40,x+3),Math.max(12,Math.min(h-4,Y(0)+14)))}
 for(let i=Math.ceil(view.ymin/sy),end=Math.floor(view.ymax/sy);i<=end&&i<Math.ceil(view.ymin/sy)+200;i++){const v=i*sy,y=Y(v);line(0,y,w,y,"#e5e7eb");if(v!==0){ctx.fillStyle="#374151";labelAt(fmt(v),Math.max(3,Math.min(w-42,X(0)+4)),Math.max(11,y-3))}}
 if(view.xmin<=0&&view.xmax>=0)line(X(0),0,X(0),h,"#64748b");if(view.ymin<=0&&view.ymax>=0)line(0,Y(0),w,Y(0),"#64748b");
 for(const m of models){if(!m.fn)continue;const lo=Math.max(view.xmin,m.xmin??-Infinity),hi=Math.min(view.xmax,m.xmax??Infinity);if(lo>=hi)continue;
 ctx.strokeStyle=m.color;ctx.lineWidth=2;ctx.beginPath();let last=null,path=[];
 const count=Math.min(6000,Math.max(100,Math.ceil((X(hi)-X(lo))*2)));
 for(let i=0;i<=count;i++){const x=lo+(hi-lo)*i/count,y=m.fn(x,params),py=Y(y),px=X(x);
 if(!Number.isFinite(py)||Math.abs(py)>h*100){last=null;continue}
 let join=last&&Math.abs(py-last.py)<h*1.5;
 if(join){const mid=Y(m.fn((x+last.x)/2,params));if(!Number.isFinite(mid)||Math.abs(mid-(py+last.py)/2)>h*.25)join=false}
 if(join)ctx.lineTo(px,py);else ctx.moveTo(px,py);path.push((join?"L":"M")+px.toFixed(3)+" "+py.toFixed(3));last={x,py};
 }ctx.stroke();svgParts.push('<path d="'+path.join(" ")+'" fill="none" stroke="'+esc(m.color)+'" stroke-width="2"/>');}
 status.textContent=models.filter(m=>m.error).map(m=>m.expr+": "+m.error).join("; ");
 }
 const resize=()=>{w=canvas.clientWidth;h=canvas.clientHeight;if(!w||!h)return;dpr=Math.min(3,window.devicePixelRatio||1);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);schedule()};
 const observer=new ResizeObserver(resize);observer.observe(canvas);resize();
 const pointers=new Map();const pos=e=>{const r=canvas.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}};
 const pan=(dx,dy)=>{const a=dx/w*(view.xmax-view.xmin),b=dy/h*(view.ymax-view.ymin);view={xmin:view.xmin-a,xmax:view.xmax-a,ymin:view.ymin+b,ymax:view.ymax+b};schedule()};
 canvas.addEventListener("pointerdown",e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,pos(e))});
 canvas.addEventListener("pointermove",e=>{if(!pointers.has(e.pointerId))return;const old=pointers.get(e.pointerId),p=pos(e);if(pointers.size===2){const q=[...pointers.entries()].find(([id])=>id!==e.pointerId)[1],a=Math.hypot(old.x-q.x,old.y-q.y),b=Math.hypot(p.x-q.x,p.y-q.y);if(a>2&&b>2){pan((p.x-old.x)/2,(p.y-old.y)/2);zoom(a/b,(p.x+q.x)/2,(p.y+q.y)/2)}}else if(pointers.size===1)pan(p.x-old.x,p.y-old.y);pointers.set(e.pointerId,p)});
 for(const event of ["pointerup","pointercancel","lostpointercapture"])canvas.addEventListener(event,e=>pointers.delete(e.pointerId));
 canvas.addEventListener("wheel",e=>{e.preventDefault();const p=pos(e);zoom(e.deltaY<0?.85:1.18,p.x,p.y)},{passive:false});
 canvas.addEventListener("keydown",e=>{const moves={ArrowLeft:[30,0],ArrowRight:[-30,0],ArrowUp:[0,30],ArrowDown:[0,-30]};if(moves[e.key]){e.preventDefault();pan(...moves[e.key])}else if(["+","=","-"].includes(e.key)){e.preventDefault();zoom(e.key==="-"?1.25:.8)}});
 return {redraw:schedule,destroy(){observer.disconnect();if(frame)cancelAnimationFrame(frame);root.replaceChildren();root.classList.remove("wp2")}};
}
function auto(){document.querySelectorAll(".web-plotter:not([data-wp-mounted])").forEach(el=>{try{mount(el,JSON.parse(el.dataset.config||"{}"));el.dataset.wpMounted="true"}catch(e){el.textContent="Graph error: "+e.message}})}
window.WebPlotter={mount,compile,normalizeLatex,auto};if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",auto);else auto();
})();