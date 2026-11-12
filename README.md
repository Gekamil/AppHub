<div align="center">

# StudentHub (AppHub)

**Centro de productividad multiplataforma con calendario inteligente, organizador cognitivo, copiloto IA, puente nativo con WhatsApp y sincronizacion en tiempo real.**

[![Live Demo](https://img.shields.io/badge/Web_App-Render_Live-0071E3?style=for-the-badge)](https://freestudentapphub.onrender.com/)
[![Version](https://img.shields.io/badge/Version-0.0.8-10b981?style=for-the-badge)](./package.json)
[![React](https://img.shields.io/badge/React-19-20232a?style=for-the-badge&logo=react&logoColor=61dafb)](https://react.dev/)
[![Electron](https://img.shields.io/badge/Desktop-Windows_EXE-47848F?style=for-the-badge&logo=electron&logoColor=white)](./electron/main.cjs)
[![Capacitor](https://img.shields.io/badge/Mobile-Android_APK-3880FF?style=for-the-badge&logo=capacitor&logoColor=white)](./android)

</div>

---

## Que es StudentHub?

**StudentHub** unifica en un unico espacio de trabajo todo lo que necesitas para dominar tu tiempo sin friccion entre **Web, Android y Windows**. Combina planificacion temporal avanzada, priorizacion automatica de tareas, personalizacion visual de alto rendimiento, noticias curadas por tus intereses y un **mayordomo conectado directamente a tu WhatsApp**.

> [!TIP]
> Todo lo que creas en tu movil (eventos, tareas o roles personalizados) aparece al instante en tu ordenador y viceversa mediante **Server-Sent Events (SSE)** y **Cloud Firestore** con unificacion estricta por cuenta.

---

## Caracteristicas Principales

### 1. Calendario & Agenda Multidispositivo (`/calendar`)
- **Vistas adaptables**: Mes, Semana, Dia y cuadricula horaria de 24 horas bajo demanda.
- **Modo Semana Lateral en Movil**: Tira rapida de los 7 dias en cabecera y tarjetas horizontales con *scroll-snap* tactil para ver toda la semana sin hacer scroll vertical, ademas de conmutador `Lateral / Lista`.
- **Multi-calendario y feeds externos**: Importacion y sincronizacion automatica de calendarios **iCal / ICS** (Google Calendar, Apple Calendar, TeamUp, Campus Virtual).
- **Calendarios compartidos en tiempo real**: Comparte cualquier calendario mediante un codigo unico para colaborar en vivo.
- **Widgets laterales reordenables**: Reloj digital/analogico con agenda de hoy, mini calendario, gestor de calendarios, radar de proximas entregas y metricas de asignacion de tiempo.

### 2. Organizador de Tareas & Roles Compartidos (`/app`)
- **Smart Task Ingestion**: Escribe en lenguaje natural y clasifica tareas por esfuerzo (`Low`, `Medium`, `High`), fecha, hora y contexto.
- **Roles y Categorias en la Nube**: Crea roles propios con icono y color (`src/services/sharedRoles.js`) sincronizados en tiempo real entre el Organizador, el Calendario y todos tus dispositivos.
- **Seguimiento automatico**: Deteccion de actividades finalizadas segun la hora actual con atenuado y tachado progresivo.

### 3. Copiloto IA & Briefing de Actualidad (`/ai-assistant` y `/news`)
- **Asistente IA (`/ai-assistant`)**: Interfaz conversacional impulsada por **Groq** para crear eventos, reorganizar bloques de tiempo o consultar tu agenda del dia.
- **Noticias Diarias (`/news`)**: Feed de actualidad con tarjetas interactivas tipo *swipe* para entrenar tus pesos de interes por categoria en local (`studenthub_news_preferences`), conectado tambien con el copiloto para responder titulares al momento.

### 4. Mayordomo de WhatsApp (`server/whatsapp-bridge.js`)
- Vincula tu numero mediante codigo QR gracias a **@whiskeysockets/baileys**.
- Envia mensajes de texto o **notas de voz** por WhatsApp: el servidor las transcribe y procesa con IA para agendar eventos, consultar tus pendientes o entregarte noticias del dia.
- Resumen nocturno automatico con tu planificacion del dia siguiente.

### 5. Cuatro Sistemas de Diseno y Temas Visuales
Cambia por completo la personalidad y tipografia de la aplicacion en caliente desde `src/services/appTheme.js`:
1. **Clasica (Apple Cupertino)** — Inter, micro-interacciones suaves y geometria equilibrada.
2. **Glassify Liquid Pro** — Cristal esmerilado translucido optimizado para GPU con brillo especular.
3. **Rosa Pastel & Blanco** — Estetica luminosa y calida con tipografia Outfit / Fraunces.
4. **Neo-Brutalista Industrial** — Trazos tecnicos a 0px de radio, Space Grotesk + Space Mono y modo tactico.

---

## Ecosistema y Plataformas

| Plataforma | Tecnologia | Descripcion |
|---|---|---|
| **Web App** | React 19 + Vite 8 + Tailwind CSS v4 | SPA con carga diferida resistente a fallos (`lazyWithRetry`) y recuperacion de sesion sin perdida de datos. |
| **Escritorio (Windows)** | Electron 44 + `electron-updater` | Instalador NSIS nativo (`StudentHub`) con actualizacion automatica desde GitHub Releases. |
| **Movil (Android)** | Capacitor 8 + Java Widgets | App nativa con **widgets de pantalla de inicio** (Planificacion Semanal, Mini Calendario y Boton de Voz IA) adaptados a modo claro/oscuro. |
| **Backend & Sync Cloud** | Node.js ESM + Baileys + Firestore | Servidor unificado de sincronizacion multidispositivo (`/api/user/sync`, `/api/user/stream`), puente WhatsApp y proxy de assets. |

---

## Arquitectura del Repositorio

```text
AppHub/
├── src/
│   ├── pages/                  # CalendarPage, AutoOrganizerPage, AIAssistantPage, NewsPage, LandingPage
│   ├── components/             # Cabecera con indicador GPU, barras laterales, tarjetas y modales
│   ├── layouts/                # AppShell con sincronizacion en tiempo real y gestion de estado global
│   ├── services/               # firebase, sharedRoles, appTheme, aiOrganizer, newsService, baileysBridge
│   └── utils/                  # lazyWithRetry y recuperacion dinamica de chunks
├── server/
│   └── whatsapp-bridge.js      # Servidor Node.js: Baileys WhatsApp, API IA, SSE Cloud Sync y proxy
├── electron/                   # Proceso principal y preload para la app de Windows
├── android/                    # Proyecto nativo Android (Capacitor + Widgets nativos Java/XML)
├── tests/
│   ├── e2e/                    # Suites end-to-end (72 tests R1-R6 + vista lateral y sync de roles)
│   └── adversarial/            # Pruebas de estres, corrupcion de almacenamiento y deteccion de intencion
└── package.json
```

---

## Instalacion y Desarrollo Local

### Requisitos previos
- **Node.js 18+** (probado con Node 24)
- **npm**
- **Android Studio** (opcional, unicamente si deseas compilar la APK en local)

### Puesta en marcha

1. **Clonar el repositorio:**
   ```bash
   git clone https://github.com/Gekamil/AppHub.git
   cd AppHub
   ```

2. **Instalar dependencias (frontend y servidor):**
   ```bash
   npm install
   cd server && npm install && cd ..
   ```

3. **Configurar variables de entorno:**
   ```bash
   cp .env.example .env
   ```
   Ajusta tus claves (por ejemplo, `GROQ_API_KEY` para el asistente y el bot de WhatsApp).

4. **Ejecutar en desarrollo:**
   ```bash
   # Frontend Web (Vite)
   npm run dev

   # Backend / Puente WhatsApp y SSE Cloud Sync
   npm start
   ```

### Compilacion por plataforma

```bash
# Build de produccion Web (genera dist/)
npm run build

# Sincronizar con Android (Capacitor)
npm run cap:sync
npm run cap:open

# Empaquetar instalador de Windows (.exe)
npm run electron:build
```

---

## Variables de Entorno

| Variable | Uso | Ambito |
|---|---|---|
| `PORT` | Puerto del servidor Node.js | Servidor / Render |
| `GROQ_API_KEY` | Clave API de Groq para IA y transcripcion Whisper | Servidor |
| `VITE_GROQ_API_KEY` | Clave opcional para consultas IA en cliente web | Frontend Vite |
| `GITHUB_TOKEN` | Token para servir binarios desde GitHub Releases privados (opcional) | Servidor |

---

## Calidad y Pruebas Automatizadas

El proyecto incluye baterias de pruebas automatizadas con `node:test` que cubren recuperacion de chunks, rendimiento, gestos de noticias, bot de WhatsApp y sincronizacion de roles:

```bash
# Suite E2E completa (72 pruebas, Tiers 1-4)
node tests/e2e/run_r2_tests.mjs

# Suite de estres adversarial (29 pruebas)
node tests/adversarial/run_r2_stress.mjs

# Pruebas de vista semanal lateral y sincronizacion de roles
node --test tests/e2e/mobile_week_and_roles_sync.test.mjs
```

---

## Despliegue

- **Backend & Web unificados (Render)**: Build con `npm install` (ejecuta `postinstall -> vite build`) y arranque con `node server/whatsapp-bridge.js`.
- **Frontend estatico**: Desplegable directamente desde `dist/` en Vercel, Firebase Hosting o Netlify.
