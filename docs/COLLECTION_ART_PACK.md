# Pack de imágenes de colecciones (por estilo de juego)

Imágenes que vienen con la app para armar el diseño de una colección (banner, columnas, emblema) cuando el jugador no
tiene las suyas. Se generan afuera (ComfyUI con MOSS Turbo dio buen resultado, 2026-12-08) y se guardan en
`apps/desktop/biblioteca-imagenes/<estilo>/`, igual que el set `carreras`.

## Cómo se genera (2026-12-08)

La lista vigente de estilos y prompts es `tools/collection-art/build_prompts.py` (escribe `prompts.json` y
`biblioteca-imagenes/catalogo.json`). Con el motor de ComfyUI encendido:

```
python tools/collection-art/generate.py              # lo que falte
python tools/collection-art/generate.py rpg --piezas heroe --rehacer
python tools/collection-art/sheet.py hoja.png rpg    # para revisar
```

Modelo MOSS Turbo (4 pasos); el recorte lo hace BiRefNet dentro de ComfyUI. Originales en `C:/DEV/ComfyGenerations/colecciones/`.

**14 estilos:** rpg, scifi, terror, shooter, tactico, moba, supervivencia, carreras, deportes, plataformas, arcade,
estrategia, retro, anime. **9 piezas:** `personajes/heroe`, `heroe-2`, `antagonista`, `antagonista-2`; `fondos/banner`,
`columna`, `grilla`; `iconos/emblema`; `varios/titulo`.

Lo aprendido:
- En personajes, la referencia a un juego conocido ayuda mucho, pero puede copiar a sus protagonistas: revisar.
- En fondos y títulos **no** nombrar el juego: MOSS escribe su nombre en la imagen.
- Los títulos son imágenes en español (salvo RPG, SCI-FI, MOBA, ARCADE): no cambian con el idioma de la app.

Lo que sigue es la propuesta inicial (10 estilos × 5 piezas), que queda como referencia.

## Receta que funcionó

Prompt corto: **pieza + personaje + pose + "isolated on white background" + un juego de referencia**. La referencia a un
juego conocido pesa más que cualquier lista de palabras de calidad. Ejemplo que salió bien:

> Full body digital paint of an RPG game paladin character facing right, side view, attack position, shouting,
> dramatic fury gesture, epic, isolated on white background, Elden ring

## Piezas por estilo

| Archivo | Medida al generar | Notas |
|---|---|---|
| `personajes/heroe.webp` | vertical, 832×1216 | cuerpo entero, **mirando a la derecha**, fondo blanco; se recorta |
| `personajes/antagonista.webp` | vertical, 832×1216 | cuerpo entero, **también mirando a la derecha** (la columna derecha la espeja y queda enfrentado al héroe), fondo blanco; se recorta |
| `fondos/banner.webp` | muy ancha, 1536×512 o la más ancha disponible | paisaje o escena sin personajes al frente, sin texto |
| `fondos/grilla.webp` | 1344×768 | fondo tenue y oscuro, poco detalle (va detrás de las portadas) |
| `iconos/emblema.webp` | 1024×1024 | emblema **sin texto** (el título va como capa de texto), fondo blanco; se recorta |

Después de generar: recortar el fondo de héroe, antagonista y emblema (Lucida), pasar todo a WebP y dejar cada archivo
en ~200–500 KB.

## Prompts

Las tres piezas de personaje/emblema terminan en `, isolated on white background, <referencia>`; las de fondo, en
`, no characters, no text, <referencia>`.

### rpg — RPG / fantasía medieval (ref.: Elden Ring, Baldur's Gate 3)
- heroe: Full body digital paint of an RPG game old battle mage with long white beard, facing right, side view, casting a fireball, shouting, dramatic gesture, epic, isolated on white background, Elden ring
- antagonista: Full body digital paint of an RPG game horned demon lord boss, facing right, side view, lunging to attack with huge claws, roaring, epic, isolated on white background, Elden ring
- banner: Epic wide panoramic digital paint of a dark fantasy kingdom, castle on a cliff, misty valley, sunset sky, no characters, no text, Elden ring
- grilla: Dark moody digital paint of an ancient stone dungeon wall with faint torchlight, low detail, no characters, no text, Baldur's Gate 3
- emblema: Ornate heraldic shield emblem with crossed swords and a dragon, gold and silver metal, no text, isolated on white background, Elden ring

### scifi — Ciencia ficción (ref.: Mass Effect, Halo)
- heroe: Full body digital paint of a sci-fi space marine in power armor with glowing visor, facing right, side view, firing a plasma rifle, epic action pose, isolated on white background, Mass Effect
- antagonista: Full body digital paint of a giant alien warrior with biomechanical armor, facing right, side view, charging to attack, roaring, isolated on white background, Halo
- banner: Epic wide panoramic digital paint of a futuristic city on an alien planet, giant ringed planet in the sky, spaceships, no characters, no text, Mass Effect
- grilla: Dark digital paint of a spaceship corridor with faint blue lights, low detail, no characters, no text, Dead Space
- emblema: Futuristic military insignia emblem, metallic chevrons and wings, glowing blue core, no text, isolated on white background, Halo

