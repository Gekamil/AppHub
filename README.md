<div align="center">

<a href="https://studenthub-design.vercel.app">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/media/portada-oscuro.svg">
    <img src="docs/media/portada-claro.svg" alt="StudentHub: calendario semanal en el ordenador y la app en el móvil" width="100%">
  </picture>
</a>

<br><br>

[![Abrir la app](https://img.shields.io/badge/Abrir_la_app-3f3f46?style=for-the-badge&logo=googlechrome&logoColor=white)](https://studenthub-design.vercel.app)
[![Windows](https://img.shields.io/badge/Windows-3f3f46?style=for-the-badge&logo=data:image/svg%2bxml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0id2hpdGUiPjxwYXRoIGQ9Ik0yIDJoOS41djkuNUgyek0xMi41IDJIMjJ2OS41aC05LjV6TTIgMTIuNWg5LjVWMjJIMnpNMTIuNSAxMi41SDIyVjIyaC05LjV6Ii8+PC9zdmc+)](https://github.com/Gekamil/StudentHub/releases/latest/download/AppHub-Setup.exe)
[![Android](https://img.shields.io/badge/Android-3f3f46?style=for-the-badge&logo=android&logoColor=white)](https://github.com/Gekamil/StudentHub/releases/latest/download/AppHub.apk)

[![Compilación](https://img.shields.io/github/actions/workflow/status/Gekamil/StudentHub/build-apps.yml?branch=main&style=flat-square&label=compilaci%C3%B3n)](https://github.com/Gekamil/StudentHub/actions/workflows/build-apps.yml)
[![Pruebas](https://img.shields.io/github/actions/workflow/status/Gekamil/StudentHub/tests.yml?branch=main&style=flat-square&label=pruebas)](https://github.com/Gekamil/StudentHub/actions/workflows/tests.yml)
[![Licencia AGPL-3.0](https://img.shields.io/badge/licencia-AGPL--3.0-52525b?style=flat-square)](LICENSE)
[![Último cambio](https://img.shields.io/github/last-commit/Gekamil/StudentHub?style=flat-square&label=%C3%BAltimo%20cambio&color=52525b)](https://github.com/Gekamil/StudentHub/commits/main)
[![React 19](https://img.shields.io/badge/React-19-52525b?style=flat-square&logo=react&logoColor=white)](https://react.dev)
[![Vite 8](https://img.shields.io/badge/Vite-8-52525b?style=flat-square&logo=vite&logoColor=white)](https://vite.dev)
[![Firebase](https://img.shields.io/badge/Firebase-52525b?style=flat-square&logo=firebase&logoColor=white)](https://firebase.google.com)

**[Funciones](#funciones)** &nbsp;&nbsp; **[Vídeos](#vídeos)** &nbsp;&nbsp; **[Descargas](#descargas)** &nbsp;&nbsp; **[Arquitectura](#arquitectura)** &nbsp;&nbsp; **[Desarrollo](#desarrollo)**

</div>

<br>

StudentHub junta el calendario, las tareas, los apuntes y los PDF en una sola app para web, Windows y Android. Escribes lo que tienes que hacer como lo dirías y la app le pone día, hora y asignatura. Si subes tus documentos, puedes preguntarles y cada respuesta te dice de qué página sale.

> [!TIP]
> Puedes probarla sin registrarte: abre la [web](https://studenthub-design.vercel.app) y pulsa **Seguir sin cuenta**.

## Funciones

<table>
  <tr>
    <td width="33%" align="center" valign="top">
      <img src="docs/media/escribir.webp" alt="Se escribe «Examen de mates el viernes a las 10» y la tarea queda con fecha, hora y asignatura" width="230"><br><br>
      <b>Escribe y queda en agenda</b><br>
      <sub>«Examen de mates el viernes a las 10». La fecha, la hora y la asignatura se ponen solas.</sub><br><br>
    </td>
    <td width="33%" align="center" valign="top">
      <img src="docs/media/test.webp" alt="Se pide un test de unas páginas de un PDF y se responde con la página de origen" width="230"><br><br>
      <b>Tests de tus PDF</b><br>
      <sub>Elige las páginas y pide un test. Cada respuesta enseña la página de la que sale.</sub><br><br>
    </td>
    <td width="33%" align="center" valign="top">
      <img src="docs/media/encajar.webp" alt="Las tareas sin hora se colocan en los huecos libres del día" width="230"><br><br>
      <b>Encaja el día</b><br>
      <sub>Las tareas sin hora se colocan en tus huecos libres, con descansos entre ellas.</sub><br><br>
    </td>
  </tr>
  <tr>
    <td align="center" valign="top">
      <img src="docs/media/mapa.webp" alt="Mapa de nodos con asignaturas, apuntes y tareas conectadas" width="230"><br><br>
      <b>Mapa de lo que estudias</b><br>
      <sub>Asignaturas, apuntes, tareas y entregas, conectadas en un solo mapa.</sub><br><br>
    </td>
    <td align="center" valign="top">
      <img src="docs/media/nota.webp" alt="Tabla de evaluaciones con la nota que falta para aprobar" width="230"><br><br>
      <b>La nota que necesitas</b><br>
      <sub>Apunta lo que llevas y te dice qué media te hace falta en lo que queda.</sub><br><br>
    </td>
    <td align="center" valign="top">
      <img src="docs/media/tarjetas.webp" alt="Tarjetas de repaso creadas a partir de un documento" width="230"><br><br>
      <b>Tarjetas de repaso</b><br>
      <sub>Salen de tus documentos. Marca las que sabías y repasa las demás.</sub><br><br>
    </td>
  </tr>
</table>

<details>
<summary><b>Todo lo demás que hace</b></summary>

<br>

| | |
|---|---|
| **Calendario** | Vistas de día, semana y mes, eventos que se repiten y suscripción a calendarios `.ics` de Google, Outlook o tu universidad |
| **Compartir** | Un código da acceso a un calendario, y quien lo tiene puede ver y cambiar sus eventos |
| **Hub** | El asistente busca, crea, mueve y completa cosas de tu agenda cuando se lo pides |
| **Documentos** | Preguntas, resúmenes, tests y tarjetas de un PDF entero o solo de unas páginas |
| **Focus** | Temporizador para estudiar sin distracciones |
| **Google Drive** | Guarda tus archivos en tu propio Drive, en la carpeta StudentHub |
| **WhatsApp** | Crea tareas con un mensaje y recibe cada mañana lo que tienes ese día |
| **Avisos** | Con cuenta, llegan aunque la app esté cerrada |
| **Noticias** | Titulares del día según los temas que te interesan |
| **Aspecto** | Modo claro y oscuro, y varios tipos de letra |

</details>

## Vídeos

<table>
  <tr>
    <td width="33%" align="center" valign="top">
      <a href="https://cdn.jsdelivr.net/gh/Gekamil/StudentHub@main/docs/media/solo-la-pantalla.mp4"><img src="docs/media/solo-la-pantalla.webp" alt="Adelanto del vídeo «Solo la pantalla»" width="250"></a><br><br>
      <b><a href="https://cdn.jsdelivr.net/gh/Gekamil/StudentHub@main/docs/media/solo-la-pantalla.mp4">Solo la pantalla</a></b><br>
      <sub>La app en el trabajo, 24 s</sub>
    </td>
    <td width="33%" align="center" valign="top">
      <a href="https://cdn.jsdelivr.net/gh/Gekamil/StudentHub@main/docs/media/la-bola.mp4"><img src="docs/media/la-bola.webp" alt="Adelanto del vídeo «La bola»" width="250"></a><br><br>
      <b><a href="https://cdn.jsdelivr.net/gh/Gekamil/StudentHub@main/docs/media/la-bola.mp4">La bola</a></b><br>
      <sub>Modo oscuro y repaso, 24 s</sub>
    </td>
    <td width="33%" align="center" valign="top">
      <a href="https://cdn.jsdelivr.net/gh/Gekamil/StudentHub@main/docs/media/del-caos-al-orden.mp4"><img src="docs/media/del-caos-al-orden.webp" alt="Adelanto del vídeo «Del caos al orden»" width="250"></a><br><br>
      <b><a href="https://cdn.jsdelivr.net/gh/Gekamil/StudentHub@main/docs/media/del-caos-al-orden.mp4">Del caos al orden</a></b><br>
      <sub>Una semana de clase, 29 s</sub>
    </td>
  </tr>
</table>

<div align="center"><sub>Pulsa un vídeo para verlo entero y con sonido. Los datos que aparecen son de ejemplo.</sub></div>

## Descargas

| Dónde | Cómo | |
|---|---|---|
| **Web** | Se abre en el navegador y se puede instalar como app | [Abrir](https://studenthub-design.vercel.app) |
| **Windows** | Instalador para el escritorio | [AppHub-Setup.exe](https://github.com/Gekamil/StudentHub/releases/latest/download/AppHub-Setup.exe) |
| **Android** | APK con widgets para la pantalla de inicio | [AppHub.apk](https://github.com/Gekamil/StudentHub/releases/latest/download/AppHub.apk) |

Con cuenta, tus datos se sincronizan entre todos tus dispositivos.

## Arquitectura

```mermaid
flowchart LR
  subgraph apps [Una sola app]
    web[Web]
    win[Windows<br/>Electron]
    and[Android<br/>Capacitor]
  end
  apps --> fb[(Firebase<br/>cuentas y datos)]
  apps --> api[Funciones en Vercel<br/>Drive, avisos, noticias, .ics]
  apps --> srv[Servidor Node en Render<br/>IA y WhatsApp]
  api --> drive[(Google Drive<br/>de cada persona)]
  srv --> groq[Groq]
  srv --> wa[WhatsApp]
  classDef default fill:#27272a,stroke:#71717a,color:#fafafa
  style apps fill:none,stroke:#71717a
  linkStyle default stroke:#8b8b95,stroke-width:1.5px
```

<details>
<summary><b>Carpetas del proyecto</b></summary>

<br>

```text
StudentHub/
├── src/hub/      La app: interfaz, asistente, documentos, sincronización y sus pruebas
├── api/          Funciones de Vercel: Drive, avisos, noticias y calendarios .ics
├── server/       Servidor Node: IA y WhatsApp
├── electron/     App de Windows
├── android/      App de Android y sus widgets
├── public/       Iconos y archivos estáticos
└── docs/media/   Imágenes y vídeos de este README
```

</details>

## Desarrollo

Necesitas Node.js 22 o superior.

```bash
git clone https://github.com/Gekamil/StudentHub.git
cd StudentHub
npm install
cp .env.example .env
npm run dev
```

| Orden | Para qué |
|---|---|
| `npm run dev` | Abre la web en local |
| `npm start` | Arranca el servidor de IA y WhatsApp |
| `npm run build` | Compila la web en `dist/` |
| `npm run cap:sync` | Pasa la web a la app de Android |
| `npm run electron:build` | Crea el instalador de Windows |
| `node --test src/hub/*.test.js server/*.test.js` | Pasa las pruebas |

<details>
<summary><b>Variables de entorno</b></summary>

<br>

| Variable | Para qué | Dónde |
|---|---|---|
| `GROQ_API_KEY` | Asistente y transcripción de voz | Servidor |
| `CEREBRAS_API_KEY`, `OPENROUTER_API_KEY` | Opcional: más IA gratuita cuando Groq se queda sin cupo | Servidor |
| `PORT` | Puerto del servidor, 5005 por defecto | Servidor |
| `VITE_GROQ_API_KEY` | Opcional: usar la IA en local sin el servidor | Web en local |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Conexión con Google Drive | Vercel |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Avisos con la app cerrada | Vercel |

</details>

> [!WARNING]
> Lo que empieza por `VITE_` acaba dentro de la web y cualquiera puede leerlo. No pongas ahí una clave en producción.

## Colaborar

Los avisos de fallos y las ideas son bienvenidos: [abre una incidencia](https://github.com/Gekamil/StudentHub/issues/new/choose). Si quieres enviar código, empieza por la [guía para colaborar](CONTRIBUTING.md). Para un problema de seguridad, sigue los pasos de [SECURITY.md](SECURITY.md).

## Licencia

StudentHub es software libre con licencia [AGPL-3.0](LICENSE). Puedes usarlo, estudiarlo y cambiarlo. Si repartes una versión modificada o la ofreces por internet, tienes que publicar también su código con la misma licencia.

La música de los vídeos no entra en esta licencia: tiene la suya propia.

<details>
<summary><b>Música de los vídeos</b></summary>

<br>

- *Deeper* y *Up And Down*, de [LiQWYD](https://www.liqwydmusic.com)
- *Dance Moves*, de Peyruis (velocidad ajustada)

Las tres vienen de [free-stock-music.com](https://www.free-stock-music.com), están recortadas y tienen licencia [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/deed.es).

</details>

<br>

<div align="center">
  <a href="https://studenthub-design.vercel.app"><b>Abrir StudentHub</b></a>
</div>
