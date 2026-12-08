# Itta!

"I went!" in Japanese. Save places from reels and collect them as stamps, in a book for every country.

Versión web de Itta! v1.8, lista para Netlify.

## Qué hay aquí

| Carpeta / archivo | Qué hace |
|---|---|
| `public/index.html` | La app (v1.8) |
| `public/cloud.js` | Conecta la app con la nube de Netlify: cuentas, amigos, copia de tus libros y el buscador de sitios |
| `netlify/functions/find.mjs` | "Find the place": Claude lee el enlace, el texto y la captura del reel; Geoapify corrige las coordenadas |
| `netlify/functions/geo.mjs` | Busca sitios escritos a mano ("Tokyo Tower") con Geoapify |
| `netlify/functions/sync.mjs`, `doc.mjs` | Base de datos en Netlify Blobs: perfiles, amigos, sellos compartidos, reacciones y la copia privada de tus libros |
| `netlify/lib/core.mjs` | Reglas: cada cuenta solo puede cambiar sus propios datos; los nombres de usuario no se repiten; la copia de tus libros es privada |
| `test/` | Pruebas de esas reglas (`npm test`) |

## Las claves (importante)

Las claves **nunca** van en el código ni en GitHub. Se ponen en Netlify:

**Site configuration › Environment variables › Add a variable**

| Nombre | Valor |
|---|---|
| `ANTHROPIC_API_KEY` | tu clave de console.anthropic.com |
| `GEOAPIFY_API_KEY` | tu clave de myprojects.geoapify.com |

Opcionales: `ANTHROPIC_MODEL` (por defecto `claude-haiku-5-5`), `FIND_LIMIT_PER_HOUR` (30 búsquedas con IA por hora y por IP) y `GEO_LIMIT_PER_HOUR` (200).

Las claves se usan solo dentro de las funciones de Netlify; el navegador nunca las ve. Los límites por hora evitan que alguien gaste tu saldo de API.

Después de añadir o cambiar una clave: **Deploys › Trigger deploy › Deploy site**.

## Publicar en Netlify desde GitHub

1. En Netlify: **Add new site › Import an existing project › GitHub** y elige este repositorio.
2. Netlify lee `netlify.toml` solo: carpeta `public`, funciones en `netlify/functions`. No hay comando de build.
3. Añade las dos claves (arriba) y vuelve a desplegar.
4. Cada `git push` a `main` publica una versión nueva.

Netlify Blobs viene activado en todos los sitios; no hay que configurar nada.

## Cuentas en la web

- Cada navegador recibe una cuenta propia (un id aleatorio y una clave secreta guardados en el dispositivo). Al crear tu perfil eliges un nombre de usuario.
- Tus libros (sitios guardados, sellos, colecciones, logros) se copian en la nube unos segundos después de cada cambio.
- **Otro dispositivo:** Profile › *Use Itta! on another device* copia tu código. En el otro móvil, en la pantalla de bienvenida: *I already have an account on another device* › pega el código. Tus libros se juntan con los de ese dispositivo.
- El código es como una contraseña: no lo compartas.
- Tus amigos solo ven tus sellos conseguidos (sitio, fecha, hora, rareza). Las notas, los sitios pendientes y tu ubicación no se comparten.

## Probar en tu ordenador

```bash
npm install
npx netlify-cli dev
```

Crea un archivo `.env` (copia `.env.example`) con tus claves para probar en local. `.env` está en `.gitignore` y no se sube.
