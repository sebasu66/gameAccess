import { GaButton } from "./components/ga/Buttons";
import { GaSettingRow } from "./components/ga/SettingsTable";
import { useEffect, useState } from "react";
import { useI18n } from "./i18n";
import { localizeLauncherText } from "./launcherText";
import { digitalProcessManager, type DigitalStorageSettings as StorageSettings, type RelocationPlan } from "./catalog/DigitalProcessManager";
import LibraryRelocation from "./LibraryRelocation";
import { digitalDownloadService } from "./catalog/DigitalDownloadService";
import { clearGameLibrary } from "./libraryActions";
import { useLibraryBusy, useLibraryGames } from "./libraryMembership";
import AppDialog from "./AppDialog";
import { Button } from "./components/ui/button";
import { Checkbox } from "./components/ui/checkbox";
import { Input } from "./components/ui/input";
import { setWantsDesktopShortcuts, wantsDesktopShortcuts } from "./shortcutIcons";
import { checkAntivirus } from "./AntivirusDialog";
import { ANTIVIRUS_CHECK_EVENT, ANTIVIRUS_SOLVED_EVENT, openAntivirusDialog, requestAntivirusCheck } from "./antivirusExclusion";
const copy = {
 es:{title:"Descargas y juegos",deleteSources:"Borrar archivos de descarga al terminar",deleteHint:"Elimina los comprimidos e instaladores ya usados. Se conserva el archivo de fix declarado.",games:"Carpeta de juegos",temporary:"Descargas temporales",hint:"Hay una sola carpeta de juegos: al cambiarla, los juegos que ya tenés se pueden mover a la nueva.",save:"Guardar rutas",saved:"Rutas guardadas.",library:"Biblioteca",clear:"Vaciar biblioteca",confirm:"¿Vaciar toda la biblioteca?",warning:"Se quitarán todos los juegos de tu biblioteca y se desinstalarán sus archivos locales. Esta acción no se puede deshacer.",cancel:"Volver",blocked:"Detén las descargas antes de cambiar rutas o vaciar la biblioteca.",done:"Biblioteca vaciada.",unavailable:"Las rutas se configuran en el cliente de escritorio.",count:"Juegos en la biblioteca",autoFreeze:"Comprimir los juegos que no uso",desktopLink:"Crear un acceso directo en el escritorio",desktopLinkHint:"Al instalar un juego, deja en el escritorio un acceso que lo abre con Game Access.",reserve:"Espacio que cada disco deja libre",reserveHint:"Game Access no pone un juego en un disco si después le quedaría menos libre que esto: el menor de los dos valores. Un disco que ya tiene menos no recibe juegos nuevos.",reservePercent:"% del disco",reserveGb:"GB",reserveOr:"o",reserveSmaller:"lo que sea menor",autoFreezeHint:"Un juego que hace tiempo no abrís se comprime con la compresión de Windows y se sigue jugando igual. Nunca toca juegos vinculados."},
 en:{title:"Downloads and games",deleteSources:"Delete download files when finished",deleteHint:"Removes archives and installers already used. The declared fix archive is kept.",games:"Game folder",temporary:"Temporary downloads",hint:"There is one games folder: when it changes, the games you already have can move to the new one.",save:"Save paths",saved:"Paths saved.",library:"Library",clear:"Clear library",confirm:"Clear the entire library?",warning:"All games will be removed from your library and their local files uninstalled. This cannot be undone.",cancel:"Back",blocked:"Stop downloads before changing paths or clearing the library.",done:"Library cleared.",unavailable:"Paths are configured in the desktop client.",count:"Games in library",autoFreeze:"Compress the games I do not play",desktopLink:"Create a desktop shortcut",desktopLinkHint:"When a game is installed, leaves a shortcut on the desktop that opens it with Game Access.",reserve:"Room each disk keeps free",reserveHint:"Game Access does not put a game on a disk if less than this would be left free: the smaller of the two values. A disk that already has less takes no new games.",reservePercent:"% of the disk",reserveGb:"GB",reserveOr:"or",reserveSmaller:"whichever is smaller",autoFreezeHint:"A game you have not played for a while is compressed with Windows compression and still plays the same. Linked games are never touched."},
};
export default function DigitalStorageSettings(){
 const {locale,t}=useI18n();const c=copy[locale];
 // Whether the antivirus leaves the direct-download folders alone (null: not known yet).
 const [antivirusOk,setAntivirusOk]=useState<boolean|null>(null);
 const [settings,setSettings]=useState<StorageSettings|null>(null);
 const [pending,setPending]=useState(false);const [message,setMessage]=useState("");const [error,setError]=useState("");
 const [confirm,setConfirm]=useState(false);
 const [desktopLink,setDesktopLink]=useState(wantsDesktopShortcuts);
 // A long games folder, or one with accents or symbols, can keep games from running (the launcher says why).
 const [rootWarning,setRootWarning]=useState("");
 // Games outside the games folder (it just changed, or old folders were still listed): move them or link them.
 const [relocation,setRelocation]=useState<RelocationPlan|null>(null);
 const planRelocation=async(target:string)=>{const plan=(await digitalProcessManager.relocatePlan(target).catch(()=>undefined))?.plan;setRelocation(plan?.games.length?plan:null);};
 const [active,setActive]=useState(()=>digitalDownloadService.hasActiveDownloads());
 const members=useLibraryGames();const libraryBusy=useLibraryBusy();
 const native=typeof window!=="undefined"&&"__TAURI_INTERNALS__" in window;
 useEffect(()=>digitalDownloadService.onGlobalUpdate(()=>setActive(digitalDownloadService.hasActiveDownloads())),[]);
 useEffect(()=>{if(!native)return;let live=true;const read=()=>void checkAntivirus().then(found=>{if(live)setAntivirusOk(!found);}).catch(()=>undefined);read();
   // Read again when the folders change or the dialog has just added the exclusion.
   for(const name of [ANTIVIRUS_CHECK_EVENT,ANTIVIRUS_SOLVED_EVENT])window.addEventListener(name,read);
   return()=>{live=false;for(const name of [ANTIVIRUS_CHECK_EVENT,ANTIVIRUS_SOLVED_EVENT])window.removeEventListener(name,read);};},[native]);
 useEffect(()=>{if(!native)return;let live=true;void digitalProcessManager.settings().then(result=>{if(live){setSettings(result.settings??null);setRootWarning(localizeLauncherText(result.games_root_warning??""));if(result.settings?.previous_roots.length)void planRelocation(result.settings.games_root);}}).catch(error=>{if(live)setError(String(error));});return()=>{live=false;};},[native]);
 const save=async()=>{if(!settings)return;setPending(true);setError("");setMessage("");
   try{if(digitalDownloadService.hasActiveDownloads())throw new Error(c.blocked);const result=await digitalProcessManager.saveSettings(settings);setSettings(result.settings??settings);setRootWarning(localizeLauncherText(result.games_root_warning??""));setMessage(c.saved);await planRelocation((result.settings??settings).games_root);requestAntivirusCheck();}
   catch(error){setError(String(error));}finally{setPending(false);}
 };
 // Saved at once (it changes no folder, so it does not wait for "Save paths").
 const saveAutoFreeze=async(value:boolean)=>{if(!settings)return;setError("");
   try{const result=await digitalProcessManager.saveSettings({...settings,auto_freeze:value});setSettings(result.settings??{...settings,auto_freeze:value});}
   catch(error){setError(String(error));}
 };
 // The reserve of each disk (storage.keep_free): saved when a value is left, like the freeze switch.
 const saveReserve=async(next:{percent:number;gb:number})=>{if(!settings)return;setError("");
   try{const result=await digitalProcessManager.saveSettings({...settings,free_reserve:next});setSettings(result.settings??{...settings,free_reserve:next});}
   catch(error){setError(String(error));}
 };
 const reserve=settings?.free_reserve??{percent:5,gb:30};
 const clear=async()=>{setPending(true);setError("");setMessage("");
   try{await clearGameLibrary();setMessage(c.done);}catch(error){setError(String(error));}finally{setPending(false);setConfirm(false);}
 };
 const locked=pending||active||libraryBusy;
 const field=(id:string,label:string,value:string,onChange:(value:string)=>void)=><GaSettingRow label={label} htmlFor={id}><Input id={id} disabled={locked||!settings} value={value} onChange={event=>onChange(event.target.value)}/></GaSettingRow>;
 return <section className="ga-storage-settings">
  {native?<>
   {field("ga-games-root",c.games,settings?.games_root??"",value=>settings&&setSettings({...settings,games_root:value}))}
   {rootWarning?<p role="status" className="ga-status is-warn">{rootWarning}</p>:null}
   {relocation?<LibraryRelocation plan={relocation} onDone={done=>{setRelocation(null);if(done)setMessage(done);void digitalProcessManager.settings().then(result=>setSettings(result.settings??null));}}/>:null}
   {field("ga-temp-root",c.temporary,settings?.temporary_root??"",value=>settings&&setSettings({...settings,temporary_root:value}))}
   <GaSettingRow label={t("settingsFolders")} hint={c.hint}><GaButton variant="primary" disabled={locked||!settings} onClick={()=>void save()}>{c.save}</GaButton></GaSettingRow>
   <GaSettingRow label={c.deleteSources} htmlFor="ga-delete-sources" hint={c.deleteHint}>
    <Checkbox id="ga-delete-sources" disabled={locked||!settings} checked={settings?.delete_download_sources??true} onCheckedChange={value=>settings&&setSettings({...settings,delete_download_sources:value===true})}/>
   </GaSettingRow>
   <GaSettingRow label={c.autoFreeze} htmlFor="ga-auto-freeze" hint={c.autoFreezeHint}>
    <Checkbox id="ga-auto-freeze" disabled={pending||!settings} checked={settings?.auto_freeze??false} onCheckedChange={value=>void saveAutoFreeze(value===true)}/>
   </GaSettingRow>
   <GaSettingRow label={c.desktopLink} htmlFor="ga-desktop-link" hint={c.desktopLinkHint}>
    <Checkbox id="ga-desktop-link" checked={desktopLink} onCheckedChange={value=>{setDesktopLink(value===true);setWantsDesktopShortcuts(value===true);}}/>
   </GaSettingRow>
   <GaSettingRow label={c.reserve} hint={c.reserveHint}>
    <Input type="number" min={0} max={50} step={1} className="w-20" aria-label={c.reservePercent} disabled={pending||!settings} key={`p${reserve.percent}`} defaultValue={reserve.percent} onBlur={event=>{const value=Number(event.target.value);if(Number.isFinite(value)&&value!==reserve.percent)void saveReserve({...reserve,percent:Math.min(50,Math.max(0,value))});}}/>
    <span>{c.reservePercent}</span><span>{c.reserveOr}</span>
    <Input type="number" min={0} max={2000} step={1} className="w-24" aria-label={c.reserveGb} disabled={pending||!settings} key={`g${reserve.gb}`} defaultValue={reserve.gb} onBlur={event=>{const value=Number(event.target.value);if(Number.isFinite(value)&&value!==reserve.gb)void saveReserve({...reserve,gb:Math.min(2000,Math.max(0,value))});}}/>
    <span>{c.reserveGb}, {c.reserveSmaller}</span>
   </GaSettingRow>
   {antivirusOk!==null?<GaSettingRow label={t("avSettingsTitle")} hint={<span role="status" className={`ga-status ${antivirusOk?"is-ok":"is-warn"}`}>{antivirusOk?t("avSettingsOk"):t("avSettingsMissing")}</span>}>
    {antivirusOk?null:<GaButton onClick={openAntivirusDialog}>{t("avSettingsCheck")}</GaButton>}
   </GaSettingRow>:null}
  </>:<GaSettingRow label={c.title} hint={c.unavailable}/>}
  <GaSettingRow label={c.library} hint={`${c.count}: ${members.length}`}><Button variant="destructive" disabled={locked||!members.length} onClick={()=>setConfirm(true)}>{c.clear}</Button></GaSettingRow>
  {active?<p role="status" className="ga-hint">{c.blocked}</p>:null}{message?<p role="status" className="ga-status is-ok">{message}</p>:null}{error?<p className="ga-settings-error" role="alert">{error}</p>:null}
  {confirm?<AppDialog title={c.confirm} message={c.warning} tone="warning" onClose={()=>{if(!pending)setConfirm(false);}} onConfirm={()=>void clear()} confirmLabel={c.clear} cancelLabel={c.cancel} confirmDisabled={locked} cancelDisabled={pending}/>:null}
 </section>;
}
