# Prueba de visión local — scripts

El encargo está en `vault/Prueba de vision local.md` y el resultado, al final de esa misma nota.
Esto es una prueba aparte: **no integra nada en la app**.

## Qué hace cada archivo

| archivo | qué hace |
|---|---|
| `geometria.py` | Los dos huecos (hexágono de la colmena, panel de la ficha) con las medidas sacadas del código. Cada número dice de dónde sale. |
| `maqueta.py` | Pone una imagen en un hueco igual que la vista real y dibuja lo ocupado como cajas planas. También arma la tira con todas las candidatas numeradas. |
| `catalogo.py` | Elige 20 juegos del catálogo del repositorio y baja el arte real de Steam (y el de SteamGridDB si hay clave). |
| `medir.py` | Lo que se puede medir: recorte, detalle perdido, vacío, luz donde va el nombre, descentrado. Descarta las candidatas malas y cuenta los empates. |
| `laminas.py` | Arma las láminas por juego y por hueco, con las candidatas **barajadas** (semilla por juego). |
| `agudeza.py` | Las láminas de colores y formas del filtro previo. |
| `correr_agudeza.py` | La prueba de agudeza de un modelo. El que no pasa, no sigue. |
| `cliente.py` | Habla con `llama-server`. Apaga el «thinking» y verifica que la imagen de verdad llega al modelo. |
| `correr_arte.py` | La prueba de verdad: una llamada por juego y por hueco, y otra con el orden invertido como control. |
| `referencia.py` | La hoja HTML para que Seba elija a ojo; baja un `referencia-seba.json`. |
| `comparar.py` | Puntúa el filtro y cada modelo contra esa referencia. |

`cache/` (el arte bajado) y `salida/` (láminas y resultados) no entran en el repositorio.

## Cómo se corre

El motor es `llama.cpp` (compilación Vulkan, anda en la 2080 Ti sin instalar CUDA) y los modelos son GGUF de
Hugging Face. Acá quedaron en `C:\Users\Lorita\AppData\Local\ga-prueba-vision\{bin,models}`.

```sh
# 1. el servidor local, con el modelo y su proyector de visión
llama-server.exe -m models/<modelo>.gguf --mmproj models/mmproj-<modelo>.gguf \
  --port 8099 --host 127.0.0.1 -ngl 99 -c 8192 --no-webui

# 2. los datos y las láminas (una sola vez)
python catalogo.py 20          # juegos.json + cache/ con el arte real
python medir.py                # medidas.json: descartes y empates
python laminas.py salida/laminas
python referencia.py salida/laminas

# 3. el modelo
python correr_agudeza.py salida/agudeza-<modelo>.json
python correr_arte.py salida/laminas todas  salida/arte-<modelo>-todas.json
python correr_arte.py salida/laminas quedan salida/arte-<modelo>-quedan.json

# 4. cuando esté la referencia de Seba
python comparar.py referencia-seba.json
```

`todas` pregunta sobre todas las candidatas; `quedan` solo sobre las que sobreviven a `medir.py`.

## Dos cosas que hacen falta de Seba

1. **La clave de SteamGridDB**, en `~/.gameaccess-steamgriddb-key` (fuera del repositorio; se borra al terminar).
   Sin ella la prueba corre solo con las candidatas de Steam, que es como está hecha hoy.
2. **La referencia**: abrir `salida/laminas/referencia.html`, elegir y guardar el JSON.