### terror — Terror (ref.: Resident Evil, Silent Hill)
- heroe: Full body digital paint of a survivor holding a flashlight and a pistol, facing right, side view, tense aiming pose, isolated on white background, Resident Evil
- antagonista: Full body digital paint of a grotesque zombie monster, facing right, side view, lunging with arms forward, screaming, isolated on white background, Resident Evil
- banner: Wide panoramic digital paint of an abandoned foggy town at night, broken street lights, no characters, no text, Silent Hill
- grilla: Dark digital paint of a dirty hospital wall with stains, low detail, no characters, no text, Silent Hill
- emblema: Creepy biohazard emblem with cracked metal and dripping blood, no text, isolated on white background, Resident Evil

### shooter — Shooter militar (ref.: Call of Duty, Battlefield)
- heroe: Full body digital paint of a modern special forces soldier with tactical gear, facing right, side view, running and aiming an assault rifle, isolated on white background, Call of Duty
- antagonista: Full body digital paint of an armored heavy enemy soldier with gas mask and minigun, facing right, side view, firing, isolated on white background, Battlefield
- banner: Epic wide panoramic digital paint of a war-torn city battlefield, helicopters, smoke, explosions, no characters, no text, Battlefield
- grilla: Dark digital paint of a sandbag and concrete bunker wall, low detail, no characters, no text, Call of Duty
- emblema: Military squad emblem with skull, crossed rifles and laurel, metal, no text, isolated on white background, Call of Duty

### carreras — Carreras (ya existe; completar si hace falta) (ref.: Forza Horizon, Gran Turismo)
- heroe: Full body digital paint of a racing driver in suit and helmet holding a trophy, facing right, side view, celebrating, isolated on white background, Gran Turismo
- antagonista: Sleek black sports car with neon lights, facing right, side view, speeding, isolated on white background, Need for Speed
- banner: Epic wide panoramic digital paint of a race track at sunset with motion blur, no characters, no text, Forza Horizon
- grilla: Dark digital paint of carbon fiber texture with faint red lights, low detail, no text, Forza Motorsport
- emblema: Racing emblem with checkered flag, wings and steering wheel, chrome, no text, isolated on white background, Gran Turismo

### deportes — Deportes (ref.: EA Sports FC, NBA 2K)
- heroe: Full body digital paint of a soccer player kicking a ball, facing right, side view, dynamic action, isolated on white background, EA Sports FC
- antagonista: Full body digital paint of a basketball player jumping to dunk, facing right, side view, isolated on white background, NBA 2K
- banner: Epic wide panoramic digital paint of a packed stadium at night with floodlights, no characters, no text, EA Sports FC
- grilla: Dark digital paint of stadium grass texture with faint lines, low detail, no text, EA Sports FC
- emblema: Sports championship emblem with a ball, star and laurel, gold, no text, isolated on white background, EA Sports FC

### plataformas — Plataformas / cartoon (ref.: Rayman Legends, Crash Bandicoot)
- heroe: Full body cartoon digital paint of a cute adventurous hero, facing right, side view, jumping happily, vibrant colors, isolated on white background, Rayman Legends
- antagonista: Full body cartoon digital paint of a funny evil mad scientist villain, facing right, side view, laughing with raised fists, isolated on white background, Crash Bandicoot
- banner: Wide panoramic cartoon digital paint of a colorful jungle world with floating platforms, no characters, no text, Rayman Legends
- grilla: Soft cartoon digital paint of a dark blue sky with faint stars, low detail, no characters, no text, Super Mario Galaxy
- emblema: Cartoon emblem with a golden star and wings, glossy, no text, isolated on white background, Super Mario

### estrategia — Estrategia (ref.: Age of Empires, StarCraft)
- heroe: Full body digital paint of a medieval king commander with banner and sword, facing right, side view, pointing forward commanding troops, isolated on white background, Age of Empires
- antagonista: Full body digital paint of a towering alien overlord, facing right, side view, menacing gesture, isolated on white background, StarCraft
- banner: Epic wide panoramic digital paint of a medieval battlefield seen from above with armies and castles, no text, Age of Empires
- grilla: Dark digital paint of an old parchment war map, low detail, no text, Total War
- emblema: Strategy emblem with crown, crossed swords and castle tower, bronze, no text, isolated on white background, Age of Empires

### retro — Pixel art / retro (ref.: Dead Cells, Celeste)
- heroe: Full body pixel art hero swordsman, facing right, side view, attack pose, 32-bit style, isolated on white background, Dead Cells
- antagonista: Full body pixel art giant monster boss, facing right, side view, attacking, 32-bit style, isolated on white background, Dead Cells
- banner: Wide panoramic pixel art landscape with mountains and sunset, parallax layers, no characters, no text, Celeste
- grilla: Dark pixel art night sky with faint stars, low detail, no characters, no text, Celeste
- emblema: Pixel art emblem with a sword and a heart, 32-bit style, no text, isolated on white background, Shovel Knight

### anime — Anime (ref.: Genshin Impact, Final Fantasy)
- heroe: Full body anime digital paint of a young swordswoman with flowing hair, facing right, side view, slashing attack pose, isolated on white background, Genshin Impact
- antagonista: Full body anime digital paint of a dark armored knight villain with a huge sword, facing right, side view, attacking, isolated on white background, Final Fantasy
- banner: Wide panoramic anime digital paint of a fantasy sky island world with floating castles, no characters, no text, Genshin Impact
- grilla: Soft dark anime digital paint of a night sky with cherry blossom petals, low detail, no characters, no text, Genshin Impact
- emblema: Anime fantasy emblem with crystal, wings and stars, glowing, no text, isolated on white background, Final Fantasy
