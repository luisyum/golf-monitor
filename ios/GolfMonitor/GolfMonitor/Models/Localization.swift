import Foundation
import SwiftUI

enum ResolvedLanguage: String, Equatable, Hashable, Sendable {
    case es
    case en

    var locale: Locale {
        Locale(identifier: rawValue)
    }
}

enum AppLanguage: String, Codable, CaseIterable, Identifiable, Sendable {
    case system
    case es
    case en

    var id: String { rawValue }

    func label(in lang: ResolvedLanguage) -> String {
        switch self {
        case .system: return lang == .en ? "System" : "Sistema"
        case .es: return "Español"
        case .en: return "English"
        }
    }

    func resolved(preferredLanguages: [String] = Locale.preferredLanguages) -> ResolvedLanguage {
        switch self {
        case .es: return .es
        case .en: return .en
        case .system:
            for code in preferredLanguages {
                let lower = code.lowercased()
                if lower.hasPrefix("en") { return .en }
                if lower.hasPrefix("es") { return .es }
            }
            return .es
        }
    }
}

struct L10n: Sendable {
    let lang: ResolvedLanguage

    var isEnglish: Bool { lang == .en }

    // MARK: - Tabs & Masthead

    var tabMeasure: String { isEnglish ? "Measure" : "Medir" }
    var tabSession: String { isEnglish ? "Session" : "Sesión" }
    var tabGames: String { isEnglish ? "Games" : "Juegos" }
    var tabCourses: String { isEnglish ? "Courses" : "Campos" }
    var tabPlayers: String { isEnglish ? "Players" : "Turnos" }

    var appearanceTitle: String { isEnglish ? "Appearance" : "Apariencia" }
    var languageTitle: String { isEnglish ? "Language" : "Idioma" }
    var helpAccessibility: String { isEnglish ? "Field Guide" : "Ayuda" }

    func appearanceLabel(_ value: AppAppearance) -> String {
        switch value {
        case .system: return isEnglish ? "System" : "Sistema"
        case .light: return isEnglish ? "Light" : "Claro"
        case .dark: return isEnglish ? "Dark" : "Oscuro"
        }
    }

    func unitLabel(_ unit: DistanceUnit) -> String {
        switch unit {
        case .yards: return isEnglish ? "Yards" : "Yardas"
        case .meters: return isEnglish ? "Meters" : "Metros"
        }
    }

    // MARK: - Clubs, Courses, Games

    func clubName(_ club: Club) -> String {
        guard isEnglish else { return club.name }
        switch club.id {
        case "D": return "Driver"
        case "3W": return "3-Wood"
        case "5i": return "5-Iron"
        case "7i": return "7-Iron"
        case "9i": return "9-Iron"
        case "PW": return "Pitching Wedge"
        case "SW": return "Sand Wedge"
        case "LW": return "Lob Wedge"
        default: return club.name
        }
    }

    func courseName(_ course: Course) -> String {
        guard isEnglish else { return course.name }
        switch course.id {
        case "range": return "Driving Range"
        case "chip": return "Short Game Area"
        case "island": return "Island Green"
        case "indoor": return "Indoor Bay"
        default: return course.name
        }
    }

    func courseDetail(_ course: Course) -> String {
        guard isEnglish else { return course.detail }
        switch course.id {
        case "range": return "Open fairway with target flags every 50 yards."
        case "chip": return "Short green with 10, 20, and 30-yard pins and a front bunker."
        case "island": return "140-yard par 3 played over water."
        case "indoor": return "Darkened hitting bay. The backdrop does not measure shots by itself."
        default: return course.detail
        }
    }

    func gameName(_ game: GameMode) -> String {
        guard isEnglish else { return game.name }
        switch game.id {
        case "free": return "Free Practice"
        case "pin": return "Closest to the Pin"
        case "target": return "Distance Target"
        case "ladder": return "Chipping Ladder"
        case "speed": return "Speed Challenge"
        case "tempo": return "3:1 Tempo"
        default: return game.name
        }
    }

