# Maker — personalizador de casinos

Personalizador de muestra con veinte plantillas, vista de lobby y panel, simulación de computadora/celular y edición de marca. Combina interfaces reconstruidas a partir de capturas HAR con diseños originales. Resort (Rushybet 2) permite editar portada y distribución. Las plantillas externas Bateupix, Cobraya, Lunabet, Multisala, Pinaplay, Celuapuestas40, Bet30, CasinoTower30, Fenarys, Fortuna SJK, RavenBet y LuckRex usan recursos locales e interacciones demo.

**Aureum, Kitsune y Orbit** suman tres diseños originales: un club editorial verde y champán, un santuario japonés nocturno y una estación espacial azul y menta. Tienen portadas propias, catálogo local curado, búsqueda, categorías, proveedores y favoritos. Los títulos, imágenes y controles se editan desde Maker. Ver [diseños Signature](docs/SIGNATURE.md).

## Qué se puede editar

- Plantilla desde un menú desplegable compacto, integrado al tema del Maker.
- Selección directa en la vista previa para editar imágenes, textos, botones, campos y bloques de las 20 plantillas.
- Estilos y visibilidad por elemento, restauración y deshacer/rehacer; guardado independiente por plantilla y pantalla.
- Nombre, logo, colores, fuentes, tamaño, peso y fondos propios.
- Portada Resort: título, descripción, botón e imagen.
- Secciones Resort: portada, búsqueda/categorías, juegos y casino en vivo; mostrar, ocultar y ordenar.
- Guardar/cargar ajustes JSON y restablecer los ajustes nuevos.
- **Enviar diseño**: el cliente manda su diseño completo con sus datos de contacto y recibe una referencia.

Las imágenes se comprimen localmente y los ajustes permanecen en el navegador hasta que el cliente toca **Enviar diseño**. Ese envío se valida otra vez en el servidor y se guarda en D1 y R2 privados. Los diseños recibidos se revisan en **`/admin`**, protegido con Cloudflare Access. Ver [Envío de diseños y panel](docs/ENVIOS.md). Los juegos abren vistas locales de demostración; no hay apuestas reales.

Las plantillas se declaran en un registro único ([Registro de plantillas](docs/PLANTILLAS.md)) que comparten el editor, los scripts, el servidor y los tests.

## Ejecutar y verificar

```sh
npm ci
npm test
copy .dev.vars.example .dev.vars
npm run db:migrate:local
npm run dev
```

Abrir `http://127.0.0.1:8787` (editor) y `http://127.0.0.1:8787/admin` (diseños recibidos). Con el servidor activo, ejecutar `npm run test:runtime`. Para probar el recorrido con navegador, ver [Pruebas](docs/PRUEBAS.md).

## Documentación

- [Envío de diseños y panel /admin](docs/ENVIOS.md)
- [Registro de plantillas](docs/PLANTILLAS.md)
- [Manual del editor](docs/USO.md)
- [Edición visual de elementos](docs/EDICION-VISUAL.md)
- [Arquitectura y mantenimiento](docs/ARQUITECTURA.md)
- [Publicación y recuperación](docs/PUBLICACION.md)
- [Pruebas y límites](docs/PRUEBAS.md)
- [Plantilla Bateupix y sanitización](docs/BATEUPIX.md)
- [Plantillas Cobraya y Lunabet](docs/COBRAYA-LUNABET.md)
- [Plantilla Multisala](docs/MULTISALA.md)
- [Plantilla Pinaplay](docs/PINAPLAY.md)
- [Plantilla Celuapuestas40](docs/CELUAPUESTAS40.md)
- [Plantillas Bet30 y CasinoTower30](docs/BET30-CASINOTOWER30.md)
- [Fenarys, Fortuna SJK, RavenBet y LuckRex](docs/FENARYS-FORTUNA-RAVENBET-LUCKREX.md)
- [Aureum, Kitsune y Orbit](docs/SIGNATURE.md)

El nombre npm y el Worker conservan `rushybet-replica` para mantener la dirección existente.

## Alcance

Las cuatro plantillas originales conservan la distribución capturada, con edición visual de contenido y visibilidad. Resort añade controles específicos de portada y orden de secciones. Su catálogo es una selección de ocho juegos. El panel es compartido. Los favoritos de Resort son de sesión y pueden diferir entre las vistas de computadora y celular. Algunos recursos del catálogo original no capturados todavía usan URLs externas. Los HAR, cookies, cabeceras y datos de sesión no se publican.
