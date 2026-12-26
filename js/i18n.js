// Textos en español e inglés, a partir de los de la app de iOS. Sin DOM.
// Los datos guardados no se traducen: palos y jugadores se guardan como siempre y se traducen al mostrarlos.
import { CLUBS } from './catalog.js';

export const LANG_PREFS = ['system', 'es', 'en'];

// 'system' usa el primer idioma del navegador que la app conozca; si no hay, español.
export function resolveLang(pref, languages = []) {
  if (pref === 'es' || pref === 'en') return pref;
  for (const code of languages) {
    const two = String(code).toLowerCase().slice(0, 2);
    if (two === 'es' || two === 'en') return two;
  }
  return 'es';
}

const shots = (one, many) => (n) => (n === 1 ? '1 ' + one : n + ' ' + many);

// clave: [español, inglés]. Una clave puede ser una función con datos.
export const TEXTS = {
  metaDescription: [
    'Monitor de práctica de golf en el navegador. Estima el golpe con la cámara o con una prueba manual y dibuja el vuelo en el campo.',
    'Golf practice monitor in the browser. Estimates the shot with the camera or a manual test and draws the ball flight on the course.'
  ],
  noscript: ['Golf Monitor necesita JavaScript para medir y dibujar el vuelo.', 'Golf Monitor needs JavaScript to measure and draw the ball flight.'],

  // Navegación
  skip: ['Saltar al contenido', 'Skip to content'],
  sections: ['Secciones', 'Sections'],
  tabMeasure: ['Medir', 'Measure'],
  tabSession: ['Sesión', 'Session'],
  tabGames: ['Juegos', 'Games'],
  tabCourses: ['Campos', 'Courses'],
  tabPlayers: ['Turnos', 'Players'],
  cancel: ['Cancelar', 'Cancel'],
  close: ['Listo', 'Done'],

  // Ajustes
  settingsTitle: ['Ajustes', 'Settings'],
  appearanceTitle: ['Apariencia', 'Appearance'],
  themeSystem: ['Sistema', 'System'],
  themeLight: ['Claro', 'Light'],
  themeDark: ['Oscuro', 'Dark'],
  appearanceNote: ['Sistema sigue el modo claro u oscuro del teléfono.', 'System follows your phone’s light or dark mode.'],
  languageTitle: ['Idioma', 'Language'],
  langSystem: ['Sistema', 'System'],
  unitTitle: ['Unidades de distancia', 'Distance units'],
  unitYards: ['Yardas', 'Yards'],
  unitMeters: ['Metros', 'Meters'],
  unitNote: ['Las velocidades se quedan en millas por hora.', 'Speeds stay in miles per hour.'],
  soundTitle: ['Sonido', 'Sound'],
  soundLabel: ['Sonido al registrar un golpe', 'Sound when a shot is logged'],
  installTitle: ['Pantalla de inicio', 'Home Screen'],
  installAction: ['Instalar Golf Monitor', 'Install Golf Monitor'],
  installNote: ['Queda a pantalla completa y abre sin conexión.', 'Runs full screen and opens offline.'],
  installIos: [
    'En Safari toca Compartir y luego «Agregar a pantalla de inicio». Queda a pantalla completa y abre sin conexión.',
    'In Safari tap Share, then “Add to Home Screen”. It runs full screen and opens offline.'
  ],

  // Escenario
  stageMode: ['Dibujo del vuelo', 'Flight drawing'],
  stageField: ['Campo', 'Fairway'],
  stageProfile: ['Perfil', 'Profile'],
  stageMap: ['Mapa', 'Map'],
  viewTitle: ['Vista del campo', 'Fairway view'],
  viewChange: ['Cambiar la vista del campo', 'Change the fairway view'],
  viewField: ['Desde atrás', 'Behind'],
  viewAerial: ['Desde arriba', 'Aerial'],
  viewScreen: ['Pantalla', 'Screen'],
  viewAr: ['Sobre la cámara', 'Over camera'],
  viewFieldShort: ['Atrás', 'Behind'],
  viewAerialShort: ['Arriba', 'Aerial'],
  viewScreenShort: ['Pantalla', 'Screen'],
  viewArShort: ['Cámara', 'Camera'],
  viewNote: [
    'Pantalla y Cámara usan la imagen de la cámara o del video dentro del campo 3D.',
    'Screen and Camera use the live camera or video image inside the 3D fairway.'
  ],
  targetPrefix: ['OBJ', 'PIN'],
  stagePrompt: ['Haz un swing o registra un golpe de prueba', 'Make a swing or hit a test shot'],
  profileEmpty: ['Sin trayectoria registrada todavía', 'No trajectory recorded yet'],
  mapEmpty: ['Vista superior del hoyo y dispersión', 'Top-down hole diagram & dispersion'],
  apexWord: ['Ápice', 'Apex'],
  heightWord: ['alto', 'high'],
  leftShort: ['IZQ', 'L'],
  rightShort: ['DER', 'R'],
  straight: ['Recto', 'Straight'],
  right: ['der.', 'R'],
  left: ['izq.', 'L'],
  shotCount: [shots('golpe', 'golpes'), shots('shot', 'shots')],
  mapOffline: [(side, n) => 'Desvío: ' + side + ' · ' + n, (side, n) => 'Offline: ' + side + ' · ' + n],
  mapNoOffline: [(n) => 'Desvío lateral no medido · ' + n, (n) => 'Offline not measured · ' + n],
  stageShot: [
    (club, carry, total, apex) => 'Último vuelo: ' + club + ', carry ' + carry + ', total ' + total + ', altura ' + apex + '.',
    (club, carry, total, apex) => 'Latest flight: ' + club + ', carry ' + carry + ', total ' + total + ', apex ' + apex + '.'
  ],

  // Lectura
  readoutLabel: ['Lectura del golpe', 'Shot readout'],
  carry: ['Carry', 'Carry'],
  total: ['Total', 'Total'],
  club: ['Palo', 'Club'],
  ball: ['Bola', 'Ball'],
  launch: ['Salida', 'Launch'],
  apex: ['Altura', 'Apex'],
  time: ['Tiempo', 'Flight'],
  offline: ['Desvío', 'Offline'],
  tempo: ['Ritmo', 'Tempo'],
  est: ['est.', 'est.'],
  tempoBack: ['subida', 'backswing'],
  tempoDown: ['bajada', 'downswing'],
  tempoLabel: [
    (r) => 'Ritmo ' + r + ' a 1. La referencia es 3 a 1.',
    (r) => 'Tempo ' + r + ' to 1. The reference is 3 to 1.'
  ],
  sourceTrial: ['Prueba', 'Test'],
  sourceTrialLong: ['Prueba · Simulación', 'Test · Simulation'],
  sourceVideo: ['Video', 'Video'],
  sourceCamera: ['Cámara', 'Camera'],
  points: [(n) => '+' + n + ' pts', (n) => '+' + n + ' pts'],
  turn: [(name) => 'Turno: ' + name, (name) => 'Turn: ' + name],
  activeClub: ['Palo activo', 'Active club'],

  // Cámara
  useCamera: ['Usar cámara', 'Use Camera'],
  stopCamera: ['Detener cámara', 'Stop Camera'],
  stopVideo: ['Detener video', 'Stop Video'],
  importVideo: ['Subir video', 'Import Video'],
  captureGroup: ['Fuente de video', 'Video source'],
  flipCamera: ['Cambiar de cámara', 'Switch camera'],
  cameraPreview: ['Vista de la cámara', 'Camera preview'],
  rearLive: ['Trasera · en vivo', 'Rear · live'],
  frontLive: ['Frontal · en vivo', 'Front · live'],
  hintBall: ['Bola en la mira · teléfono fijo de lado', 'Ball in reticle · keep phone steady'],
  hintClub: ['Palo en la mira · modo sin bola', 'Club in reticle · club-only mode'],
  camDenied: ['Permiso de cámara denegado. Puedes subir un video o usar el golpe de prueba.', 'Camera permission denied. You can import a video or use the test shot.'],
  camMissing: ['No hay una cámara usable. Sube un video o usa el golpe de prueba.', 'No usable camera. Import a video or use the test shot.'],
  camBusy: ['La cámara está ocupada por otra aplicación.', 'Another app is using the camera.'],
  camMode: ['Esta cámara no aceptó el modo pedido. Prueba la otra.', 'This camera did not accept the requested mode. Try the other one.'],
  camBlocked: ['El navegador bloqueó la cámara. Hace falta HTTPS.', 'The browser blocked the camera. HTTPS is required.'],
  camAborted: ['Se canceló la apertura de la cámara.', 'Opening the camera was cancelled.'],
  camInsecure: ['La cámara pide una conexión segura (HTTPS). Aquí puedes subir un video o usar el golpe de prueba.', 'The camera needs a secure connection (HTTPS). Here you can import a video or use the test shot.'],
  camFailed: ['No se pudo abrir la cámara. Sube un video o usa el golpe de prueba.', 'Could not open the camera. Import a video or use the test shot.'],
  camReady: ['Cámara lista. Colócate y haz el swing.', 'Camera ready. Set up and swing.'],
  camStopped: ['Cámara y video detenidos.', 'Camera and video stopped.'],
  videoWrong: ['Ese archivo no es un video.', 'That file is not a video.'],
  videoAnalyzing: ['Analizando el video…', 'Analyzing video…'],
  videoNoSwing: [
    'Video terminado. No se vio un swing claro. Prueba más luz, más cerca, o sube la sensibilidad.',
    'Video finished. No clear swing found. Try more light, a closer view, or higher sensitivity.'
  ],
  videoFailed: ['No se pudo reproducir ese video.', 'Could not play that video.'],
  discarded: [
    'Lectura descartada: no se ve una velocidad de palo creíble. Ajusta la distancia de la cámara o la sensibilidad.',
    'Reading discarded: club speed is not credible. Adjust camera distance or sensitivity.'
  ],
  aimSearch: ['Pon la bola en la mira', 'Place the ball in the target'],
  aimFound: ['Bola detectada · no la muevas', 'Ball detected · keep it still'],
  aimReady: ['Lista · puedes pegar', 'Ready · take your shot'],
  shotMeasured: ['Golpe registrado · bola medida', 'Shot recorded · ball measured'],
  shotAngle: ['Golpe registrado · velocidad de bola estimada', 'Shot recorded · ball speed estimated'],
  shotNoPath: ['Golpe registrado · la bola salió muy rápido para medirla', 'Shot recorded · ball left too fast to measure'],
  noBall: ['Vi un swing, pero no una bola en la mira', 'I saw a swing, but no ball in the target'],
  practice: ['Swing de práctica · la bola sigue ahí', 'Practice swing · the ball is still there'],
  ballRemoved: ['La bola se retiró sin un golpe', 'Ball removed without a shot'],
  clubBad: ['No se registró: velocidad de palo no creíble. Revisa la distancia', 'Not recorded: club speed not credible. Check the distance'],
  ballSmall: ['La bola se ve muy pequeña. Acerca el teléfono', 'The ball looks too small. Move the phone closer'],
  lowLight: ['Poca luz: la bola casi no se distingue', 'Low light: the ball is hard to see'],
  lowFps: [(fps) => 'Cámara a ' + fps + ' fps: quizá no se mida la velocidad de bola', (fps) => 'Camera at ' + fps + ' fps: ball speed may not be measured'],
  phoneMoved: ['El teléfono se movió. Buscando la bola', 'The phone moved. Looking for the ball'],
  checkDist: ['El tamaño de la bola no cuadra con la distancia. Revísala', 'The ball size does not match the distance. Check it'],
  tapBall: ['Toca la bola', 'Tap the ball'],
  registerEst: ['Registrar estimado', 'Record estimate'],
  centerAim: ['Centrar mira', 'Center target'],
  shotDetail: ['Detalle del golpe', 'Shot detail'],
  viewerMode: ['Qué se ve', 'Viewer'],
  viewerCamera: ['Cámara', 'Camera'],

  // Calibración
  setupTitle: ['Calibración y entorno', 'Calibration & setup'],
  envTitle: ['Dónde pegas', 'Environment'],
  envRange: ['Aire libre', 'Outdoor'],
  envNet: ['Red', 'Into Net'],
  envIndoor: ['Interior', 'Indoor'],
  envRangeNote: ['Al aire libre se puede seguir la bola si el modo es Con bola.', 'Outdoors, ball launch can be tracked when the mode is With Ball.'],
  envNetNote: ['Hacia una red solo se leen los primeros instantes. El vuelo largo se calcula.', 'Into a net, only the initial launch window is read; full ball flight is simulated.'],
  envIndoorNote: ['En interior no se sigue la bola. El modo queda en Sin bola y el vuelo sale del palo.', 'Indoors, the ball is not tracked. Mode stays on Club Only and flight derives from club speed.'],
  modeTitle: ['Modo de lectura', 'Tracking mode'],
  modeBall: ['Con bola', 'With Ball'],
  modeNoball: ['Sin bola', 'Club Only'],
  lensTitle: ['Cámara', 'Camera'],
  lensRear: ['Trasera', 'Rear'],
  lensFront: ['Frontal', 'Front'],
  distTitle: ['Distancia cámara–bola', 'Camera-to-ball distance'],
  sensTitle: ['Sensibilidad del movimiento', 'Motion sensitivity'],

  // Golpe de prueba
  trialTitle: ['Golpe de prueba', 'Test shot'],
  simulation: ['Simulación', 'Simulation'],
  trialNote: [
    'No usa la cámara. Sirve para ver el vuelo y los juegos con números que tú eliges. La velocidad de la bola sale del factor del palo.',
    'Does not use the camera. See the flight and the games with numbers you choose. Ball speed derives from the club’s smash factor.'
  ],
  trialSpeed: ['Velocidad del palo', 'Club speed'],
  trialLaunch: ['Ángulo de salida', 'Launch angle'],
  trialDir: ['Dirección inicial', 'Start direction'],
  trialHit: ['Registrar golpe de prueba', 'Hit Test Shot'],

  // Avisos
  statusReady: ['Listo. Registra un golpe de prueba o enciende la cámara para medir.', 'Ready. Hit a test shot, or turn on the camera to measure.'],
  numbersEmpty: ['Los números aparecen con el primer golpe.', 'Numbers appear with your first shot.'],
  badSpeed: ['No hay una velocidad de palo válida.', 'There is no valid club speed.'],
  latestShot: [(club, carry) => 'Último golpe: ' + club + ', ' + carry + ' de carry.', (club, carry) => 'Last shot: ' + club + ', ' + carry + ' carry.'],
  inspected: [
    (who, club, carry) => 'Golpe de ' + who + ' · ' + club + ' · ' + carry + ' de carry.',
    (who, club, carry) => who + ' · ' + club + ' · ' + carry + ' carry.'
  ],
  noReplay: ['Este golpe se guardó sin datos suficientes para volver a dibujar el vuelo.', 'This shot was saved without enough data to redraw its flight.'],
  need3d: ['Esa vista pide el campo 3D. Mientras tanto se ve el dibujo desde atrás.', 'That view needs the 3D fairway. Meanwhile you see the drawing from behind.'],
  lost3d: ['Se perdió la vista 3D. Sigue el dibujo plano.', 'The 3D view was lost. The flat drawing takes over.'],
  failed3d: ['El campo 3D no cargó. El dibujo plano sigue activo y los números también.', 'The 3D fairway did not load. The flat drawing and the numbers still work.'],
  historyCleared: [
    'Historial limpio. Los puntos de los jugadores no cambian.',
    'History cleared. Player scores do not change.'
  ],

  // Calidad de la lectura
  qSim: ['Carry, total, altura y tiempo son una simulación, no un radar.', 'Carry, total, apex, and flight time are simulated, not radar-measured.'],
  qNet: ['Con red solo se lee el inicio del vuelo.', 'Into a net only the initial launch is read.'],
  qTrial: ['Prueba manual (simulación): la velocidad de la bola sale del factor del palo.', 'Manual test (simulation): ball speed derives from the club’s smash factor.'],
  viaVideo: ['el video', 'video'],
  viaCamera: ['la cámara', 'camera'],
  qClubOnly: [(via) => 'El palo se midió con ' + via + '. La bola y el ángulo salen del palo elegido.', (via) => 'Club measured via ' + via + '. Ball speed and launch derive from the selected club.'],
  qNoBall: [(via) => 'Palo y ángulo medidos con ' + via + '. La velocidad de la bola sale del palo elegido.', (via) => 'Club and launch measured via ' + via + '. Ball speed derives from the selected club.'],
  qNoLaunch: [(via) => 'Palo y bola medidos con ' + via + '. El ángulo sale del palo elegido.', (via) => 'Club and ball measured via ' + via + '. Launch derives from the selected club.'],
  qFull: [(via) => 'Palo y bola medidos con ' + via + '. El desvío lateral no se midió.', (via) => 'Club and ball measured via ' + via + '. Offline deviation was not measured.'],

  // Sesión
  sessionEyebrow: ['Libreta de sesión', 'Session yardage book'],
  sessionTitle: ['Historial y dispersión', 'History & dispersion'],
  sessionEmptyTitle: ['Todavía no hay golpes registrados', 'No shots recorded yet'],
  sessionEmptyBody: [
    'Cuando midas un swing con la cámara, analices un video o registres un golpe de prueba, verás aquí tu tabla de distancias por palo, la dispersión y el historial completo.',
    'Once you measure a swing with the camera, analyze a video, or hit a test shot, your club yardage card, dispersion plot, and shot history will appear here.'
  ],
  goToMeasure: ['Ir a Medir', 'Go to Measure'],
  clubFilter: ['Filtrar por palo', 'Filter by club'],
  all: ['Todos', 'All'],
  avgCarry: ['Carry prom.', 'Avg carry'],
  bestCarry: ['Mejor carry', 'Best carry'],
  avgClub: ['Palo prom.', 'Avg club'],
  spread: ['Dispersión', 'Spread'],
  noLateral: ['Lateral n/d', 'Offline n/a'],
  lateral: [(d) => 'Lat. ' + d, (d) => 'Off. ' + d],
  chartKind: ['Tipo de gráfica', 'Chart type'],
  dispersionChart: ['Mapa de dispersión', 'Dispersion map'],
  trendChart: ['Consistencia de carry', 'Carry consistency'],
  dispersionTab: ['Dispersión', 'Dispersion'],
  trendTab: ['Tendencia', 'Trend'],
  legendLatest: ['Último golpe', 'Latest shot'],
  legendPrevious: ['Anteriores', 'Previous'],
  legendAverage: ['Promedio', 'Average'],
  unmeasuredAxis: ['Los huecos no tienen desvío medido: van en el eje central.', 'Hollow dots have no measured offline: they sit on the center axis.'],
  tapPoint: ['Toca un punto para ver su golpe.', 'Tap a point to see its shot.'],
  seeFlight: ['Ver vuelo', 'See flight'],
  trendCaption: [(avg, n) => 'Prom. ' + avg + ' · últimos ' + n, (avg, n) => 'Avg ' + avg + ' · last ' + n],
  trendLabel: [
    (n, avg, last) => 'Carry de los últimos ' + n + ' golpes. Promedio ' + avg + '. El último, ' + last + '.',
    (n, avg, last) => 'Carry for the last ' + n + ' shots. Average ' + avg + '. Latest, ' + last + '.'
  ],
  dispersionLabel: [
    (n, avg, known) => 'Dispersión de ' + n + ' golpes. Carry promedio ' + avg + '. Con desvío medido: ' + known + '.',
    (n, avg, known) => 'Dispersion of ' + n + ' shots. Average carry ' + avg + '. With measured offline: ' + known + '.'
  ],
  shotAxis: ['Golpes, del más viejo al más nuevo', 'Shots, oldest to newest'],
  clubTable: ['Tabla de yardas por palo', 'Club yardage card'],
  clubTableNote: ['Toca un palo para filtrar', 'Tap a club to filter'],
  colShots: ['Tiros', 'Shots'],
  colAvg: ['Prom.', 'Avg'],
  colBest: ['Mejor', 'Best'],
  colRange: ['Rango', 'Range'],
  history: ['Historial completo', 'Shot history'],
  historyOf: [(club) => 'Golpes · ' + club, (club) => 'Shots · ' + club],
  clear: ['Limpiar', 'Clear'],
  clearTitle: ['¿Limpiar el historial?', 'Clear shot history?'],
  clearBody: [
    (n) => (n === 1 ? 'Se borrará el golpe guardado.' : 'Se borrarán los ' + n + ' golpes guardados.') + ' Los puntos de los jugadores no cambian.',
    (n) => (n === 1 ? 'This removes the saved shot.' : 'This removes all ' + n + ' saved shots.') + ' Player scores do not change.'
  ],
  deleteShot: [(n) => 'Eliminar golpe ' + n, (n) => 'Delete shot ' + n],
  totalAbbrev: ['tot.', 'tot.'],

  // Juegos
  gamesEyebrow: ['Modos de práctica', 'Practice modes'],
  gamesTitle: ['Juegos y retos', 'Games & drills'],
  activeGame: ['Juego en curso', 'Active game'],
  active: ['Activo', 'Active'],
  newPin: ['Nueva bandera', 'New Pin'],
  playInMeasure: ['Jugar en Medir', 'Play in Measure'],
  targetAt: [(d) => 'Objetivo a ' + d, (d) => 'Target at ' + d],
  ladderStep: [(n, total) => 'Paso ' + n + ' de ' + total, (n, total) => 'Step ' + n + ' of ' + total],
  pinReady: [(d) => 'Bandera a ' + d + '.', (d) => 'Pin set at ' + d + '.'],
  targetReady: [(d) => 'Diana a ' + d + '.', (d) => 'Target set at ' + d + '.'],
  ladderReady: [(d) => 'Escalera: objetivo a ' + d + '.', (d) => 'Ladder: target at ' + d + '.'],
  speedReady: ['Reto de velocidad listo (sin bola).', 'Speed Challenge ready (club only).'],
  tempoReady: ['Ritmo 3:1 listo: mide con cámara o video.', '3:1 Tempo ready: measure with camera or video.'],
  freeReady: ['Práctica libre activa.', 'Free Practice active.'],

  // Puntos
  sSpeed: [(mph, pts) => 'Swing a ' + mph + ' mph. +' + pts + ' pts.', (mph, pts) => 'Swing at ' + mph + ' mph. +' + pts + ' pts.'],
  sTempoNone: ['El ritmo se mide con la cámara o con un video, no con el golpe de prueba.', 'Tempo is measured with camera or video, not with the test shot.'],
  sTempo: [(r, pts) => 'Ritmo ' + r + ':1. +' + pts + ' pts.', (r, pts) => 'Tempo ' + r + ':1. +' + pts + ' pts.'],
  sFree: [(carry, total) => 'Carry ' + carry + '. Total ' + total + '.', (carry, total) => 'Carry ' + carry + '. Total ' + total + '.'],
  sNoPin: ['No hay bandera. Elige el juego otra vez.', 'No active pin. Select the game again.'],
  sPin: [(d, pts) => 'A ' + d + ' del hoyo. +' + pts + ' pts.', (d, pts) => d + ' from the pin. +' + pts + ' pts.'],
  sTarget: [(d, pts) => 'A ' + d + ' del centro. +' + pts + ' pts.', (d, pts) => d + ' from center. +' + pts + ' pts.'],
  sLadderMiss: [(d, step) => 'Quedó a ' + d + '. Otra vez a ' + step + '.', (d, step) => 'Finished ' + d + ' away. Try ' + step + ' again.'],
  sLadderNext: [(d, step) => 'Quedó a ' + d + '. Siguiente: ' + step + '.', (d, step) => 'Finished ' + d + ' away. Next target: ' + step + '.'],
  sLadderDone: [
    (d, step) => 'Quedó a ' + d + '. Escalera completa. Otra vez desde ' + step + '.',
    (d, step) => 'Finished ' + d + ' away. Ladder complete — restarting at ' + step + '.'
  ],

  // Campos
  coursesEyebrow: ['Escenarios visuales', 'Visual backdrops'],
  coursesTitle: ['Campos de tiro', 'Practice courses'],
  coursesNote: ['El campo es el dibujo de la pantalla. No cambia la medición.', 'The course is the on-screen backdrop. It does not change the measurement.'],
  selected: ['Seleccionado', 'Selected'],
  select: ['Elegir', 'Select'],
  backToStage: ['Volver al escenario', 'Back to Stage'],
  flags: [(list) => 'Banderas: ' + list, (list) => 'Flags: ' + list],

  // Turnos
  playersEyebrow: ['Partida local', 'Local match'],
  playersTitle: ['Jugadores y turnos', 'Players & turns'],
  playersNote: ['Pasen el teléfono. Cada golpe se anota al turno de ahora y, al caer la bola, pasa al siguiente.', 'Pass the phone around. Each shot counts for the current turn and, once the ball lands, moves to the next player.'],
  addPlayer: ['Agregar jugador (máx. 8)', 'Add player (max 8)'],
  playerName: ['Nombre del jugador', 'Player name'],
  add: ['Agregar', 'Add'],
  maxPlayers: ['Máximo 8 jugadores por partida.', 'Maximum 8 players per match.'],
  scoreboard: ['Marcador', 'Scoreboard'],
  player: ['Jugador', 'Player'],
  points3: ['Pts', 'Pts'],
  upNow: ['En turno', 'Up now'],
  nextTurn: ['Pasar al siguiente turno', 'Next Turn'],
  giveTurn: [(name) => 'Dar el turno a ' + name, (name) => 'Give the turn to ' + name],
  resetScores: ['Reiniciar marcadores', 'Reset Scores'],
  resetTitle: ['¿Reiniciar los marcadores?', 'Reset all scores?'],
  resetBody: ['Los golpes, puntos y mejores carrys de los jugadores volverán a cero. El historial de la sesión se conserva.', 'All player shot counts, points, and best carries return to zero. The session history stays.'],
  reset: ['Reiniciar', 'Reset'],
  removePlayer: [(name) => 'Quitar a ' + name, (name) => 'Remove ' + name],
  added: [(name) => 'Se agregó ' + name + '.', (name) => name + ' added.'],
  removed: [(name) => 'Se quitó a ' + name + '.', (name) => name + ' removed.'],
  scoresReset: ['Marcadores en cero.', 'Scores reset to zero.'],

  // Guía
  helpTitle: ['Guía de campo', 'Field Guide'],
  helpSetup: [
    'De lado, a 2 o 3 metros, a la altura de la cintura. La bola queda en la parte baja de la imagen.',
    'Side-on, 2 to 3 meters away, at waist height. The ball sits in the lower part of the frame.'
  ],
  help1Title: ['De lado, con trípode o apoyo', 'Side-on, on a tripod or bag'],
  help1: [
    'Es la posición que mejor lee el ángulo y las velocidades. Anota la distancia real en «Distancia cámara–bola». Si la cámara está más lejos de lo que dice ese número, la velocidad sale baja.',
    'This position reads launch and speeds best. Set the real distance in “Camera-to-ball distance”. If the camera is farther than that number, the speed reads low.'
  ],
  help2Title: ['Cámara frontal', 'Front camera'],
  help2: ['Sirve para verte: ritmo y velocidad del swing. En casa, y en modo sin bola, suele alcanzar.', 'Good for watching yourself: tempo and swing speed. At home, in club-only mode, it is usually enough.'],
  help3Title: ['Con bola o sin bola', 'With ball or club only'],
  help3: [
    'Con bola, el golpe solo se registra si la bola estaba quieta en la mira y salió de ahí. Lo medido y lo estimado no se mezclan: si la bola no se ve, lleva «est.». Un swing sin bola no se anota solo: puedes pulsar «Registrar estimado».',
    'With a ball, a shot is logged only if the ball was still in the target and left it. Measured and estimated values stay separate: if the ball is not seen, it is marked “est.”. A swing with no ball is not logged by itself: you can tap “Record estimate”.'
  ],
  help4Title: ['Hacia una red', 'Into a net'],
  help4: [
    'Elige «Red». Deja la bola y al menos un metro de vuelo a la vista, antes de la malla. Solo se leen esos primeros instantes; el resto del vuelo se calcula. El dibujo puede ser cualquiera de Campos.',
    'Choose “Into Net”. Keep the ball and at least one meter of flight in view before the net. Only those first instants are read; the rest is simulated. Any backdrop in Courses works.'
  ],
  help5Title: ['Interior, sin bola', 'Indoors, no ball'],
  help5: ['No hay bola que seguir: se usa la velocidad del palo. El campo «Simulador interior» es solo el dibujo nocturno.', 'There is no ball to follow: club speed is used. The “Indoor Bay” course is only the night backdrop.'],
  help6Title: ['Video en cámara lenta', 'Slow-motion video'],
  help6: [
    'Un video a 120 o 240 cuadros por segundo se lee mejor que la cámara en vivo, que suele ir a 30 o 60. Cárgalo con «Subir video». En el celular, el selector también permite grabar.',
    'A 120 or 240 fps video reads better than the live camera, which usually runs at 30 or 60. Load it with “Import Video”. On a phone, the picker can also record.'
  ],
  help7Title: ['Qué tan fino es', 'How accurate it is'],
  help7: [
    'No es un radar. A 2 m y 30 fps un driver suele salir demasiado rápido para medir la bola: entonces la velocidad queda estimada. Para ampliar el rango: 60 fps, alejar el teléfono o mover la mira al lado contrario del vuelo. El carry sale de una simulación. El desvío lateral no se mide de lado.',
    'It is not a radar. At 2 m and 30 fps a driver is often too fast to measure the ball, so ball speed stays estimated. To widen the range: 60 fps, move the phone farther, or shift the target opposite the flight. Carry comes from a simulation. Offline is not measured from the side.'
  ],
  help8Title: ['Lecturas dudosas', 'Doubtful readings'],
  help8: [
    'Si un movimiento no da una velocidad de palo entre 15 y 150 mph, la lectura se descarta con un aviso en lugar de inventar números.',
    'If a motion does not give a club speed between 15 and 150 mph, the reading is discarded with a notice instead of inventing numbers.'
  ],
  defsTitle: ['Qué significa cada número', 'What each number means'],
  defCarry: ['Distancia hasta el primer bote, sin el rodado.', 'Distance to the first bounce, without roll.'],
  defTotal: ['Carry más un rodado estimado según el ángulo de llegada y el efecto.', 'Carry plus an estimated roll based on landing angle and spin.'],
  defClub: ['Rapidez de la cabeza del palo, en millas por hora.', 'Club head speed, in miles per hour.'],
  defBall: ['Rapidez de salida. Si la bola no se ve, se multiplica la del palo por el factor de esa cabeza.', 'Launch speed. If the ball is not seen, club speed is multiplied by that club’s smash factor.'],
  defLaunch: ['Cuánto sube la bola al salir. Si no se ve la bola, se usa el ángulo típico del palo.', 'How steeply the ball leaves. If the ball is not seen, the club’s typical angle is used.'],
  defApex: ['El punto más alto del vuelo. Sale de la simulación.', 'The highest point of the flight. It comes from the simulation.'],
  defTime: ['Segundos en el aire. Sale de la simulación.', 'Seconds in the air. It comes from the simulation.'],
  defOffline: ['Izquierda o derecha. Sale en «—» cuando no se midió.', 'Left or right. Shows “—” when it was not measured.'],
  defTempo: [
    'Segundos de la subida divididos por los de la bajada. 3:1 es la referencia del juego de ritmo. Solo lo da la cámara o el video.',
    'Backswing seconds divided by downswing seconds. 3:1 is the reference in the tempo game. Only camera or video provides it.'
  ],
  modelTitle: ['Supuestos del modelo', 'Model assumptions'],
  modelNote: ['Si la cámara no ve la bola, estos números la completan. No son tus datos.', 'If the camera does not see the ball, these numbers fill in for it. They are not your data.'],
  modelSmash: ['Bola / palo', 'Smash'],
  modelSpin: ['Efecto', 'Spin']
};

