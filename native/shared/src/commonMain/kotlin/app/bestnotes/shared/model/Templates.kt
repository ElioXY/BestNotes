package app.bestnotes.shared.model

data class StudentTemplate(
    val id: String,
    val name: String,
    val tagline: String,
    val title: String,
    val paper: PaperStyle,
    val background: PaperColor,
    val orientation: Orientation,
    val cover: CoverStyle,
    val quickStart: Boolean,
    /** Whiteboard: the notebook opens on the free infinite canvas instead of fixed pages. */
    val infinite: Boolean = false,
)

object Templates {
    private const val INK = "#2a2119"
    private const val SOFT_INK = "#7a6a58"
    private const val AMBER_INK = "#9a5a14"

    val all: List<StudentTemplate> = listOf(
        StudentTemplate(
            id = "whiteboard",
            name = "Pizarra",
            tagline = "Lienzo infinito para ideas y esquemas.",
            title = "Pizarra",
            paper = PaperStyle.DOTS,
            background = PaperColor.WHITE,
            orientation = Orientation.PORTRAIT,
            cover = CoverStyle.Gradient("#1F9D8B", "#0E5F57"),
            quickStart = true,
            infinite = true,
        ),
        StudentTemplate(
            id = "blank",
            name = "En blanco",
            tagline = "Un cuaderno libre para lo que surja.",
            title = "Cuaderno nuevo",
            paper = PaperStyle.RULED,
            background = PaperColor.WHITE,
            orientation = Orientation.PORTRAIT,
            cover = CoverStyle.Solid("#F2C94C"),
            quickStart = false,
        ),
        StudentTemplate(
            id = "cornell",
            name = "Cornell",
            tagline = "Apuntes, preguntas clave y repaso.",
            title = "Apuntes Cornell",
            paper = PaperStyle.CORNELL,
            background = PaperColor.IVORY,
            orientation = Orientation.PORTRAIT,
            cover = CoverStyle.Solid("#F2994A"),
            quickStart = true,
        ),
        StudentTemplate(
            id = "class",
            name = "Notas de clase",
            tagline = "Título y fecha listos para cada lección.",
            title = "Notas de clase",
            paper = PaperStyle.RULED,
            background = PaperColor.WHITE,
            orientation = Orientation.PORTRAIT,
            cover = CoverStyle.Gradient("#2D9CDB", "#274F91"),
            quickStart = true,
        ),
        StudentTemplate(
            id = "planner",
            name = "Planificador",
            tagline = "Tu semana de estudio en una hoja.",
            title = "Planificador semanal",
            paper = PaperStyle.DOTS,
            background = PaperColor.IVORY,
            orientation = Orientation.LANDSCAPE,
            cover = CoverStyle.Gradient("#56CCF2", "#27AE60"),
            quickStart = true,
        ),
        StudentTemplate(
            id = "vocab",
            name = "Vocabulario",
            tagline = "Palabra, significado y ejemplo.",
            title = "Vocabulario",
            paper = PaperStyle.RULED,
            background = PaperColor.YELLOW,
            orientation = Orientation.PORTRAIT,
            cover = CoverStyle.Pattern("#EB5757", "lines"),
            quickStart = true,
        ),
        StudentTemplate(
            id = "exam",
            name = "Preparar examen",
            tagline = "Temas, fórmulas y dudas en un sitio.",
            title = "Preparar examen",
            paper = PaperStyle.GRID,
            background = PaperColor.IVORY,
            orientation = Orientation.PORTRAIT,
            cover = CoverStyle.Gradient("#9B51E0", "#5856D6"),
            quickStart = true,
        ),
        StudentTemplate(
            id = "math",
            name = "Ejercicios",
            tagline = "Cuadrícula para cuentas y gráficas.",
            title = "Ejercicios de mates",
            paper = PaperStyle.GRAPH,
            background = PaperColor.WHITE,
            orientation = Orientation.PORTRAIT,
            cover = CoverStyle.Solid("#27AE60"),
            quickStart = true,
        ),
    )

    fun get(id: String): StudentTemplate = all.firstOrNull { it.id == id } ?: all.first { it.id == "blank" }

    private fun text(
        x: Double,
        y: Double,
        width: Double,
        value: String,
        fontSize: Double,
        color: String = INK,
    ) = TextItem(
        id = newId(), x = x, y = y, width = width, text = value,
        fontSize = fontSize, color = color, font = "hand",
    )

    fun firstPageTexts(id: String): List<TextItem> = when (id) {
        "cornell" -> listOf(
            text(136.0, 64.0, 980.0, "Tema de la clase:", 58.0, INK),
            text(136.0, 188.0, 700.0, "Fecha: ____________________", 34.0, SOFT_INK),
            text(86.0, 306.0, 360.0, "Preguntas clave", 34.0, AMBER_INK),
            text(500.0, 306.0, 620.0, "Apuntes", 34.0, SOFT_INK),
        )
        "class" -> listOf(
            text(136.0, 58.0, 1020.0, "Clase: ______________________________", 54.0, INK),
            text(136.0, 132.0, 1020.0, "Ideas clave", 32.0, AMBER_INK),
        )
        "planner" -> {
            val days = listOf("Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom")
            listOf(
                text(90.0, 58.0, 900.0, "Planificador semanal", 64.0, INK),
                text(980.0, 82.0, 700.0, "Semana del ______________", 40.0, SOFT_INK),
            ) + days.mapIndexed { i, day ->
                text(90.0 + i * 225.0, 210.0, 200.0, day, 46.0, if (i < 5) INK else SOFT_INK)
            } + text(90.0, 320.0, 680.0, "Prioridades de la semana", 34.0, AMBER_INK)
        }
        "vocab" -> listOf(
            text(136.0, 54.0, 1020.0, "Vocabulario · ________________________", 52.0, INK),
            text(136.0, 128.0, 1040.0, "Palabra          Significado          Ejemplo", 34.0, AMBER_INK),
        )
        "exam" -> listOf(
            text(110.0, 70.0, 1040.0, "Preparar examen: ______________________", 54.0, INK),
            text(110.0, 190.0, 760.0, "Temas que entran", 40.0, AMBER_INK),
            text(110.0, 600.0, 760.0, "Fórmulas y definiciones clave", 40.0, AMBER_INK),
            text(110.0, 1040.0, 760.0, "Dudas para preguntar en clase", 40.0, AMBER_INK),
        )
        "math" -> listOf(
            text(110.0, 56.0, 1000.0, "Ejercicios de mates", 52.0, INK),
            text(110.0, 140.0, 1000.0, "Bloque / tema: ________________________", 34.0, SOFT_INK),
        )
        else -> emptyList()
    }
}