    func gameDetail(_ game: GameMode) -> String {
        guard isEnglish else { return game.detail }
        switch game.id {
        case "free": return "Review every shot metric cleanly with no scoreboard."
        case "pin": return "The flag moves after each shot. 10 pts inside 2 yd, 5 inside 5 yd, and 2 inside 10 yd."
        case "target": return "Concentric green rings: 25, 15, 10, or 5 points based on proximity to center."
        case "ladder": return "10, 20, and 30 yards in order. Advance when your ball finishes within 3 yards."
        case "speed": return "Club-only mode. Fastest swing wins — works indoors."
        case "tempo": return "Backswing should take about 3× the downswing. Measured via camera or video."
        default: return game.detail
        }
    }

    func gameScoringTag(_ game: GameMode) -> String {
        guard isEnglish else { return game.scoringTag }
        switch game.id {
        case "free": return "No score"
        case "tempo": return "Camera / video only"
        default: return game.scoringTag
        }
    }

    // MARK: - Stage Views & Flight Canvas

    func stageModeLabel(_ mode: StageViewMode) -> String {
        switch mode {
        case .field: return isEnglish ? "Fairway" : "Campo"
        case .profile: return isEnglish ? "Profile" : "Perfil"
        case .map: return isEnglish ? "Map" : "Mapa"
        }
    }

    var targetShortPrefix: String { isEnglish ? "PIN" : "OBJ" }
    var stageEmptyPrompt: String { isEnglish ? "Make a swing or hit a test shot" : "Haz un swing o dispara un golpe de prueba" }
    var profileEmptyPrompt: String { isEnglish ? "No trajectory recorded yet" : "Sin trayectoria registrada todavía" }
    var mapEmptyCaption: String { isEnglish ? "Top-down hole diagram & dispersion" : "Vista superior del hoyo y dispersión" }
    var apexWord: String { isEnglish ? "Apex" : "Ápice" }
    var carryWord: String { "Carry" }
    var leftShort: String { isEnglish ? "L" : "IZQ" }
    var rightShort: String { isEnglish ? "R" : "DER" }
    var straightWord: String { isEnglish ? "Straight" : "Recto" }
    var rightSuffix: String { isEnglish ? "R" : "der." }
    var leftSuffix: String { isEnglish ? "L" : "izq." }

    func shotCountText(_ count: Int) -> String {
        if isEnglish {
            return count == 1 ? "1 shot" : "\(count) shots"
        }
        return count == 1 ? "1 golpe" : "\(count) golpes"
    }

    func shortShotCount(_ count: Int) -> String {
        if isEnglish {
            return count == 1 ? "1 shot" : "\(count) shots"
        }
        return count == 1 ? "1 tiro" : "\(count) tiros"
    }

    func mapCaption(record: ShotRecord?, unit: DistanceUnit, plottedCount: Int) -> String {
        guard let rec = record else { return mapEmptyCaption }
        let countText = shotCountText(plottedCount)
        if rec.sideKnown {
            let offline = ShotQuality.sideText(rec, unit: unit, lang: lang)
            return isEnglish ? "Offline: \(offline) · \(countText)" : "Desvío: \(offline) · \(countText)"
        }
        return isEnglish ? "Offline not measured · \(countText)" : "Desvío lateral no medido · \(countText)"
    }

    // MARK: - Readout Card & Measure View

    var carryLabel: String { "Carry" }
    var totalLabel: String { "Total" }
    var clubSpeedLabel: String { isEnglish ? "Club" : "Palo" }
    var ballSpeedLabel: String { isEnglish ? "Ball" : "Bola" }
    var launchLabel: String { isEnglish ? "Launch" : "Salida" }
    var apexLabel: String { isEnglish ? "Apex" : "Altura" }
    var flightTimeLabel: String { isEnglish ? "Flight" : "Tiempo" }
    var offlineLabel: String { isEnglish ? "Offline" : "Desvío" }
    var tempoLabel: String { isEnglish ? "Tempo" : "Ritmo" }
    var estimatedTag: String { "est." }
    var activeClubTitle: String { isEnglish ? "Active club" : "Palo activo" }

    func sourceBadge(_ source: ShotSource, expandedTrial: Bool = false) -> String {
        switch source {
        case .prueba:
            if expandedTrial {
                return isEnglish ? "Test · Simulation" : "Prueba · Simulación"
            }
            return isEnglish ? "Test" : "Prueba"
        case .video:
            return "Video"
        case .camara:
            return isEnglish ? "Camera" : "Cámara"
        }
    }

    func displayPlayerName(_ raw: String) -> String {
        if raw == "Jugador 1" || raw == "Player 1" {
            return isEnglish ? "Player 1" : "Jugador 1"
        }
        return raw
    }

