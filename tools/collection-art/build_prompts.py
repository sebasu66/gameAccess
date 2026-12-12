"""Escribe prompts.json: una fila por estilo, con la receta de docs/COLLECTION_ART_PACK.md."""
import json
from pathlib import Path


MOODS = {
    "RPG": "dark medieval fantasy", "Ciencia ficción": "cinematic science fiction", "Terror": "grim survival horror",
    "Shooter": "gritty modern war", "Táctico": "realistic tactical shooter", "MOBA / eSports": "vivid stylized magical fantasy",
    "Supervivencia": "post apocalyptic realistic", "Carreras": "photorealistic motorsport", "Deportes": "photorealistic sports broadcast",
    "Plataformas": "colorful hand painted cartoon", "Arcade": "neon eighties arcade", "Estrategia": "historical oil painting",
    "Retro": "32-bit pixel art", "Anime": "cel shaded anime",
}


def style(name, ref, hero, hero2, foe, foe2, banner, column, grid, emblem, title, lettering):
    figure = "Full body digital paint of {}, facing right, side view, {}, isolated on white background, " + ref
    # Sin el nombre del juego de referencia: en los fondos MOSS lo escribe como título.
    scene = "{}, " + MOODS[name] + " environment concept art, empty scenery, plain image without any writing"
    return {
        "nombre": name,
        "piezas": {
            "heroe": figure.format(*hero),
            "heroe-2": figure.format(*hero2),
            "antagonista": figure.format(*foe),
            "antagonista-2": figure.format(*foe2),
            "banner": scene.format("Epic wide panoramic digital paint of " + banner),
            "columna": scene.format("Tall vertical digital paint of " + column + ", atmospheric background, soft depth"),
            "grilla": scene.format("Dark moody digital paint of " + grid + ", low detail"),
            "emblema": f"{emblem}, pure symbol without any letters or words, isolated on white background",
            "titulo": f'Video game title logo with the single word "{title}" in big {lettering} lettering, only that one word, no subtitle, centered, isolated on white background',
        },
    }


