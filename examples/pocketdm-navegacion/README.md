# Navegación PocketDM

Abrí index.html para probar el menú sin instalar herramientas. Para integrarlo copiá pocketdm-navigation.js a tu proyecto. El archivo contiene los iconos y los estilos aislados en Shadow DOM.

```html
<script defer src="./pocketdm-navigation.js"></script>
<pocketdm-navigation storage-key="mi-app.menu">
  <div slot="tools">Mis herramientas</div>
</pocketdm-navigation>
```

Colocá el elemento en una columna flex o grid con altura definida. Usa enlaces nativos. Asigná un diccionario a nav.routes para sustituir las rutas del portal por las de tu aplicación, como en index.html. En una SPA llamá nav.refresh() después de history.pushState(). El evento routechange incluye la clave original activa en detail.destination.

Mostrá herramientas con nav.setContext("Herramientas", {collapsible:true}). Cerrá el panel con nav.setContext(""). La barra recuerda su ancho en el navegador usando storage-key.