    func turnPrefix(_ name: String) -> String {
        let displayed = displayPlayerName(name)
        return isEnglish ? "Turn: \(displayed)" : "Turno: \(displayed)"
    }

    var useCamera: String { isEnglish ? "Use Camera" : "Usar cámara" }
    var stopCamera: String { isEnglish ? "Stop Camera" : "Detener cámara" }
    var importVideo: String { isEnglish ? "Import Video" : "Subir video" }
    var cancel: String { isEnglish ? "Cancel" : "Cancelar" }
    var analyzingVideoDefault: String { isEnglish ? "Analyzing video…" : "Analizando video…" }
    var loadingVideo: String { isEnglish ? "Loading video…" : "Cargando video…" }
    func analyzingFrames(percent: Int) -> String {
        isEnglish ? "Analyzing frames (\(percent)%)…" : "Analizando cuadros (\(percent)%)…"
    }
    var swingDetectedStage: String { isEnglish ? "Swing detected" : "Swing detectado" }

    // Calibration & Setup
    var calibrationTitle: String { isEnglish ? "Calibration & setup" : "Calibración y entorno" }
    var environmentTitle: String { isEnglish ? "Environment" : "Lugar" }
    var trackingModeTitle: String { isEnglish ? "Tracking mode" : "Modo de lectura" }
    var lensTitle: String { isEnglish ? "Camera" : "Lente" }
    var shutterTitle: String { isEnglish ? "Shutter" : "Obturador" }
    var fastShutterLabel: String { isEnglish ? "Fast" : "Rápido" }
    var distanceSliderTitle: String { isEnglish ? "Camera-to-ball distance" : "Distancia cámara–bola" }
    var sensitivitySliderTitle: String { isEnglish ? "Motion sensitivity" : "Sensibilidad de movimiento" }

    func envShortLabel(_ env: HittingEnvironment) -> String {
        switch env {
        case .range: return isEnglish ? "Outdoor" : "Aire libre"
        case .net: return isEnglish ? "Into Net" : "Red"
        case .indoor: return isEnglish ? "Indoor" : "Interior"
        }
    }

    func envNote(_ env: HittingEnvironment) -> String {
        guard isEnglish else { return env.note }
        switch env {
        case .range: return "Outdoors, ball launch can be tracked when Tracking Mode is set to With Ball."
        case .net: return "Into a net, only the initial launch window is read; full ball flight is simulated."
        case .indoor: return "Indoors, ball flight is not tracked. Mode stays on Club Only and flight derives from club speed."
        }
    }

    func trackingModeLabel(_ mode: TrackingMode) -> String {
        switch mode {
        case .ball: return isEnglish ? "With Ball" : "Con bola"
        case .noball: return isEnglish ? "Club Only" : "Sin bola"
        }
    }

    func cameraFacingLabel(_ facing: CameraFacing) -> String {
        switch facing {
        case .back: return isEnglish ? "Rear" : "Trasera"
        case .front: return isEnglish ? "Front" : "Frontal"
        }
    }

    // Trial / Simulation card
    var trialCardTitle: String { isEnglish ? "Test shot" : "Golpe de prueba" }
    var simulationBadge: String { isEnglish ? "Simulation" : "Simulación" }
    var trialCardNote: String {
        isEnglish
            ? "Manual simulation to test ballistics, trajectory views, and games without a camera. Does not replace a real reading."
            : "Simulación manual para probar física, vistas y juegos sin cámara. No sustituye una lectura real."
    }
    var trialClubSpeed: String { isEnglish ? "Club speed" : "Velocidad del palo" }
    var trialLaunchAngle: String { isEnglish ? "Launch angle" : "Ángulo de salida" }
    var trialDirection: String { isEnglish ? "Start direction" : "Dirección inicial" }
    var hitTrialShot: String { isEnglish ? "Hit Test Shot" : "Registrar golpe de prueba" }

    func directionText(_ deg: Double) -> String {
        let rounded = Int(deg.rounded())
        if rounded == 0 { return straightWord }
        return rounded > 0 ? "\(rounded)° \(rightSuffix)" : "\(abs(rounded))° \(leftSuffix)"
    }