STYLES = {
    "rpg": style("RPG", "Elden Ring",
        ("an RPG game old battle mage with long white beard", "casting a fireball, shouting, epic"),
        ("an RPG game paladin in shining plate armor", "attack position with a greatsword, shouting, dramatic fury"),
        ("an RPG game horned demon lord boss", "lunging to attack with huge claws, roaring"),
        ("a brutal orc warchief with a huge axe", "charging, roaring"),
        "a dark fantasy kingdom, castle on a cliff, misty valley, sunset sky",
        "a ruined gothic tower with torches and drifting embers",
        "an ancient stone dungeon wall with faint torchlight",
        "Ornate heraldic shield emblem with crossed swords and a dragon, gold and silver metal",
        "RPG", "ornate golden medieval fantasy"),
    "scifi": style("Ciencia ficción", "Mass Effect",
        ("a sci-fi space marine in power armor with glowing visor", "firing a plasma rifle, epic action pose"),
        ("a female starship pilot in a sleek exosuit", "drawing an energy pistol, dynamic pose"),
        ("a giant alien warrior with biomechanical armor", "charging to attack, roaring"),
        ("a menacing combat robot with red optics", "aiming an arm cannon"),
        "a futuristic city on an alien planet, giant ringed planet in the sky, spaceships",
        "a towering space station interior with blue neon lights",
        "a spaceship corridor with faint blue lights",
        "Futuristic military insignia emblem, metallic chevrons and wings, glowing blue core",
        "SCI-FI", "chrome futuristic glowing blue"),
    "terror": style("Terror", "Resident Evil",
        ("a survivor holding a flashlight and a pistol", "tense aiming pose"),
        ("a wounded young woman survivor with a fire axe", "defensive stance"),
        ("a grotesque zombie monster", "lunging with arms forward, screaming"),
        ("a tall faceless nightmare creature with long claws", "creeping forward"),
        "an abandoned foggy town at night, broken street lights",
        "a haunted mansion staircase with moonlight and fog",
        "a dirty hospital wall with stains",
        "Creepy biohazard emblem with cracked metal and dripping blood",
        "TERROR", "distressed bloody horror"),
    "shooter": style("Shooter", "Call of Duty",
        ("a modern special forces soldier with tactical gear", "running and aiming an assault rifle"),
        ("a female sniper in a ghillie hood", "kneeling and aiming a sniper rifle"),
        ("an armored heavy enemy soldier with gas mask and minigun", "firing"),
        ("an enemy mercenary with balaclava and shotgun", "advancing aggressively"),
        "a war-torn city battlefield, helicopters, smoke, explosions",
        "a bombed skyscraper with smoke and orange fire glow",
        "a sandbag and concrete bunker wall",
        "Military squad emblem with skull, crossed rifles and laurel, metal",
        "SHOOTER", "heavy stencil military brushed steel, bright"),
    "tactico": style("Táctico", "Counter-Strike 2",
        ("an original counter terrorist operator with helmet and vest", "aiming a carbine, focused"),
        ("an original police tactical officer with a ballistic shield", "advancing with a pistol"),
        ("an original masked insurgent with a rifle", "aiming, aggressive stance"),
        ("an original masked demolition expert holding an explosive device", "sneaking forward"),
        "a sunlit desert town street with sandstone buildings and crates",
        "a narrow sandstone alley with doorways, warm light and dust",
        "a metal warehouse wall with crates in shadow",
        "Crest emblem with crosshair and wolf head, orange and dark steel",
        "TÁCTICO", "sharp angular tactical orange"),
    "moba": style("MOBA / eSports", "League of Legends splash art",
        ("an original arcane champion sorceress with glowing orbs", "casting a spell, dynamic"),
        ("an original champion knight with an enormous hammer", "leaping to strike"),
        ("an original void monster with glowing purple eyes", "attacking with claws"),
        ("an original dark assassin with twin blades", "dashing to strike"),
        "a magical arena with a glowing crystal nexus, jungle and stone towers",
        "an ancient magic tower with a glowing blue crystal",
        "mossy arena stone floor with faint magic runes",
        "Heraldic crest with a big faceted crystal, wings and laurel, gold and teal",
        "MOBA", "epic gold and teal magical"),
    "supervivencia": style("Supervivencia", "post apocalyptic survival game art",
        ("an original bald bearded older survivor in a patched raincoat with backpack and crafted bow", "drawing the bow"),
        ("an original middle aged scavenger woman with grey braids, goggles and poncho, with a hatchet and torch", "cautious walking pose"),
        ("a huge feral mutated bear", "charging, roaring"),
        ("a raider with scrap armor and spiked bat", "swinging to attack"),
        "a post apocalyptic city overgrown by nature, distant mountains",
        "a tall dead pine forest with a campfire glow and mist",
        "weathered wooden planks and rope",
        "Survival emblem with campfire, crossed axes and pine trees, worn metal",
        "SUPERVIVENCIA", "rough weathered wood and rusty metal"),
    "carreras": style("Carreras", "Gran Turismo",
        ("a racing driver in suit and helmet holding a trophy", "celebrating"),
        ("a female racing driver in a red race suit holding her helmet", "confident walking pose"),
        ("a sleek black sports car with neon lights", "speeding"),
        ("a rally car covered in mud", "drifting with dust"),
        "a race track at sunset with motion blur",
        "city street light trails at night, wet asphalt",
        "carbon fiber texture with faint red lights",
        "Racing emblem with checkered flag, wings and steering wheel, chrome",
        "CARRERAS", "italic chrome speed racing red"),
    "deportes": style("Deportes", "EA Sports FC",
        ("a soccer player in an unbranded kit kicking a ball", "dynamic action"),
        ("a female tennis player in an unbranded outfit swinging a racket", "powerful action"),
        ("a basketball player in an unbranded jersey jumping to dunk", "explosive action"),
        ("an american football player in an unbranded uniform", "charging forward"),
        "a packed stadium at night with floodlights",
        "stadium floodlights beams and confetti",
        "stadium grass texture with faint lines",
        "Golden crest with a ball, a star and laurel leaves",
        "DEPORTES", "bold dynamic gold and white athletic"),
    "plataformas": style("Plataformas", "Rayman Legends",
        ("a cute original cartoon adventurer", "jumping happily, vibrant colors"),
        ("a cute original cartoon fox girl with goggles", "running, vibrant colors"),
        ("a funny original evil mad scientist villain", "laughing with raised fists"),
        ("a grumpy original cartoon spiky monster", "stomping forward"),
        "a colorful cartoon jungle world with floating platforms",
        "a tall cartoon waterfall with giant mushrooms",
        "a cartoon dark blue sky with faint stars",
        "Cartoon emblem with a golden star and wings, glossy",
        "PLATAFORMAS", "chunky colorful cartoon bubble"),
    "arcade": style("Arcade", "vibrant 90s arcade cartoon art",
        ("an original retro arcade cartoon boxer hero", "throwing a punch"),
        ("an original cartoon space cadet with a ray gun", "jumping and shooting"),
        ("an original cartoon evil clown boss", "cackling and lunging"),
        ("an original cartoon angry alien invader", "attacking with tentacles"),
        "a neon arcade hall with glowing cabinets",
        "a neon synthwave skyline with grid floor and big sun",
        "an arcade carpet pattern with faint neon shapes",
        "Glossy neon symbol of a joystick, a lightning bolt and a star",
        "ARCADE", "neon glowing eighties"),
    "estrategia": style("Estrategia", "Age of Empires",
        ("a medieval king commander with banner and sword", "pointing forward commanding troops"),
        ("a roman legion general in red cape", "raising a sword"),
        ("a viking warlord with shield and axe", "shouting a war cry"),
        ("a mongol horse archer on horseback", "drawing a bow"),
        "a medieval battlefield seen from above with armies and castles",
        "a stone castle keep with banners at dawn",
        "an old parchment war map",
        "Strategy emblem with crown, crossed swords and castle tower, bronze",
        "ESTRATEGIA", "engraved bronze classical serif"),
    "retro": style("Retro", "Dead Cells",
        ("a pixel art hero swordsman", "attack pose, 32-bit style"),
        ("a pixel art archer girl", "shooting an arrow, 32-bit style"),
        ("a pixel art giant monster boss", "attacking, 32-bit style"),
        ("a pixel art skeleton warrior", "swinging a rusty sword, 32-bit style"),
        "a pixel art landscape with mountains and sunset, parallax layers",
        "a pixel art tall castle under a purple moon",
        "a pixel art night sky with faint stars",
        "Pixel art emblem with a sword and a heart, 32-bit style",
        "RETRO", "32-bit pixel art"),
    "anime": style("Anime", "Genshin Impact",
        ("an original anime young swordswoman with flowing hair", "slashing attack pose"),
        ("an original anime young adult mage boy with a staff", "casting wind magic"),
        ("an original anime dark armored knight villain with a huge sword", "attacking"),
        ("an original anime giant ice dragon", "roaring"),
        "an anime fantasy sky island world with floating castles",
        "an anime cherry blossom shrine stairway at dusk",
        "an anime night sky with cherry blossom petals",
        "Anime fantasy emblem with crystal, wings and stars, glowing",
        "ANIME", "clean bold anime pink and white, perfectly legible"),
}

