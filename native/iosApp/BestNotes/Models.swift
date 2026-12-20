import Foundation

struct CoverSpec: Codable, Hashable {
    var type: String
    var color: String?
    var from: String?
    var to: String?
    var pattern: String?
    var src: String?
}

struct PdfOutlineEntryData: Codable, Hashable {
    var title: String
    var page: Int
}

struct NotebookData: Codable, Identifiable, Hashable {
    var id: String
    var title: String
    var cover: CoverSpec
    var favorite: Bool = false
    var folderId: String? = nil
    var createdAt: Int64 = 0
    var updatedAt: Int64 = 0
    var lastOpenedAt: Int64 = 0
    var pageIds: [String] = []
    var pdfOutline: [PdfOutlineEntryData]? = nil
    /// Free infinite canvas per notebook instead of fixed pages.
    var infiniteCanvas: Bool = false

    init(id: String, title: String, cover: CoverSpec, favorite: Bool = false, folderId: String? = nil, createdAt: Int64 = 0, updatedAt: Int64 = 0, lastOpenedAt: Int64 = 0, pageIds: [String] = [], pdfOutline: [PdfOutlineEntryData]? = nil, infiniteCanvas: Bool = false) {
        self.id = id
        self.title = title
        self.cover = cover
        self.favorite = favorite
        self.folderId = folderId
        self.createdAt = createdAt
        self.updatedAt = updatedAt
        self.lastOpenedAt = lastOpenedAt
        self.pageIds = pageIds
        self.pdfOutline = pdfOutline
        self.infiniteCanvas = infiniteCanvas
    }

    enum CodingKeys: String, CodingKey {
        case id, title, cover, favorite, folderId, createdAt, updatedAt, lastOpenedAt, pageIds, pdfOutline, infiniteCanvas
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        title = try c.decodeIfPresent(String.self, forKey: .title) ?? "Cuaderno"
        cover = try c.decodeIfPresent(CoverSpec.self, forKey: .cover) ?? CoverSpec(type: "solid", color: "#F2C94C")
        favorite = try c.decodeIfPresent(Bool.self, forKey: .favorite) ?? false
        folderId = try c.decodeIfPresent(String.self, forKey: .folderId)
        createdAt = try c.decodeIfPresent(Int64.self, forKey: .createdAt) ?? 0
        updatedAt = try c.decodeIfPresent(Int64.self, forKey: .updatedAt) ?? 0
        lastOpenedAt = try c.decodeIfPresent(Int64.self, forKey: .lastOpenedAt) ?? 0
        pageIds = try c.decodeIfPresent([String].self, forKey: .pageIds) ?? []
        pdfOutline = try c.decodeIfPresent([PdfOutlineEntryData].self, forKey: .pdfOutline)
        infiniteCanvas = try c.decodeIfPresent(Bool.self, forKey: .infiniteCanvas) ?? false
    }
}

struct TextItemData: Codable, Identifiable, Hashable {
    var id: String
    var x: Double
    var y: Double
    var width: Double
    var text: String
    var fontSize: Double
    var color: String
    var font: String = "hand"
    var bold: Bool? = nil
    var italic: Bool? = nil
}

struct ImageItemData: Codable, Identifiable, Hashable {
    var id: String
    var x: Double
    var y: Double
    var width: Double
    var height: Double
    var src: String
    var audio: String? = nil
}

struct StickerItemData: Codable, Identifiable, Hashable {
    var id: String
    var x: Double
    var y: Double
    var emoji: String
    var size: Double
}

struct AudioRecordingData: Codable, Identifiable, Hashable {
    var id: String
    var title: String
    var dataUrl: String
    var duration: Double
    var createdAt: Int64
}

struct StrokePointData: Codable, Hashable {
    var x: Double
    var y: Double
    var p: Double? = nil
    /// Stylus tilt in radians from the surface normal (0 = upright, π/2 = flat).
    var tilt: Double? = nil
    /// Sample timestamp in milliseconds (PencilKit time offset inside the stroke).
    var t: Int64? = nil
}

/// Shared vector stroke format (same JSON as the Kotlin `InkStroke` model).
struct StrokeData: Codable, Identifiable, Hashable {
    var id: String
    var tool: String = "pen"
    var color: String
    var width: Double
    var opacity: Double = 1.0
    var points: [StrokePointData] = []
    var pressures: [Double]? = nil
    var penStyle: String? = nil
    var pressureSensitivity: Double? = nil
    var lineStyle: String? = nil
    /// "ios" marks strokes generated from PencilKit so PaperView does not draw them twice.
    var source: String? = nil
}

