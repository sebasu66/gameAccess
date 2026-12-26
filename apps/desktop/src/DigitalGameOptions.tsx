import { GaButton, GaClose } from "./components/ga/Buttons";
import { useEffect, useState } from "react";
import { getSteamStoreLanguage, useI18n } from "./i18n";
import { useDialogFocus } from "./dialogFocus";
import GaTabs from "./GaTabs";
import { emptyAutomation, loadAutomation, saveAutomation, type AutomationFields } from "./catalog/ExecutionProfiles";
import { digitalProcessManager, type DigitalLaunchOptions } from "./catalog/DigitalProcessManager";
import { getGameCard, setGameCard, storeGenres, type GameCard } from "./gameCard";
import GameGenresField from "./GameGenresField";
import GameImagesOverlay from "./GameImagesOverlay";
import { Languages, Play, Wand2 } from "lucide-react";
import GaAccordion, { type GaAccordionItem } from "./components/ga/Accordion";
import { GaSettingRow, GaSettingsTable } from "./components/ga/SettingsTable";
import { usePlus } from "./kidMode";
import type { CatalogGame } from "./types";
const copy = {
 es: {cardTab:"Personalización",cardTitle:"Ficha del juego",cardName:"Nombre a mostrar",cardNameHint:"Si queda vacío se usa el de la tienda.",cardCover:"Imágenes",cardCoverHint:"Portada, colmena, apaisada y banner: de esta PC, de una dirección web o de SteamGridDB.",cardCoverPick:"Elegir imagen…",cardVisible:"Mostrar en Jugar",cardVisibleHint:"Un juego oculto sigue en el administrador de biblioteca, donde se puede volver a mostrar.",cardPlus:"Personalizar la ficha es parte de PLUS. En BASE se puede cambiar el idioma y la ejecución del juego.",langLead:"Los juegos traen su idioma en un archivo de ajustes. Game Access puede ponerlo en español, de a un juego por vez y solo cuando se lo pedís.",langSet:"Poner el juego en español",langSetTip:"Game Access busca el archivo de ajustes del juego y lo configura en español. Tené en cuenta que si el juego no admite español esto puede romperlo; se deshace con «Revertir el cambio de idioma».",langRevert:"Revertir el cambio de idioma",langRevertTip:"Devuelve los archivos de ajustes como estaban, desde la copia que se guardó antes de cambiarlos.",langNoSpanish:"Steam no lista el español entre los idiomas de este juego, así que no se lo cambiamos: hacerlo podría impedir que abra.",langReverted:"Los archivos de idioma volvieron a como estaban.",langWorking:"Cambiando el idioma…",langDone:"Listo, el juego quedó en español. Archivos cambiados:",langFailed:"No se pudo cambiar el idioma.",
  title:"Idioma y ejecución",language:"Idioma del juego",repair:"Buscar y reparar idioma",hint:"Busca ajustes de idioma en archivos INI y conserva una copia original. El juego necesita incluir ese idioma.",tabLanguage:"Idioma",tabLaunch:"Ejecución",keep:"No cambiar el idioma del juego",keepHint:"El juego queda con el idioma que trae. Si GameAccess lo había cambiado, al jugar vuelve al original.",exe:"Archivo ejecutable",automatic:"Detectar automáticamente",args:"Argumentos de lanzamiento",admin:"Ejecutar como administrador",adminHint:"Windows pedirá autorización al jugar.",decompress:"Descomprimir el fix en cada ejecución",decompressHint:"Antes de jugar, el fix o crack se vuelve a descomprimir sobre el juego, por si el antivirus borró archivos.",save:"Guardar opciones",close:"Cerrar",saved:"Opciones guardadas.",repaired:"Archivos corregidos",none:"No se encontraron ajustes de idioma que cambiar.",backup:"La restauración de respaldos y los ajustes automáticos siguen activos.",loading:"Leyendo archivos del juego…",spanish:"Español",english:"Inglés",portuguese:"Portugués",french:"Francés",german:"Alemán",appLanguage:"Idioma de la aplicación",
  linkedTitle:"Ejecución",linkedHint:"Es un juego vinculado: Game Access lo ejecuta desde su carpeta y no cambia sus archivos.",command:"Comando de ejecución",commandHint:"Si queda vacío se usa el de siempre:",commandReset:"Usar el de siempre",
  helpIntro:"Cada línea es un paso y se ejecutan en orden. Con «wait 5» se esperan 5 segundos entre un paso y el siguiente. Las líneas que empiezan con # son notas. ID es el número del juego en Steam.",
  help:[
   {title:"1. Cerrar la sesión de Steam",lines:[[String.raw`"C:\Program Files (x86)\Steam\steam.exe" -shutdown`,"Cierra Steam con la cuenta que tenga abierta. Antes del paso siguiente se espera a que Steam termine de cerrarse."]]},
   {title:"2. Entrar con otra cuenta",lines:[[String.raw`"C:\Program Files (x86)\Steam\steam.exe" -login USUARIO CONTRASEÑA`,"Abre Steam con esa cuenta. Si Steam pide el código de Steam Guard, hay que escribirlo en Steam. La contraseña queda guardada en esta PC (nunca en los registros)."],["wait 15","Le da tiempo a Steam para terminar de entrar antes de abrir el juego."]]},
   {title:"3. Ejecutar el juego",lines:[["steam://rungameid/ID","Lo abre Steam, como sus accesos directos. Es el de siempre para los juegos de Steam."],["steam://run/ID//-dx11 -windowed/","Lo abre Steam con argumentos (van entre las dos barras dobles y la final)."],[String.raw`"C:\Program Files (x86)\Steam\steam.exe" -applaunch ID -dx11`,"Steam desde la terminal, con argumentos."],[String.raw`"D:\Juegos\Cyberpunk 2077\bin\x64\Cyberpunk2077.exe"`,"El ejecutable del juego directo, sin Steam: sirve para los juegos cuyo launcher no necesita Steam abierto ni verifica la licencia (Cyberpunk 2077, por ejemplo). En ese caso no hacen falta los pasos 1 y 2."]]},
  ],
  helpNote:"Después de cambiar el comando, usá «Verificar que corre» para probarlo."},
 en: {cardTab:"Personalization",cardTitle:"Game card",cardName:"Display name",cardNameHint:"When empty, the store's name is used.",cardCover:"Pictures",cardCoverHint:"Cover, hive, horizontal and banner: from this PC, a web address or SteamGridDB.",cardCoverPick:"Choose picture…",cardVisible:"Show in Play",cardVisibleHint:"A hidden game stays in the library manager, where it can be shown again.",cardPlus:"Personalizing the card is part of PLUS. On BASE you can still change the game's language and launch.",langLead:"Games keep their language in a settings file. Game Access can set it to Spanish, one game at a time and only when you ask.",langSet:"Put the game in Spanish",langSetTip:"Game Access looks for the game's settings file and sets it to Spanish. Mind that if the game does not support Spanish this can break it; undo it with “Undo the language change”.",langRevert:"Undo the language change",langRevertTip:"Puts the settings files back as they were, from the copy saved before changing them.",langNoSpanish:"Steam does not list Spanish among this game's languages, so we do not change it: doing so could keep it from opening.",langReverted:"The language files are back as they were.",langWorking:"Changing the language…",langDone:"Done, the game is now in Spanish. Files changed:",langFailed:"The language could not be changed.",
  title:"Language and launch",language:"Game language",repair:"Find and repair language",hint:"Finds language settings in INI files and keeps an original backup. The game must include that language.",tabLanguage:"Language",tabLaunch:"Launch",keep:"Don't change the game's language",keepHint:"The game keeps the language it ships with. If GameAccess had changed it, it goes back to the original when you play.",exe:"Executable file",automatic:"Detect automatically",args:"Launch arguments",admin:"Run as administrator",adminHint:"Windows will ask for permission when you play.",decompress:"Extract the fix on every launch",decompressHint:"Before playing, the fix or crack is extracted over the game again, in case antivirus deleted files.",save:"Save options",close:"Close",saved:"Options saved.",repaired:"Files repaired",none:"No language settings needed changing.",backup:"Archive restoration and automatic fixes remain active.",loading:"Reading game files…",spanish:"Spanish",english:"English",portuguese:"Portuguese",french:"French",german:"German",appLanguage:"App language",
  linkedTitle:"Launch",linkedHint:"A linked game: Game Access runs it from its folder and does not change its files.",command:"Launch command",commandHint:"When empty, the usual one is used:",commandReset:"Use the usual one",
  helpIntro:"Each line is a step and they run in order. “wait 5” waits 5 seconds between one step and the next. Lines starting with # are notes. ID is the game's number on Steam.",
  help:[
   {title:"1. Sign out of Steam",lines:[[String.raw`"C:\Program Files (x86)\Steam\steam.exe" -shutdown`,"Closes Steam with whatever account is open. The next step waits until Steam has really closed."]]},
   {title:"2. Sign in with another account",lines:[[String.raw`"C:\Program Files (x86)\Steam\steam.exe" -login USER PASSWORD`,"Opens Steam with that account. If Steam asks for the Steam Guard code, type it in Steam. The password stays saved on this PC (never in the logs)."],["wait 15","Gives Steam time to finish signing in before the game opens."]]},
   {title:"3. Run the game",lines:[["steam://rungameid/ID","Steam opens it, as its desktop shortcuts. The usual one for Steam games."],["steam://run/ID//-dx11 -windowed/","Steam opens it with arguments (between the double slashes and the last one)."],[String.raw`"C:\Program Files (x86)\Steam\steam.exe" -applaunch ID -dx11`,"Steam from a terminal, with arguments."],[String.raw`"D:\Games\Cyberpunk 2077\bin\x64\Cyberpunk2077.exe"`,"The game's own executable, without Steam: for games whose launcher needs neither Steam open nor a license check (Cyberpunk 2077, say). Then steps 1 and 2 are not needed."]]},
  ],
  helpNote:"After changing the command, use “Check that it runs” to try it."},
};
/**
 * A game's options: its card (name, cover, main genre, shown in Play; gameCard.ts) for every game of the library, and
 * language and launch for a game on this PC. `cardOnly` for a game whose files Game Access does not run (one owned in
 * Steam, a download not finished, one in the deep-freeze archive). `openOnCard` opens it on the card (the library
 * manager's "Game card").
 */