const EN_CLUBS = {
  D: 'Driver', '3W': '3-Wood', '5i': '5-Iron', '7i': '7-Iron', '9i': '9-Iron',
  PW: 'Pitching Wedge', SW: 'Sand Wedge', LW: 'Lob Wedge'
};
const EN_COURSES = {
  range: ['Driving Range', 'Open fairway with target flags every 50 yards.'],
  chip: ['Short Game Area', 'Short green with 10, 20, and 30-yard pins and a front bunker.'],
  island: ['Island Green', '140-yard par 3 played over water.'],
  indoor: ['Indoor Bay', 'Darkened hitting bay. The backdrop does not measure shots by itself.']
};
const EN_GAMES = {
  free: ['Free Practice', 'Review the numbers of every shot. No score.'],
  pin: ['Closest to the Pin', 'The flag moves after each shot. 10 pts inside 2 yd, 5 inside 5 yd, and 2 inside 10 yd.'],
  target: ['Distance Target', 'Concentric green rings: 25, 15, 10, or 5 points based on proximity to center.'],
  ladder: ['Chipping Ladder', '10, 20, and 30 yards in order. Advance when your ball finishes within 3 yards.'],
  speed: ['Speed Challenge', 'Club-only mode. Fastest swing wins — works indoors.'],
  tempo: ['3:1 Tempo', 'Backswing should take about 3× the downswing. Measured via camera or video.']
};
const TAGS = {
  free: ['Sin marcador', 'No score'],
  pin: ['10 · 5 · 2 pts', '10 · 5 · 2 pts'],
  target: ['25 · 15 · 10 · 5 pts', '25 · 15 · 10 · 5 pts'],
  ladder: ['10 → 20 → 30 yd', '10 → 20 → 30 yd'],
  speed: ['mph / 10', 'mph / 10'],
  tempo: ['Solo cámara / video', 'Camera / video only']
};