struct PageData: Codable, Identifiable, Hashable {
    var id: String
    var kind: String = "note"
    var paper: String = "ruled"
    var background: String = "white"
    var orientation: String = "portrait"
    var strokes: [StrokeData] = []
    var texts: [TextItemData] = []
    var images: [ImageItemData] = []
    var stickers: [StickerItemData] = []
    var recordings: [AudioRecordingData]? = nil
    var typed: String? = nil
    var pdfId: String? = nil
    var pdfPage: Int? = nil
    var rotation: Int? = nil
    var createdAt: Int64 = 0
    var updatedAt: Int64 = 0
    /// PencilKit vector drawing encoded as base64 (`PKDrawing.dataRepresentation()`).
    var pencilData: String? = nil
    /// Canvas size in points used when the drawing was recorded (for PDF export scaling).
    var pencilWidth: Double? = nil
    var pencilHeight: Double? = nil

    init(id: String, kind: String = "note", paper: String = "ruled", background: String = "white", orientation: String = "portrait", strokes: [StrokeData] = [], texts: [TextItemData] = [], images: [ImageItemData] = [], stickers: [StickerItemData] = [], recordings: [AudioRecordingData]? = nil, typed: String? = nil, pdfId: String? = nil, pdfPage: Int? = nil, rotation: Int? = nil, createdAt: Int64 = 0, updatedAt: Int64 = 0, pencilData: String? = nil, pencilWidth: Double? = nil, pencilHeight: Double? = nil) {
        self.id = id
        self.kind = kind
        self.paper = paper
        self.background = background
        self.orientation = orientation
        self.strokes = strokes
        self.texts = texts
        self.images = images
        self.stickers = stickers
        self.recordings = recordings
        self.typed = typed
        self.pdfId = pdfId
        self.pdfPage = pdfPage
        self.rotation = rotation
        self.createdAt = createdAt
        self.updatedAt = updatedAt
        self.pencilData = pencilData
        self.pencilWidth = pencilWidth
        self.pencilHeight = pencilHeight
    }

    enum CodingKeys: String, CodingKey {
        case id, kind, paper, background, orientation, strokes, texts, images, stickers, recordings, typed, pdfId, pdfPage, rotation, createdAt, updatedAt, pencilData, pencilWidth, pencilHeight
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        kind = try c.decodeIfPresent(String.self, forKey: .kind) ?? "note"
        paper = try c.decodeIfPresent(String.self, forKey: .paper) ?? "ruled"
        background = try c.decodeIfPresent(String.self, forKey: .background) ?? "white"
        orientation = try c.decodeIfPresent(String.self, forKey: .orientation) ?? "portrait"
        strokes = try c.decodeIfPresent([StrokeData].self, forKey: .strokes) ?? []
        texts = try c.decodeIfPresent([TextItemData].self, forKey: .texts) ?? []
        images = try c.decodeIfPresent([ImageItemData].self, forKey: .images) ?? []
        stickers = try c.decodeIfPresent([StickerItemData].self, forKey: .stickers) ?? []
        recordings = try c.decodeIfPresent([AudioRecordingData].self, forKey: .recordings)
        typed = try c.decodeIfPresent(String.self, forKey: .typed)
        pdfId = try c.decodeIfPresent(String.self, forKey: .pdfId)
        pdfPage = try c.decodeIfPresent(Int.self, forKey: .pdfPage)
        rotation = try c.decodeIfPresent(Int.self, forKey: .rotation)
        createdAt = try c.decodeIfPresent(Int64.self, forKey: .createdAt) ?? 0
        updatedAt = try c.decodeIfPresent(Int64.self, forKey: .updatedAt) ?? 0
        pencilData = try c.decodeIfPresent(String.self, forKey: .pencilData)
        pencilWidth = try c.decodeIfPresent(Double.self, forKey: .pencilWidth)
        pencilHeight = try c.decodeIfPresent(Double.self, forKey: .pencilHeight)
    }
}

struct FolderData: Codable, Identifiable, Hashable {
    var id: String
    var name: String
    var parentId: String? = nil
    var createdAt: Int64 = 0
    var updatedAt: Int64 = 0
}

struct PdfFileData: Codable, Identifiable, Hashable {
    var id: String
    var name: String
    var size: Int64
    var pageCount: Int
    var updatedAt: Int64 = 0
}

struct TombstonesData: Codable, Hashable {
    var notebooks: [String: Int64] = [:]
    var pages: [String: Int64] = [:]
    var folders: [String: Int64] = [:]
    var pdfs: [String: Int64] = [:]