# Conceptos de genreConcepts.json que cubre cada estilo.
GENRES = {
    "rpg": ["rpg", "fantasy", "hack_and_slash"], "scifi": ["sci_fi"], "terror": ["horror"], "shooter": ["shooter", "action"],
    "tactico": ["tactical", "stealth"], "moba": ["moba"], "supervivencia": ["survival", "sandbox", "open_world"],
    "carreras": ["racing"], "deportes": ["sports"], "plataformas": ["platformer", "casual"], "arcade": ["arcade", "fighting"],
    "estrategia": ["strategy", "real_time_strategy", "turn_based_strategy"], "retro": ["roguelike", "metroidvania"],
    "anime": ["visual_novel"],
}


def write_catalog():
    """catalogo.json: qué referencias `gallery:` tiene cada estilo y a qué géneros sirve."""
    from generate import ASSETS, PIECES

    catalog = {
        key: {
            "nombre": value["nombre"],
            "generos": GENRES[key],
            "piezas": {piece: f"gallery:{key}/{PIECES[piece][0]}/{piece}" for piece in PIECES
                       if (ASSETS / key / PIECES[piece][0] / f"{piece}.webp").exists()},
        }
        for key, value in STYLES.items()
    }
    (ASSETS / "catalogo.json").write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + chr(10), encoding="utf-8")


if __name__ == "__main__":
    target = Path(__file__).with_name("prompts.json")
    target.write_text(json.dumps(STYLES, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    write_catalog()
    print(len(STYLES), "estilos")
