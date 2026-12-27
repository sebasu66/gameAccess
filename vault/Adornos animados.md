---
tipo: diseño
actualizado: 2026-11-29
---
# Adornos animados

Pedido de Seba (2026-11-29): un componente multiuso, horizontal o vertical, para que el usuario arme adornos animados
con sus imágenes: varios elementos a distintas profundidades y escalas, texto, mezcla, transparencia, colorizar,
desenfoque y autofoco, flotando sutil con parallax. **Diseño aprobado por Seba el mismo día.**

## Cómo quedó (`apps/desktop/src/adorn/`)
- `adorn.ts`: los datos (elementos `image`, `text`, `smoke`; posición, escala, profundidad, efectos, movimiento).
- `AdornStage.tsx`: capas de la página. El parallax sale de la profundidad. Autofoco: nítido el plano que señala el
  puntero; los demás se desenfocan según su distancia.
- `AdornEditor.tsx`: panel flotante; los elementos se arrastran sobre el adorno.
- Se usa en el banner de las barras de carreras y en el panel del costado de una colección (`Collection.adorn`).

## Enfoques considerados
- **Capas de la página (elegido):** mezcla, desenfoque y animación salen directos.
- Lienzo como el editor «Depth Studio» de Seba (`PocketDM_Depth_Studio_V3.html`): se tomó su modelo de planos, no su
  pantalla ni sus puntos de cámara.
- Meter ese HTML adentro de la app: rompe los tres niveles de estilo.

## Rueda que gira
No se recorta dentro de la foto: se sube como PNG transparente y se le pone «Girar».

## Falta
Probar en la app compilada (elegir archivos del disco); exportar o importar un adorno como paquete.