export default function DigitalGameOptions({game,onClose=()=>undefined,disabled=false,cardOnly=false,openOnCard=false,layout="dialog",extra=[]}:{/** Panel layout: more sections of the same accordion (the game's log). */extra?:GaAccordionItem[];game:CatalogGame;onClose?:()=>void;disabled?:boolean;cardOnly?:boolean;openOnCard?:boolean;
 /** `panel`: the groups as groups of a properties panel, inside the Manager's detail (§4.49). */ layout?:"dialog"|"panel"}) {
 const {locale}=useI18n(); const c=copy[locale];
 const plus=usePlus();
 const ref=useDialogFocus(onClose);
 const [options,setOptions]=useState<DigitalLaunchOptions>({executable:"",arguments:"",administrator:false,language:""});
 const [executables,setExecutables]=useState<string[]>([]);
 const [automation,setAutomation]=useState<AutomationFields>(emptyAutomation);
 const [card,setCard]=useState<GameCard>(()=>getGameCard(game));
 const [pictures,setPictures]=useState(false);
 const [loading,setLoading]=useState(!cardOnly); const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState(""); const [error,setError]=useState("");
 // What happened is said next to the button that was pressed: at the bottom of the panel it was never seen.
 const [about,setAbout]=useState<"language"|"save">("save"); const [changing,setChanging]=useState(false);
 // A Steam game is started by its launch command (its steps: sign out, sign in, run). A game linked from a folder has
 // the launch options of any game (executable, arguments, administrator) but no language or fix: its files are not changed.
 const [linked,setLinked]=useState<{command:string;usual:string}|null>(null);
 const [folderLink,setFolderLink]=useState(false);
 useEffect(()=>{if(cardOnly)return; let live=true; void digitalProcessManager.gameOptions(game).then(result=>{
   if(live&&result.linked&&result.kind==="folder"){setFolderLink(true);if(result.options)setOptions(result.options);setExecutables(result.executables??[]);return;}
   if(live&&result.linked){setLinked({command:result.command??"",usual:result.default_command??""});return;}
   if(live){if(result.options) setOptions(result.options);setExecutables(result.executables??[]);}
   return loadAutomation(game.app_id??game.id).then(found=>{if(live)setAutomation(found);});
 }).catch(error=>{if(live)setError(String(error));}).finally(()=>{if(live)setLoading(false);});return()=>{live=false;};},[game.app_id,game.id,cardOnly]);
 const save=async(repair=false)=>{
   setBusy(true);setError("");setMessage("");setAbout("save");
   try {
     setCard(setGameCard(game,card));
     if(cardOnly){setMessage(c.saved);return;}
     if(linked){const result=await digitalProcessManager.saveLaunchCommand(game,linked.command);
       if(result.error) throw new Error(result.error);
       setLinked({command:result.command??"",usual:result.default_command??linked.usual});setMessage(c.saved);return;}
     if(folderLink){const result=await digitalProcessManager.saveGameOptions(game,options);
       if(result.error) throw new Error(result.error);
       if(result.options) setOptions(result.options);setMessage(c.saved);return;}
     // One switch for the fix: the options' re-apply and the profile's (when it declares an archive) follow it together.
     await digitalProcessManager.saveGameOptions(game,{...options,backupEnabled:decompress,backupArchive:""});
     await saveAutomation(game.app_id??game.id,automation);
     if(repair){const result=await digitalProcessManager.repairLanguage(game);
       setMessage(result.changed?.length ? c.repaired+": "+result.changed.join(", ") : c.none);
       if(result.errors?.length) setError(result.errors.map(item=>item.file+": "+item.error).join("\n"));
     }else setMessage(c.saved);
   }catch(error){setError(String(error));}finally{setBusy(false);}
 };
 /** Puts this one game's settings files in Spanish, and remembers it so playing it does not undo the change. */
 const setSpanish=async()=>{
   setBusy(true);setChanging(true);setError("");setMessage("");setAbout("language");
   try {
     // Only the language is saved: the other options on screen may be old (a reinstalled game has another executable).
     const saved=await digitalProcessManager.saveGameOptions(game,{language:"spanish"});
     if(saved.error) throw new Error(saved.error);
     if(saved.options) setOptions(saved.options);
     const result=await digitalProcessManager.repairLanguage(game);
     // The launcher checks whether the game ships Spanish at all: when it does not, nothing was touched.
     if((result as {supported?:boolean}).supported===false){setMessage("");setError(c.langNoSpanish);return;}
     setMessage(result.changed?.length ? c.langDone+" "+result.changed.join(", ") : c.none);
     if(result.errors?.length) setError(result.errors.map(item=>item.file+": "+item.error).join("\n"));
   }catch(error){setError(c.langFailed+" "+(error instanceof Error?error.message:String(error)));}finally{setBusy(false);setChanging(false);}
 };
 /** Puts the files back as they were and leaves the game alone from then on. */
 const revertLanguage=async()=>{
   setBusy(true);setChanging(true);setError("");setMessage("");setAbout("language");
   try {
     const saved=await digitalProcessManager.saveGameOptions(game,{language:"keep"});
     if(saved.error) throw new Error(saved.error);
     if(saved.options) setOptions(saved.options);
     await digitalProcessManager.keepLanguage(game);
     setMessage(c.langReverted);
   }catch(error){setError(c.langFailed+" "+(error instanceof Error?error.message:String(error)));}finally{setBusy(false);setChanging(false);}
 };
 const feedback=<>
  {changing?<p className="ga-status" role="status">{c.langWorking}</p>:null}
  {message?<p className="ga-status is-ok" role="status">{message}</p>:null}{error?<p className="ga-settings-error" role="alert">{error}</p>:null}
 </>;
 const locked=disabled||loading||busy;
 const keep=options.language==="keep";
 // The fix is re-applied unless the options switched it off, or the profile declares an archive and switched it off.
 const decompress=options.backupEnabled!==false&&(automation.decompressFile?automation.decompressEachRun:true);
 const setDecompress=(on:boolean)=>{setOptions({...options,backupEnabled:on});setAutomation({...automation,decompressEachRun:on});};
 // Either switch runs the game as administrator (the options' and the profile's): the one box shows and sets both.
 const admin=options.administrator||(!folderLink&&automation.runAsAdmin);
 const setAdmin=(on:boolean)=>{setOptions({...options,administrator:on});setAutomation({...automation,runAsAdmin:on});};
 const launchFields=<>
  <label className="ga-path-control"><span>{c.exe}</span><select value={options.executable} disabled={locked} onChange={event=>setOptions({...options,executable:event.target.value})}><option value="">{c.automatic}</option>{options.executable&&!executables.includes(options.executable)?<option value={options.executable}>{options.executable}</option>:null}{executables.map(executable=><option key={executable} value={executable}>{executable}</option>)}</select></label>
  <label className="ga-path-control"><span>{c.args}</span><input value={options.arguments} disabled={locked} onChange={event=>setOptions({...options,arguments:event.target.value})} placeholder='-windowed'/></label>
  <div className="ga-group"><label className="ga-style-toggle"><input type="checkbox" tabIndex={-1} checked={admin} disabled={locked} onChange={event=>setAdmin(event.target.checked)}/>{c.admin}</label><p className="ga-hint">{c.adminHint}</p></div>
 </>;
 const cardFields=<div className="ga-stack">
  <label className="ga-path-control"><span>{c.cardName}</span><input value={card.name??""} disabled={locked} placeholder={game.name} onChange={event=>setCard({...card,name:event.target.value})}/></label>
  <p className="ga-hint">{c.cardNameHint}</p>
  <div className="ga-group"><span className="ga-label">{c.cardCover}</span>
   <div className="ga-actions"><GaButton disabled={locked} onClick={()=>setPictures(true)}>{c.cardCoverPick}</GaButton></div>
   <p className="ga-hint">{c.cardCoverHint}</p></div>
  {/* The overlay saves each picture at once; the rest of the card keeps what is being edited here. */}
  {pictures?<GameImagesOverlay game={game} onClose={()=>setPictures(false)} onChange={saved=>setCard(current=>({...current,cover:saved.cover,hex:saved.hex,header:saved.header,banner:saved.banner,frame:saved.frame}))}/>:null}
  <GameGenresField card={card} store={storeGenres(game)} disabled={locked} onChange={setCard}/>
  <div className="ga-group"><label className="ga-style-toggle"><input type="checkbox" tabIndex={-1} checked={!card.hidden} disabled={locked} onChange={event=>setCard({...card,hidden:!event.target.checked})}/>{c.cardVisible}</label><p className="ga-hint">{c.cardVisibleHint}</p></div>
 </div>;
 // Personalizing the card is PLUS: in BASE the section is listed with its padlock and does not open (§4.48).
 const cardTab={id:"card",label:c.cardTab,icon:<Wand2 aria-hidden="true"/>,locked:!plus,lockReason:c.cardPlus,content:cardFields};
 /*
  * Language (Seba, 2026-11-19): no list to pick from. A game's settings file is put in Spanish **only when the player
  * asks, one game at a time**, and it is undone from here too (the original of every file changed is kept next to it).
  * It is not done to every game any more: forcing a language a game does not ship keeps it from opening. When Steam
  * does not list Spanish among the game's languages, it is not even offered.
  */
 const languageFields=<div className="ga-stack">
  <p className="ga-hint">{c.langLead}</p>
  <div className="ga-actions">
   <GaButton variant="primary" disabled={locked} title={c.langSetTip} onClick={()=>void setSpanish()}>{c.langSet}</GaButton>
   <GaButton disabled={locked} title={c.langRevertTip} onClick={()=>void revertLanguage()}>{c.langRevert}</GaButton>
  </div>
  {about==="language"?feedback:null}
 </div>;
 const launchStack=<div className="ga-stack">
  {launchFields}
  <div className="ga-group"><label className="ga-style-toggle"><input type="checkbox" tabIndex={-1} checked={decompress} disabled={locked} onChange={event=>setDecompress(event.target.checked)}/>{c.decompress}</label><p className="ga-hint">{c.decompressHint}</p></div>
 </div>;
 const folderStack=<div className="ga-stack">{launchFields}<p className="ga-hint">{c.linkedHint}</p></div>;
 const commandStack=linked?<div className="ga-stack">
  <div className="ga-path-control"><label htmlFor="game-command">{c.command}</label>
   <textarea id="game-command" rows={4} value={linked.command} disabled={locked} spellCheck={false} placeholder={linked.usual} aria-describedby="game-command-help" onChange={event=>setLinked({...linked,command:event.target.value})}/></div>
  {/* The help is always there, folded in three steps (sign out, sign in, run): one opens at a time, so the dialog grows by one. */}
  <div id="game-command-help" className="ga-command-help ga-stack"><p className="ga-hint">{c.helpIntro}</p>
   <div className="ga-command-steps">{c.help.map(section=><details key={section.title} className="ga-command-step ga-disclosure"><summary>{section.title}</summary>
    <dl>{section.lines.map(([form,why])=><div key={form}><dt><code>{form}</code></dt><dd>{why}</dd></div>)}</dl></details>)}</div>
   <p className="ga-hint">{c.helpNote}</p></div>
  {linked.usual?<p className="ga-hint">{c.commandHint} <code>{linked.usual}</code></p>:null}
  {linked.command?<GaButton disabled={locked} onClick={()=>setLinked({...linked,command:""})}>{c.commandReset}</GaButton>:null}
 </div>:null;
 /* The same groups in the dialog (as tabs) and in the Manager's detail (one under the other, GUI_DESIGN §4.49):
    language and launch, which BASE includes, and then personalization, which is PLUS. A game whose files Game Access
    does not run (owned in Steam, a download not finished, one in the deep freeze) has the card alone. */
 const tabs=cardOnly?[cardTab]
  :folderLink?[{id:"launch",label:c.tabLaunch,icon:<Play aria-hidden="true"/>,content:folderStack},cardTab]
  :linked?[{id:"launch",label:c.tabLaunch,icon:<Play aria-hidden="true"/>,content:commandStack},cardTab]
  :[{id:"language",label:c.tabLanguage,icon:<Languages aria-hidden="true"/>,content:languageFields},{id:"launch",label:c.tabLaunch,icon:<Play aria-hidden="true"/>,content:launchStack},cardTab];
 const title=cardOnly?c.cardTitle:linked||folderLink?c.linkedTitle:c.title;
 // In a panel the same groups are drawn as a properties editor (Seba, 2026-12-09): one row per property and small
 // buttons, with the card closed until it is asked for.
 if(layout==="panel"){
  const launchRows=<>
   <GaSettingRow label={c.exe} htmlFor="ga-game-exe"><select id="ga-game-exe" className="ga-settings-select" value={options.executable} disabled={locked} onChange={event=>setOptions({...options,executable:event.target.value})}>
    <option value="">{c.automatic}</option>{[...new Set([options.executable,...executables])].filter(Boolean).map(executable=><option key={executable} value={executable}>{executable}</option>)}</select></GaSettingRow>
   <GaSettingRow label={c.args} htmlFor="ga-game-args"><input id="ga-game-args" type="text" value={options.arguments} disabled={locked} onChange={event=>setOptions({...options,arguments:event.target.value})} placeholder="-windowed"/></GaSettingRow>
   <GaSettingRow label={c.admin} htmlFor="ga-game-admin" hint={c.adminHint}><input id="ga-game-admin" type="checkbox" tabIndex={-1} checked={admin} disabled={locked} onChange={event=>setAdmin(event.target.checked)}/></GaSettingRow>
  </>;
  const panels:Record<string,JSX.Element|null>={
   language:<>
    <p className="ga-hint">{c.langLead}</p>
    <div className="ga-actions">
     <GaButton variant="primary" disabled={locked} title={c.langSetTip} onClick={()=>void setSpanish()}>{c.langSet}</GaButton>
     <GaButton disabled={locked} title={c.langRevertTip} onClick={()=>void revertLanguage()}>{c.langRevert}</GaButton>
    </div>
    {about==="language"?feedback:null}
   </>,
   launch:linked?commandStack:folderLink?<>{launchRows}<p className="ga-hint">{c.linkedHint}</p></>
    :<>{launchRows}<GaSettingRow label={c.decompress} htmlFor="ga-game-decompress" hint={c.decompressHint}><input id="ga-game-decompress" type="checkbox" tabIndex={-1} checked={decompress} disabled={locked} onChange={event=>setDecompress(event.target.checked)}/></GaSettingRow></>,
   card:<>
    <GaSettingRow label={c.cardName} htmlFor="ga-game-card-name"><input id="ga-game-card-name" type="text" value={card.name??""} disabled={locked} placeholder={game.name} onChange={event=>setCard({...card,name:event.target.value})}/></GaSettingRow>
    <GaSettingRow label={c.cardCover}><GaButton disabled={locked} title={c.cardCoverHint} onClick={()=>setPictures(true)}>{c.cardCoverPick}</GaButton></GaSettingRow>
    <GameGenresField card={card} store={storeGenres(game)} disabled={locked} onChange={setCard}/>
    <GaSettingRow label={c.cardVisible} htmlFor="ga-game-visible" hint={c.cardVisibleHint}><input id="ga-game-visible" type="checkbox" tabIndex={-1} checked={!card.hidden} disabled={locked} onChange={event=>setCard({...card,hidden:!event.target.checked})}/></GaSettingRow>
    {pictures?<GameImagesOverlay game={game} onClose={()=>setPictures(false)} onChange={saved=>setCard(current=>({...current,cover:saved.cover,hex:saved.hex,header:saved.header,banner:saved.banner,frame:saved.frame}))}/>:null}
   </>,
  };
  return <div className="lm-props" role="group" aria-label={title}>
   {loading?<p className="ga-status" role="status">{c.loading}</p>:null}
   <GaSettingsTable><GaAccordion label={title} items={[...tabs.map(tab=>({id:tab.id,label:tab.label,locked:"locked" in tab&&tab.locked===true,lockReason:"lockReason" in tab?String(tab.lockReason):undefined,content:panels[tab.id]})),...extra]}/></GaSettingsTable>
   {about==="save"?feedback:null}
   <div className="ga-actions"><GaButton variant="primary" disabled={locked} onClick={()=>void save()}>{c.save}</GaButton></div>
  </div>;
 }
 return <div className="ga-settings-backdrop" onPointerDown={event=>event.stopPropagation()} onClick={event=>{if(event.target===event.currentTarget&&!busy)onClose();}}>
  <section ref={ref} className="ga-settings-panel ga-game-config" role="dialog" aria-modal="true" aria-labelledby="game-config-title">
   <header><div><span className="eyebrow">{game.name}</span><h2 id="game-config-title">{title}</h2></div><GaClose label={c.close} onClick={onClose} disabled={busy} data-dialog-initial /></header>
   <div className="ga-settings-content">
    {loading?<p className="ga-status" role="status">{c.loading}</p>:null}
    {cardOnly?cardTab.content:<GaTabs label={title} initial={openOnCard?"card":undefined} tabs={tabs}/>}
    {about==="save"||cardOnly?feedback:null}
   </div>
   <footer><button type="button" disabled={locked} onClick={()=>void save()}>{c.save}</button></footer>
  </section>
 </div>;
}