export function createL10n(lang) {
  const en = lang === 'en';
  const t = { lang: en ? 'en' : 'es' };
  for (const [key, pair] of Object.entries(TEXTS)) t[key] = pair[en ? 1 : 0];
  t.clubName = (c) => (en && EN_CLUBS[c.id]) || c.n;
  // El historial guarda el nombre del palo en español; uno desconocido se muestra tal cual.
  t.savedClub = (name) => {
    const c = CLUBS.find((item) => item.n === name);
    return c ? t.clubName(c) : name;
  };
  t.courseName = (c) => (en && EN_COURSES[c.id] ? EN_COURSES[c.id][0] : c.n);
  t.courseDetail = (c) => (en && EN_COURSES[c.id] ? EN_COURSES[c.id][1] : c.d);
  t.gameName = (g) => (en && EN_GAMES[g.id] ? EN_GAMES[g.id][0] : g.n);
  t.gameDetail = (g) => (en && EN_GAMES[g.id] ? EN_GAMES[g.id][1] : g.d);
  t.gameTag = (g) => (TAGS[g.id] || TAGS.free)[en ? 1 : 0];
  // Solo se traducen los nombres automáticos ("Jugador 2"); los que escribió la gente, no.
  t.playerText = (name) => String(name).replace(/^(?:Jugador|Player)(?= \d+$|$)/, en ? 'Player' : 'Jugador');
  return t;
}

export const ES = createL10n('es');
