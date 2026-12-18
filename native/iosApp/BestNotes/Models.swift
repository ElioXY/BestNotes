import Foundation

struct CoverSpec: Codable, Hashable {
    var type: String
    var color: String?
    var from: String?
    var to: String?
    var pattern: String?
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
}

struct PageData: Codable, Identifiable, Hashable {
    var id: String
    var kind: String = "note"
    var paper: String = "ruled"
    var background: String = "white"
    var orientation: String = "portrait"
    var texts: [TextItemData] = []
    var createdAt: Int64 = 0
    var updatedAt: Int64 = 0
    /// PencilKit vector drawing encoded as base64 (`PKDrawing.dataRepresentation()`).
    var pencilData: String? = nil
}

struct LibraryData: Codable {
    var notebooks: [String: NotebookData] = [:]
    var pages: [String: PageData] = [:]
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