    // Camera overlay & notes
    var liveBadge: String { isEnglish ? "Live" : "En vivo" }
    var shutterPrefix: String { isEnglish ? "Shut." : "Obt." }
    var overlayBallHint: String { isEnglish ? "Ball in reticle · keep phone steady" : "Bola en la mira · teléfono fijo de lado" }
    var overlayClubHint: String { isEnglish ? "Club in reticle · club-only mode" : "Palo en la mira · modo sin bola" }
    var motionMeterLabel: String { isEnglish ? "MOT" : "MOV" }
    var cameraIdleNote: String {
        isEnglish
            ? "Camera idle. Capture live, import a video, or use the test shot simulator."
            : "Sin cámara activa. Puedes grabar en vivo, subir un video o usar el golpe de prueba."
    }
    func cameraActiveNote(fps: Int, shutter: String) -> String {
        isEnglish
            ? "Camera live at \(fps) fps (\(shutter)). Align the ball in the lower reticle and swing."
            : "Cámara activa a \(fps) fps (\(shutter)). Alinea la bola en el recuadro inferior y haz tu swing."
    }
    var cameraStoppedNote: String { isEnglish ? "Camera stopped." : "Cámara detenida." }
    func cameraShotNote(fps: Int) -> String {
        isEnglish ? "Shot read with camera (\(fps) fps)." : "Golpe leído con cámara (\(fps) fps)."
    }
    var cameraDeniedNote: String {
        isEnglish
            ? "Camera permission denied. You can import a video from Photos or use the test shot."
            : "Permiso de cámara denegado. Puedes analizar un video de la fototeca o usar el golpe de prueba."
    }
    var cameraNoPermissionNote: String {
        isEnglish
            ? "No camera permission. Enable it in Settings or import a video / use test shot."
            : "Sin permiso de cámara. Actívalo en Ajustes o usa un video / golpe de prueba."
    }
    var cameraNoDeviceNote: String {
        isEnglish
            ? "No camera available on this device. Import a video or use the test shot."
            : "No hay cámara disponible en este dispositivo. Puedes usar un video o el golpe de prueba."
    }
    var cameraConfigFailedNote: String {
        isEnglish
            ? "Could not start the camera. Try importing a video or using the test shot."
            : "No se pudo iniciar la cámara. Prueba con un video o con el golpe de prueba."
    }
    var cameraUnavailableNote: String { isEnglish ? "Camera unavailable." : "Cámara no disponible." }
    var videoPreparingNote: String { isEnglish ? "Preparing selected video for analysis…" : "Preparando análisis del video seleccionado…" }
    var videoCancelledNote: String { isEnglish ? "Video analysis cancelled." : "Análisis de video cancelado." }
    var videoDetectedNote: String { isEnglish ? "Swing detected in video." : "Swing detectado en el video." }
    var videoNoSwingNote: String {
        isEnglish
            ? "No clear swing found in this video. Record side-on with a steady phone and good lighting."
            : "No se encontró un swing claro en el video. Graba de lado con el teléfono quieto y buena luz."
    }
    var videoOpenFailedNote: String {
        isEnglish
            ? "Could not open the video. Make sure it is downloaded on this device."
            : "No se pudo abrir el video. Verifica que esté descargado en el dispositivo."
    }
    var videoNoTrackNote: String { isEnglish ? "The selected file contains no video track." : "El archivo seleccionado no contiene una pista de video." }
    var videoTooShortNote: String { isEnglish ? "The video is too short to detect a swing." : "El video es demasiado corto para detectar un swing." }
    var videoFormatErrorNote: String { isEnglish ? "Could not read this video format." : "No se pudo leer el formato de este video." }
    var videoDecodeErrorNote: String { isEnglish ? "Could not decode the video track." : "No se pudo decodificar la pista de video." }
    var videoStartReadErrorNote: String { isEnglish ? "Could not start reading the video." : "No se pudo iniciar la lectura del video." }
    var videoDecodeFailedNote: String { isEnglish ? "An error occurred while decoding the video." : "Ocurrió un error al decodificar el video." }
    var videoImportReadFailed: String { isEnglish ? "Could not read the selected video from Photos." : "No se pudo leer el video seleccionado de la fototeca." }
    func videoImportError(_ desc: String) -> String {
        isEnglish ? "Error importing video: \(desc)" : "Error al importar el video: \(desc)"
    }
    var discardedIncredibleSpeed: String {
        isEnglish
            ? "Reading discarded: club speed is not credible. Adjust camera distance or sensitivity."
            : "Lectura descartada: no se ve una velocidad de palo creíble. Ajusta la distancia de la cámara o la sensibilidad."
    }