    init(notebooks: [String: Int64] = [:], pages: [String: Int64] = [:], folders: [String: Int64] = [:], pdfs: [String: Int64] = [:]) {
        self.notebooks = notebooks
        self.pages = pages
        self.folders = folders
        self.pdfs = pdfs
    }

    enum CodingKeys: String, CodingKey { case notebooks, pages, folders, pdfs }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        notebooks = try c.decodeIfPresent([String: Int64].self, forKey: .notebooks) ?? [:]
        pages = try c.decodeIfPresent([String: Int64].self, forKey: .pages) ?? [:]
        folders = try c.decodeIfPresent([String: Int64].self, forKey: .folders) ?? [:]
        pdfs = try c.decodeIfPresent([String: Int64].self, forKey: .pdfs) ?? [:]
    }
}

struct LibraryData: Codable {
    var notebooks: [String: NotebookData] = [:]
    var pages: [String: PageData] = [:]
    var folders: [String: FolderData] = [:]
    var pdfs: [String: PdfFileData] = [:]
    var deleted: TombstonesData = TombstonesData()

    init(notebooks: [String: NotebookData] = [:], pages: [String: PageData] = [:], folders: [String: FolderData] = [:], pdfs: [String: PdfFileData] = [:], deleted: TombstonesData = TombstonesData()) {
        self.notebooks = notebooks
        self.pages = pages
        self.folders = folders
        self.pdfs = pdfs
        self.deleted = deleted
    }

    enum CodingKeys: String, CodingKey { case notebooks, pages, folders, pdfs, deleted }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        notebooks = try c.decodeIfPresent([String: NotebookData].self, forKey: .notebooks) ?? [:]
        pages = try c.decodeIfPresent([String: PageData].self, forKey: .pages) ?? [:]
        folders = try c.decodeIfPresent([String: FolderData].self, forKey: .folders) ?? [:]
        pdfs = try c.decodeIfPresent([String: PdfFileData].self, forKey: .pdfs) ?? [:]
        deleted = try c.decodeIfPresent(TombstonesData.self, forKey: .deleted) ?? TombstonesData()
    }
}

struct StudentTemplate: Identifiable {
    let id: String
    let name: String
    let tagline: String
    let title: String
    let paper: String
    let background: String
    let orientation: String
    let cover: CoverSpec
    let quickStart: Bool
}

enum Templates {
    static let all: [StudentTemplate] = [
        StudentTemplate(id: "whiteboard", name: "Pizarra", tagline: "Lienzo infinito para ideas y esquemas.", title: "Pizarra", paper: "dots", background: "white", orientation: "portrait", cover: CoverSpec(type: "gradient", from: "#1F9D8B", to: "#0E5F57"), quickStart: true),
        StudentTemplate(id: "blank", name: "En blanco", tagline: "Un cuaderno libre para lo que surja.", title: "Cuaderno nuevo", paper: "ruled", background: "white", orientation: "portrait", cover: CoverSpec(type: "solid", color: "#F2C94C"), quickStart: false),
        StudentTemplate(id: "cornell", name: "Cornell", tagline: "Apuntes, preguntas clave y repaso.", title: "Apuntes Cornell", paper: "cornell", background: "ivory", orientation: "portrait", cover: CoverSpec(type: "solid", color: "#F2994A"), quickStart: true),
        StudentTemplate(id: "class", name: "Notas de clase", tagline: "Título y fecha listos para cada lección.", title: "Notas de clase", paper: "ruled", background: "white", orientation: "portrait", cover: CoverSpec(type: "gradient", from: "#2D9CDB", to: "#274F91"), quickStart: true),
        StudentTemplate(id: "planner", name: "Planificador", tagline: "Tu semana de estudio en una hoja.", title: "Planificador semanal", paper: "dots", background: "ivory", orientation: "landscape", cover: CoverSpec(type: "gradient", from: "#56CCF2", to: "#27AE60"), quickStart: true),
        StudentTemplate(id: "vocab", name: "Vocabulario", tagline: "Palabra, significado y ejemplo.", title: "Vocabulario", paper: "ruled", background: "yellow", orientation: "portrait", cover: CoverSpec(type: "pattern", color: "#EB5757", pattern: "lines"), quickStart: true),
        StudentTemplate(id: "exam", name: "Preparar examen", tagline: "Temas, fórmulas y dudas en un sitio.", title: "Preparar examen", paper: "grid", background: "ivory", orientation: "portrait", cover: CoverSpec(type: "gradient", from: "#9B51E0", to: "#5856D6"), quickStart: true),
        StudentTemplate(id: "math", name: "Ejercicios", tagline: "Cuadrícula para cuentas y gráficas.", title: "Ejercicios de mates", paper: "graph", background: "white", orientation: "portrait", cover: CoverSpec(type: "solid", color: "#27AE60"), quickStart: true),
    ]

