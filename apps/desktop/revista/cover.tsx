import {createRoot} from "react-dom/client";
import {useLayoutEffect,useRef,useState} from "react";
import {ChevronLeft,ChevronRight,Volume2,VolumeX} from "lucide-react";
import {gsap} from "gsap";
import {edgeColors} from "../src/CatalogSpotlight";
import {SheetScore} from "../src/DetailSheet";
import "../src/templates/scene-fonts.css";
import "./cover-shared.css";
import "./cover.css";

const media=["https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1681840/library_hero.jpg","https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1681840/logo.png","https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1681840/ss_d8be5ab47be549ede240ec78247240f8bb23973b.1920x1080.jpg?t=1791824559","https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1681840/ss_b3a16377ddfabad612e967786d4c5ddb5ef7e8c9.1920x1080.jpg?t=1791824559","https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1681840/ss_0412ea56fd53854b492bd606fd91468d1e61e32f.1920x1080.jpg?t=1791824559","https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1681840/ss_805472e3275b488b9a97697809b5eb720de4f4d9.1920x1080.jpg?t=1791824559","https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1681840/ss_65cb60e1e02250e06fa3bfa22957de26e718c17a.1920x1080.jpg?t=1791824559","https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1681840/ss_d5cf647714999dec356ade9577e1e3fb5d929773.1920x1080.jpg?t=1791824559"];
const steam="https://store.steampowered.com/app/1681840/";
const review="https://ladiesgamers.com/abalon-review/";
const game={release:"11 de mayo de 2023",publisher:"D20Studios · WhisperGames",logo:media[1],score:95,count:599,genres:[["tactical","Táctico"],["card_and_board","Cartas y tablero"],["roguelike","Roguelike"]],pages:[
 {art:0,section:"Selección personal",title:"El árbol que te ganó la partida",a:"Hay un árbol detrás de las líneas enemigas. Podés gastar varios turnos en llegar hasta ahí o usar una carta para darle vida. Ahora tenés un aliado en la retaguardia rival.",b:"Por tu gusto por la táctica por turnos, empezaría por acá. En Abalon, decidir dónde aparece una criatura puede ser más importante que elegir cuál invocar."},
 {art:4,section:"Exploración",title:"Cuándo tentar a la suerte",a:"Recorrés el mapa en tiempo real. Al entrar en combate, la acción se detiene. Entre peleas, algunos encuentros se resuelven con un dado de veinte caras.",b:"Hay una decisión fácil de pasar por alto. En muchos de esos encuentros podés retirarte, reunir más dados y volver. Un desvío que parecía arriesgado se convierte en un motivo para seguir explorando.",link:review,source:"Reseña y comentarios · LadiesGamers"},
 {art:3,section:"Mecánicas",title:"Veinte lugares en el mazo",a:"Podés recoger cartas sin tener que jugarlas. En la fogata, elegís cuáles entran en tu mazo de veinte. Ahí aparece el verdadero costo de un hechizo nuevo. ¿Qué carta vas a sacar?",b:"Con magia de Caos te conviene agrupar enemigos para alcanzar a varios con fuego. Con magia Arcana, ese rival tan bien ubicado puede ser el candidato ideal para tomar el control de su mente."},
 {art:5,section:"Comparativa",title:"El terreno también juega",a:"Si alguna vez calculaste la distancia entre un enemigo y una cornisa en Baldur’s Gate 3, probá buscar una pared con pinchos en Abalon. Un empujón puede liberar a otro compañero para que haga algo más útil.",b:"La diferencia llega después de la pelea. Acá el incentivo para seguir es descubrir qué combinación podés armar con el grupo. Si buscás vínculos profundos con los compañeros, la aventura puede quedarte corta."},
 {art:7,section:"Reseñas",title:"El peso del azar",a:"LadiesGamers destaca la libertad de guardar en cualquier momento. Podés interrumpir una expedición de varias horas y retomarla justo donde la dejaste.",b:"La reseña también señala saltos de dificultad. Una mala tirada puede costarte caro incluso después de haber tomado una buena decisión.",link:review,source:"Leer la crítica · LadiesGamers"},
 {art:2,section:"Veredicto",title:"Probá la demo en solitario",a:"Le daría una oportunidad hasta la primera fogata. Si ya estás pensando en qué aliado necesitás para aprovechar una carta que dejaste afuera, hay buenas razones para empezar otra expedición.",b:"Steam también indica cooperativo local y en línea. Si tu prioridad es compartir toda la aventura, comprobá primero qué modos admiten dos jugadores. Mi recomendación se sostiene por el combate y la construcción del mazo.",link:steam,source:"Ver la demo en Steam"}
]};
function Radar(){
 const axes=["Posición","Diálogo","Vínculos","Mazo","Exploración","Combate"];
 const point=(n:number,r:number)=>[180+Math.sin(n*Math.PI/3)*r,149-Math.cos(n*Math.PI/3)*r];
 const polygon=(values:number[])=>values.map((v,n)=>point(n,v*20).join(",")).join(" ");
 return <div className="radar"><svg viewBox="0 0 360 298" role="img" aria-label="Comparativa editorial de Abalon y Baldur’s Gate 3">
 {[1,2,3,4,5].map(v=><polygon key={v} points={polygon(axes.map(()=>v))} stroke="#fff5" fill="none"/>)}
 {axes.map((a,n)=>{const [x,y]=point(n,129),[dx,dy]=point(n,100);return <g key={a}><path d={"M180 149 L"+dx+" "+dy} stroke="#fff4"/><text x={x} y={y+5} textAnchor="middle" fill="white">{a}</text></g>})}
 <polygon points={polygon([5,5,5,0,5,5])} stroke="#80e7fc" fill="#80e7fc30" strokeWidth="2"/>
 <polygon points={polygon([5,1,1,5,3,5])} stroke="#ff9b49" fill="#ff8b3355" strokeWidth="2"/>
 </svg><div><b>● Abalon</b>　<span>● Baldur’s Gate 3</span></div><small>Énfasis de cada juego · lectura editorial</small></div>
}
function GamePresentation({data}:{data:typeof game}){
 const root=useRef<HTMLElement>(null);
 const [i,set]=useState(0),[voice,on]=useState(false),[error,warn]=useState("");
 const p=data.pages[i],src=media[p.art],synth=window.speechSynthesis;
 function go(n:number){set((n+data.pages.length)%data.pages.length)}
 useLayoutEffect(()=>{
  function key(e:KeyboardEvent){if(e.key==="ArrowRight")go(i+1);if(e.key==="ArrowLeft")go(i-1)}
  window.addEventListener("keydown",key);
  let active=true;
  const el=root.current!;
  const art=el.querySelector<HTMLImageElement>(".art")!;
  const canvas=el.querySelector<HTMLCanvasElement>(".extension")!;
  const sample=()=>{
   if(!active||!art.naturalWidth)return;
   const wall=canvas.parentElement!;
   const w=canvas.width=wall.clientWidth,h=canvas.height=canvas.clientHeight;
   const ratio=Math.min(w*(h<wall.clientHeight-5?1:i===4?.54:Math.min(.636,1.78*h/w))/art.naturalWidth,h/art.naturalHeight);
   const aw=Math.round(art.naturalWidth*ratio),ah=Math.round(art.naturalHeight*ratio);
   const y=Math.round((h-ah)/2);
   art.style.width=aw+"px";art.style.height=ah+"px";art.style.top=y+"px";
   const c=canvas.getContext("2d")!;
   const sw=art.naturalWidth,sh=art.naturalHeight;
   // Only the outside rows and last column feed the extension.
   if(y>0)c.drawImage(art,0,0,sw,1,0,0,aw,y);
   if(h-y-ah>0)c.drawImage(art,0,sh-1,sw,1,0,y+ah,aw,h-y-ah);
   const strip=document.createElement("canvas");
   strip.width=1;strip.height=64;
   const sc=strip.getContext("2d")!;
   sc.imageSmoothingQuality="high";
   sc.drawImage(art,sw-1,0,1,sh,0,0,1,64);
   c.drawImage(strip,aw,y,w-aw,ah);
   if(y>0)c.drawImage(strip,0,0,1,1,aw,0,w-aw,y);
   if(h-y-ah>0)c.drawImage(strip,0,63,1,1,aw,y+ah,w-aw,h-y-ah);
   wall.style.setProperty("--seam",aw+"px");
   wall.style.setProperty("--pad",y+"px");
   edgeColors(src,0,undefined,8).then(colors=>{
    if(active&&colors)el.style.setProperty("--light",colors.bottom[3]);
   });
  };
  art.addEventListener("load",sample);
  const resize=new ResizeObserver(sample);resize.observe(canvas.parentElement!);sample();
   const ctx=gsap.context(()=>{
   gsap.from(".card-body",{y:12,opacity:0,duration:.6,ease:"power2.out"});
   gsap.fromTo(".front",{z:250,y:75,rotationY:23,opacity:0},{z:76,y:0,rotationY:6,opacity:1,duration:1.15,ease:"power3.out"});
   gsap.fromTo(".wall",{z:-135,rotationY:-3},{z:-34,rotationY:0,duration:1.2,ease:"power3.out"});
   
   if(i===4)
   gsap.from(".ga-sheet-score-bar i",{scaleY:.15,stagger:.045,duration:.45});
  },el);
  return ()=>{active=false;art.removeEventListener("load",sample);resize.disconnect();window.removeEventListener("keydown",key);ctx.revert()};
 },[i]);
 useLayoutEffect(()=>{
  if(!voice||!synth)return;
  let active=true;
  const u=new SpeechSynthesisUtterance([p.title,i===4?"Lo bueno. "+p.a:p.a,i===4?"Lo malo. "+p.b:p.b].join(". ").replaceAll("..","."));
  const voices=synth.getVoices().filter(v=>v.lang.startsWith("es"));
  u.voice=voices.find(v=>v.lang==="es-AR")??voices[0]??null;
  u.lang=u.voice?.lang??"es-AR";u.rate=.98;
  u.onerror=()=>{if(active){warn("No se pudo reproducir la voz en español.");on(false)}};
  synth.speak(u);
  return ()=>{active=false;synth.cancel()};
 },[voice,i]);
 function camera(x:number,y:number){
  const r=root.current!;
  const move=(selector:string,vars:gsap.TweenVars)=>gsap.to(r.querySelector(selector),{...vars,overwrite:"auto",duration:.8,ease:"power2.out"});
  move(".wall",{x:-x*innerWidth*.018,y:-y*innerHeight*.009,rotationY:-x*1.2});
  move(".front",{x:x*innerWidth*.085,y:y*innerHeight*.042,rotationY:6+x*13,rotationX:-y*7});
 }
 return <main className={"s"+i} ref={root} onPointerMove={e=>camera(e.clientX/innerWidth-.5,e.clientY/innerHeight-.5)} onPointerLeave={()=>camera(0,0)}>
 <div className="floor"/>
 <div className="wall"><canvas className="extension" aria-hidden="true"/><img key={src} className="art" src={src} alt={p.section+" · Abalon"}/><div className="shade"/>
  <aside><article className="card-body" key={i}><small className="panel-kicker">0{i+1}　/　{p.section}</small><h1>{p.title}</h1>
 <div className="paragraphs"><p>{i===4&&<b>Lo bueno</b>}{p.a}</p><p>{i===4&&<b>Lo malo</b>}{p.b}</p></div>
 {p.link&&<a href={p.link} target="_blank" rel="noreferrer">{p.source} ↗</a>}</article>
 <nav><div className="steps">{data.pages.map((s,n)=><button key={n} aria-label={s.section} aria-current={i===n} onClick={()=>go(n)}/>)}</div>
 <div className="card-row"><button aria-label="Anterior" disabled={!i} onClick={()=>go(i-1)}><ChevronLeft/></button><button className="card-dl" onClick={()=>go(i+1)}>{i===5?"Portada":"Siguiente"}<ChevronRight size={17}/></button>
 <button className="sound-toggle" aria-label={voice?"Silenciar narración":"Escuchar narración"} title="Narración en español" disabled={!synth} aria-pressed={voice} onClick={()=>{warn("");on(!voice)}}>{voice?<Volume2 size={17}/>:<VolumeX size={17}/>}</button></div>{error&&<span role="status">{error}</span>}</nav>
 </aside></div> <div className="front" key={"front"+i}>
 {i===0&&<div className="identity"><img src={data.logo} alt="Abalon"/><div>{data.release}</div><strong>{data.publisher}</strong></div>}
 {i===1&&<div className="genres">{data.genres.map(([id,label])=><figure key={id}><img src={"/ga/generos/"+id+".png"} alt=""/><figcaption>{label}</figcaption></figure>)}</div>}
 {i===2&&<div className="limit"><b>20</b><span>cartas<br/>por mazo</span></div>}
 {i===3&&<Radar/>}
 {i===4&&<SheetScore source="steam" value={data.score} percent label={"Positivas en Steam · "+data.count+" reseñas"}/>}
 {i===5&&<div className="last"><span>Multijugador</span><strong>Cooperativo</strong>Local y en línea</div>}
 </div>
</main>
}
createRoot(document.getElementById("root")!).render(<GamePresentation data={game}/>);