    // MARK: - Session / History View

    var sessionEyebrow: String { isEnglish ? "Session yardage book" : "Libreta de sesión" }
    var sessionTitle: String { isEnglish ? "History & dispersion" : "Historial y dispersión" }
    var sessionEmptyTitle: String { isEnglish ? "No shots recorded yet" : "Todavía no hay golpes registrados" }
    var sessionEmptyBody: String {
        isEnglish
            ? "Once you measure a swing with the camera, analyze a video, or hit a test shot, your club yardage card, dispersion plot, and shot history will appear here."
            : "Cuando midas un swing con la cámara, analices un video o registres un golpe de prueba, verás aquí tu tabla de distancias por palo, la dispersión y el historial completo."
    }
    var goToMeasure: String { isEnglish ? "Go to Measure" : "Ir a Medir" }
    var allFilter: String { isEnglish ? "All" : "Todos" }
    var avgCarryLabel: String { isEnglish ? "Avg carry" : "Carry prom." }
    var bestCarryLabel: String { isEnglish ? "Best carry" : "Mejor carry" }
    var avgClubLabel: String { isEnglish ? "Avg club" : "Palo prom." }
    var dispersionLabel: String { isEnglish ? "Spread" : "Dispersión" }
    var lateralUnavailable: String { isEnglish ? "Offline n/a" : "Lateral n/d" }
    func lateralSpreadText(_ formatted: String) -> String {
        isEnglish ? "Off. \(formatted)" : "Lat. \(formatted)"
    }
    var dispersionChartTitle: String { isEnglish ? "Dispersion map" : "Mapa de dispersión" }
    var trendChartTitle: String { isEnglish ? "Carry consistency" : "Consistencia de carry" }
    var dispersionTab: String { isEnglish ? "Dispersion" : "Dispersión" }
    var trendTab: String { isEnglish ? "Trend" : "Tendencia" }
    var latestShotLegend: String { isEnglish ? "Latest shot" : "Último golpe" }
    var previousShotsLegend: String { isEnglish ? "Previous" : "Anteriores" }
    var unmeasuredAxisNote: String { isEnglish ? "Unmeasured offline on center axis" : "Tiros sin desvío en eje central" }
    var clubTableTitle: String { isEnglish ? "Club yardage card" : "Tabla de yardas por palo" }
    var tapClubToFilter: String { isEnglish ? "Tap a club to filter" : "Toca un palo para filtrar" }
    var colClub: String { isEnglish ? "CLUB" : "PALO" }
    var colShots: String { isEnglish ? "SHOTS" : "TIROS" }
    var colAvg: String { isEnglish ? "AVG" : "PROM." }
    var colBest: String { isEnglish ? "BEST" : "MEJOR" }
    var colRange: String { isEnglish ? "RANGE" : "RANGO" }
    var fullHistoryTitle: String { isEnglish ? "Shot history" : "Historial completo" }
    func clubHistoryTitle(_ clubId: String) -> String {
        isEnglish ? "Shots · \(clubId)" : "Golpes · \(clubId)"
    }
    var clearAction: String { isEnglish ? "Clear" : "Limpiar" }
    var clearHistoryAlertTitle: String { isEnglish ? "Clear shot history?" : "¿Limpiar el historial?" }
    func clearHistoryAlertMessage(_ count: Int) -> String {
        isEnglish
            ? "This will remove all \(count) saved shots from this session."
            : "Se borrarán los \(count) golpes guardados de esta sesión."
    }
    var deleteShotAccessibility: String { isEnglish ? "Delete shot" : "Eliminar golpe" }
    var totalAbbrev: String { "tot." }
    func trendCaption(avg: String, count: Int) -> String {
        isEnglish ? "Avg \(avg) · last \(count)" : "Prom. \(avg) · últimos \(count)"
    }

    // MARK: - Games, Courses, Players