    static func get(_ id: String) -> StudentTemplate {
        all.first(where: { $0.id == id }) ?? all[0]
    }

    static func firstPageTexts(_ id: String) -> [TextItemData] {
        func text(_ x: Double, _ y: Double, _ width: Double, _ value: String, _ size: Double, _ color: String) -> TextItemData {
            TextItemData(id: UUID().uuidString.lowercased(), x: x, y: y, width: width, text: value, fontSize: size, color: color, font: "hand")
        }
        let ink = "#2a2119"
        let soft = "#7a6a58"
        let amber = "#9a5a14"
        switch id {
        case "cornell":
            return [
                text(136, 64, 980, "Tema de la clase:", 58, ink),
                text(136, 188, 700, "Fecha: ____________________", 34, soft),
                text(86, 306, 360, "Preguntas clave", 34, amber),
                text(500, 306, 620, "Apuntes", 34, soft),
            ]
        case "class":
            return [
                text(136, 58, 1020, "Clase: ______________________________", 54, ink),
                text(136, 132, 1020, "Ideas clave", 32, amber),
            ]
        case "planner":
            var items = [
                text(90, 58, 900, "Planificador semanal", 64, ink),
                text(980, 82, 700, "Semana del ______________", 40, soft),
            ]
            let days = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"]
            for (i, day) in days.enumerated() {
                items.append(text(90 + Double(i) * 225, 210, 200, day, 46, i < 5 ? ink : soft))
            }
            items.append(text(90, 320, 680, "Prioridades de la semana", 34, amber))
            return items
        case "vocab":
            return [
                text(136, 54, 1020, "Vocabulario · ________________________", 52, ink),
                text(136, 128, 1040, "Palabra          Significado          Ejemplo", 34, amber),
            ]
        case "exam":
            return [
                text(110, 70, 1040, "Preparar examen: ______________________", 54, ink),
                text(110, 190, 760, "Temas que entran", 40, amber),
                text(110, 600, 760, "Fórmulas y definiciones clave", 40, amber),
                text(110, 1040, 760, "Dudas para preguntar en clase", 40, amber),
            ]
        case "math":
            return [
                text(110, 56, 1000, "Ejercicios de mates", 52, ink),
                text(110, 140, 1000, "Bloque / tema: ________________________", 34, soft),
            ]
        default:
            return []
        }
    }
}

// MARK: - Settings

struct AISettingsData: Codable, Equatable {
    var provider: String = "openai"
    var apiKey: String = ""
    var model: String = "gpt-4o-mini"
    var baseUrl: String = ""
    var systemPrompt: String = ""
    var language: String = "es"
}

struct SyncSettingsData: Codable, Equatable {
    var enabled: Bool = false
    var serverUrl: String = ""
    var email: String = ""
    var sessionToken: String = ""
    var deviceId: String = ""
    var deviceName: String = "Este dispositivo"
    var lastSyncedAt: Int64 = 0
    var autoSync: Bool = true
}

struct SettingsData: Codable, Equatable {
    var theme: String = "system"
    var paper: String = "ruled"
    var background: String = "white"
    var showPageNumbers: Bool = true
    var shapeRecognition: Bool = true
    var palmRejection: Bool = true
    var ai: AISettingsData = AISettingsData()
    var sync: SyncSettingsData = SyncSettingsData()

    init() {}

    enum CodingKeys: String, CodingKey { case theme, paper, background, showPageNumbers, shapeRecognition, palmRejection, ai, sync }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        theme = try c.decodeIfPresent(String.self, forKey: .theme) ?? "system"
        paper = try c.decodeIfPresent(String.self, forKey: .paper) ?? "ruled"
        background = try c.decodeIfPresent(String.self, forKey: .background) ?? "white"
        showPageNumbers = try c.decodeIfPresent(Bool.self, forKey: .showPageNumbers) ?? true
        shapeRecognition = try c.decodeIfPresent(Bool.self, forKey: .shapeRecognition) ?? true
        palmRejection = try c.decodeIfPresent(Bool.self, forKey: .palmRejection) ?? true
        ai = try c.decodeIfPresent(AISettingsData.self, forKey: .ai) ?? AISettingsData()
        sync = try c.decodeIfPresent(SyncSettingsData.self, forKey: .sync) ?? SyncSettingsData()
    }
}
