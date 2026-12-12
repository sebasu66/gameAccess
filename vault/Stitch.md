# Stitch — cómo usarlo para GameAccess

Google Stitch (Google Labs) genera pantallas de interfaz a partir de texto o de una imagen, sobre un lienzo
infinito, y exporta código (HTML/CSS, React/TypeScript), a Figma y a algunos destinos de desarrollo. Es rápido y no
es muy inteligente: hay que darle el contexto entero en cada sesión, porque no conoce el proyecto.

## 1 · Para qué sirve acá, y para qué no

**Sí — el registro utilitario.** Configuración (4 secciones × hasta 5 fichas), Manager de juegos (inventario,
cuentas, espacio, congelado), Descargas, formularios, tablas, asistentes. Son muchas pantallas densas y
convencionales, y explorar su distribución a mano es lento. Ahí Stitch gana tiempo real.

**No — el registro expresivo.** Las etapas con arte, el desvanecido, las placas grandes: Stitch produce diseño
convencional y bien educado, que es justo lo contrario de lo que se busca ahí.

**No — las transiciones.** Stitch genera **pantallas quietas**. No hay tiempo, ni curva, ni escalonado. La prueba de
transiciones va en el preview del marco Escena con GSAP, que es el motor que después queda.

## 2 · Qué se puede tomar de su salida y qué no

No hay ninguna regla contra el marcado a medida: el nivel específico existe para escribir la estructura y la
distribución que la pantalla necesite. Lo que `AGENTS.md` («Plantillas de diseño — los tres niveles») acota son
**los valores de estilo en la capa de la pantalla**: «ni colores, ni fuentes, ni radios, ni márgenes, ni altos de
control escritos a mano», y si falta una variable se agrega a `base.css` o al sabor. Sumado a que una vista nunca
elige un color ni una fuente —lee un rol— y a que una pieza que ya existe en `components/ga` se usa tal cual.

El CSS que exporta Stitch viene lleno justo de esos cinco ítems, así que **ese CSS no se pega**. Su HTML, en cambio,
es estructura y se puede leer y aprovechar. Lo que se rehace es de dónde sale cada valor: componentes de
`components/ga`, roles del sabor, y un CSS de pantalla que sólo reparte el espacio. Si al traducir hace falta una
medida nueva, va como variable a su capa, no suelta en la pantalla.

## 3 · Preámbulo para pegar al empezar cada sesión de Stitch

En inglés, que es donde responde mejor. Pegarlo antes del primer pedido.

```
You are designing screens for GameAccess, a Windows desktop app (Tauri + React) that finds,
downloads, installs and launches PC games. The user is at a desk, with a mouse and a large
screen — this is NOT a mobile app and NOT a web page. Design for 1280×800 and up.

VISUAL SYSTEM — follow it exactly, do not invent a style:
- Dark app. Near-black background (#141414 area), content sits on dark translucent glass
  panels with a subtle gradient border. Never a light/white background.
- Four areas of the app, each with its own gradient, used only as an accent (a header wash,
  an active marker, a thin rule) — never as a full background behind text:
    Catalog  #fdda60 -> #ff864b      Library  #ff6c51 -> #cd2a9b
    GameAccess #88c1ff -> #00a8c2    Settings #5affd2 -> #a2c31c
- Type: condensed uppercase display for big titles (Bebas Neue / Anton), and a clean
  sans (Outfit) for everything else. Body text 14-15px, labels 12-13px.
- Shapes: panels with ~26px corners, pills/chips with ~10px corners, buttons square-ish.
  Primary action is orange. One single close control per screen, top right.
- Rows of buttons are all the same height. No drop shadows under text.

LAYOUT RULES:
- Navigation is NOT part of your screen. Assume a left column already holds the
  mode/section menu, and design only the content area to its right.
- Content gets a header strip (title + the few facts that matter + search/filters when the
  screen lists things), then the body. Nothing floats loose.
- Dense screens (tables, inventories) favour legibility over decoration: no art behind a
  list, no animated icons, generous row height, clear column headers.

WHAT TO RETURN:
- One screen per request. Flat, static, no hover states or animation.
- Reuse these building blocks by name and keep them consistent across screens:
  Screen (page shell), Sheet (modal/side panel), Accordion, SliceCard (a game card),
  Switch, PadButton (icon button), Wizard (stepped flow), chips, data table.
```

## 4 · Plantilla de pedido

Un pedido por pantalla, con el contenido real a la vista. Stitch inventa datos si no se los das, y los datos
inventados cambian la distribución.

```
Screen: Settings › Appearance › Style.
Purpose: the player picks one of four visual styles for the whole app and, below,
adjusts the Scene look: one gradient per area, the figure of each area (own image,
scale, position) and the font of the big word. Up to three variations can be saved.
Content, exactly:
  - 4 style cards, each a preview image + name + "in use" marker on the active one
  - a gradient picker: 12 ready gradients, or two colours of their own
  - 4 area rows (Catalog, Library, GameAccess, Settings), each with its gradient and figure
  - figure controls: image, scale, horizontal and vertical position
  - a font picker with 6 options
  - save / restore / default for the three variations
Constraint: all of this has to fit without the page scrolling more than one screen.
```

## 5 · Qué hacer con lo que devuelve

1. Mirar **sólo la distribución**. ¿Agrupa mejor que lo que hay hoy? ¿Encuentra un orden que no se nos ocurrió?
2. Si sirve, exportar a imagen o a Figma y guardarla como referencia. El HTML conviene leerlo, no importarlo.
3. Reimplementar con los tres niveles: componentes de `components/ga`, tokens del sabor, y un CSS de pantalla con
   distribución y nada más. Si al hacerlo hace falta un valor nuevo, va como token, no suelto.
4. Lo que Stitch acierte en estructura y falle en estilo es lo normal y está bien: para eso está el paso 3.

## 6 · Límites conocidos

- Piensa en móvil y en web por defecto; hay que repetirle que es escritorio y que la navegación ya existe.
- No conoce los tokens, así que cada salida necesita el paso de traducción. El ahorro está en la distribución, no
  en el código.
- Es inconsistente entre pantallas si no se le recuerda el inventario de componentes en cada pedido.
- No hace transiciones, ni estados, ni nada con tiempo.