    var gamesEyebrow: String { isEnglish ? "Practice modes" : "Modos de práctica" }
    var gamesTitle: String { isEnglish ? "Games & drills" : "Juegos y retos" }
    var activeGameEyebrow: String { isEnglish ? "Active game" : "Juego en curso" }
    var targetEyebrow: String { isEnglish ? "Target" : "Objetivo" }
    var activeBadge: String { isEnglish ? "Active" : "Activo" }
    var newPinAction: String { isEnglish ? "New Pin" : "Nueva bandera" }
    var playInMeasure: String { isEnglish ? "Play in Measure" : "Jugar en Medir" }
    func currentTargetText(_ formatted: String) -> String {
        isEnglish ? "Target at \(formatted)" : "Objetivo a \(formatted)"
    }
    func ladderStepText(_ step: Int, total: Int) -> String {
        isEnglish ? "Step \(step) of \(total)" : "Paso \(step) de \(total)"
    }

    var coursesEyebrow: String { isEnglish ? "Visual backdrops" : "Escenarios visuales" }
    var coursesTitle: String { isEnglish ? "Practice courses" : "Campos de tiro" }
    var selectedBadge: String { isEnglish ? "Selected" : "Seleccionado" }
    var selectBadge: String { isEnglish ? "Select" : "Elegir" }
    var backToStage: String { isEnglish ? "Back to Stage" : "Volver al escenario" }
    func flagsSummary(_ formattedList: String) -> String {
        isEnglish ? "Flags: \(formattedList)" : "Banderas: \(formattedList)"
    }

    var playersEyebrow: String { isEnglish ? "Local match" : "Partida local" }
    var playersTitle: String { isEnglish ? "Players & turns" : "Jugadores y turnos" }
    var currentTurnEyebrow: String { isEnglish ? "Current turn" : "Turno actual" }
    var activeTurnLabel: String { isEnglish ? "Up now" : "En turno" }
    var nextTurnAction: String { isEnglish ? "Next Turn" : "Pasar al siguiente turno" }
    var addPlayerHint: String {
        isEnglish
            ? "Add another player below to rotate turns automatically after every shot."
            : "Agrega otro jugador abajo para alternar turnos automáticamente en cada golpe."
    }
    var addPlayerEyebrow: String { isEnglish ? "Add player (max 8)" : "Agregar jugador (máx. 8)" }
    var maxPlayersNote: String { isEnglish ? "Maximum 8 players per match." : "Máximo 8 jugadores por partida." }
    var playerNamePlaceholder: String { isEnglish ? "Player name" : "Nombre del jugador" }
    var addAction: String { isEnglish ? "Add" : "Agregar" }
    var scoreboardEyebrow: String { isEnglish ? "Scoreboard" : "Marcador" }
    func unitsIn(_ unit: DistanceUnit) -> String {
        isEnglish ? "Units in \(unitLabel(unit).lowercased())" : "Unidades en \(unitLabel(unit).lowercased())"
    }
    var colPlayer: String { isEnglish ? "PLAYER" : "JUGADOR" }
    var colPoints: String { "PTS" }
    var resetScoresAction: String { isEnglish ? "Reset Scores" : "Reiniciar marcadores" }
    var resetScoresAlertTitle: String { isEnglish ? "Reset all scores?" : "¿Reiniciar los marcadores?" }
    var resetScoresAlertMessage: String {
        isEnglish
            ? "All player shot counts, points, and best carries will return to zero."
            : "Los golpes, puntos y mejores carries de los jugadores volverán a cero."
    }
    var resetConfirmAction: String { isEnglish ? "Reset" : "Reiniciar" }
    func removePlayerAccessibility(_ name: String) -> String {
        isEnglish ? "Remove \(name)" : "Quitar a \(name)"
    }

    // MARK: - Status & Scoring Messages

    var noShotYet: String { isEnglish ? "No shot yet." : "Sin golpe todavía." }
    var scoresResetStatus: String { isEnglish ? "Scores reset to zero." : "Marcadores en cero." }
    var historyClearedStatus: String { isEnglish ? "History cleared." : "Historial limpio." }
    func latestShotStatus(clubName: String, carryFormatted: String) -> String {
        isEnglish ? "Last shot: \(clubName), \(carryFormatted) carry." : "Último golpe: \(clubName), \(carryFormatted) carry."
    }
    func inspectedShotStatus(player: String, clubName: String, carryFormatted: String) -> String {
        isEnglish ? "\(player) · \(clubName) · \(carryFormatted) carry." : "Golpe de \(player) · \(clubName) · \(carryFormatted) carry."
    }
    func gameReadyMessage(gameId: String, target: CourseTarget?, unit: DistanceUnit) -> String {
        switch gameId {
        case "pin":
            if let t = target {
                let f = Units.format(t.distanceMeters, unit: unit)
                return isEnglish ? "Pin set at \(f)." : "Bandera a \(f)."
            }
        case "target":
            if let t = target {
                let f = Units.format(t.distanceMeters, unit: unit)
                return isEnglish ? "Target set at \(f)." : "Diana a \(f)."
            }
        case "ladder":
            if let t = target {
                let f = Units.format(t.distanceMeters, unit: unit)
                return isEnglish ? "Ladder: target at \(f)." : "Escalera: objetivo a \(f)."
            }
        case "speed":
            return isEnglish ? "Speed Challenge ready (club only)." : "Reto de velocidad listo (sin bola)."
        case "tempo":
            return isEnglish ? "3:1 Tempo ready: measure with camera or video." : "Ritmo 3:1 listo: mide con cámara o video."
        default:
            return isEnglish ? "Free Practice active." : "Práctica libre activa."
        }
        return isEnglish ? "Ready." : "Listo."
    }

    // MARK: - Field Guide (HelpView)

    var helpNavTitle: String { isEnglish ? "Field Guide" : "Guía de campo" }
    var helpClose: String { isEnglish ? "Done" : "Cerrar" }

    var helpSections: [(symbol: String, title: String, body: String)] {
        if isEnglish {
            return [
                (
                    "camera.metering.center.weighted",
                    "Phone placement",
                    "Place your iPhone steady side-on about 2.5 m (8 ft) from the ball on a tripod or bag. The app automatically selects the highest supported frame rate (up to 120 or 240 fps) and can engage a fast shutter (1/1000 s) to cut club motion blur."
                ),
                (
                    "film",
                    "Photo library video analysis",
                    "You can also film in Slo-Mo with the iOS Camera app and load it via Import Video. A stationary phone and bright lighting produce the cleanest swing speed and tempo readings."
                ),
                (
                    "waveform.path.ecg",
                    "What is measured vs. simulated",
                    "A single camera estimates club speed and swing tempo (backswing/downswing). If the ball is clearly visible after impact, ball speed and launch angle are estimated as well. Carry, total, apex, and flight time come from an aerodynamic model — not a Doppler radar."
                ),
                (
                    "checkmark.shield",
                    "Reading integrity",
                    "If motion does not yield a credible club speed (between 15 and 150 mph), the reading is discarded with clear feedback instead of inventing numbers. Values derived from the selected club are marked with \"est.\"."
                ),
                (
                    "figure.golf",
                    "Test mode (Simulation)",
                    "The Test Shot card is always labeled as Simulation. Use it to explore ballistics, the three trajectory views (Fairway, Profile, and Map), and practice games without a camera."
                )
            ]
        }
        return [
            (
                "camera.metering.center.weighted",
                "Cómo colocar el teléfono",
                "Apoya el iPhone firme de lado, a unos 2.5 m de la bola, en un trípode o bolsa estable. La app selecciona automáticamente la mayor tasa de cuadros disponible (hasta 120 o 240 fps) y puede activar obturador rápido (1/1000 s) para reducir el desenfoque del palo."
            ),
            (
                "film",
                "Análisis de video de la fototeca",
                "También puedes grabar en cámara lenta con la app Cámara de iOS y cargarlo desde Subir video. Con el teléfono quieto y buena luz se obtiene la mejor estimación del swing y del ritmo."
            ),
            (
                "waveform.path.ecg",
                "Qué se mide y qué se simula",
                "Con una sola cámara se estima la velocidad del palo y el ritmo (subida/bajada). Si la bola se distingue bien tras el impacto, también se estima su velocidad y el ángulo de salida. Carry, total, altura y tiempo se calculan con un modelo aerodinámico — no reemplazan un radar Doppler."
            ),
            (
                "checkmark.shield",
                "Integridad de cada lectura",
                "Si un movimiento no produce una velocidad de palo creíble (entre 15 y 150 mph), la lectura se descarta con un aviso en pantalla en lugar de inventar números. Los valores estimados a partir del palo aparecen marcados con «est.»."
            ),
            (
                "figure.golf",
                "Modo de prueba (Simulación)",
                "La tarjeta Golpe de prueba está identificada siempre como Simulación. Sirve para explorar la física, las tres vistas de trayectoria (Campo, Perfil y Mapa) y los juegos cuando no estás usando la cámara."
            )
        ]
    }
}
